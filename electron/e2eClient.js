"use strict";

// The app's side of end-to-end conversations, run in the main process (keys
// never reach the page) and by the tests. Nothing here asks the person for
// anything: keys are created, handed over and re-shared automatically.
//
//   callServer(action, params, token)   -> server answer
//   getMyKey(userId)                    -> this PC's private key for the account (DER) or null

const c = require("./e2eCrypto");

class E2eClient {
  constructor({ callServer, getMyKey }) {
    this.callServer = callServer;
    this.getMyKey = getMyKey;
    this.channelKeys = new Map(); // `${userId}|${channelId}|${epoch}` -> key
  }

  cacheKey(userId, channelId, epoch) {
    return `${userId}|${channelId}|${epoch}`;
  }

  forget(userId) {
    for (const k of [...this.channelKeys.keys()]) if (k.startsWith(`${userId}|`)) this.channelKeys.delete(k);
  }

  async info(channelId, token) {
    const res = await this.callServer("getChannelKeyInfo", { channelId }, token);
    if (!res?.ok) throw Object.assign(new Error(res?.error || "Sem acesso à conversa."), { code: res?.code });
    return res;
  }

  // Opens my copy of every epoch I have. A copy made for my current key that
  // doesn't open was handed over broken (or on purpose): it is turned down so
  // another member hands over a good one.
  unlockMine(userId, channelId, info, token) {
    const priv = this.getMyKey(userId);
    if (!priv) return 0;
    let mine = null;
    try {
      mine = c.fingerprint(c.publicKeyOf(priv));
    } catch (_) {}
    let opened = 0;
    for (const entry of info.mine || []) {
      const k = this.cacheKey(userId, channelId, entry.epoch);
      if (this.channelKeys.has(k)) {
        opened++;
        continue;
      }
      try {
        const key = c.unwrapChannelKey(entry.wrapped, priv, channelId, entry.epoch);
        // Opens, but isn't the key its creator published proof of: planted
        const check = info.checks?.[entry.epoch];
        if (check && c.keyCheck(key, channelId, entry.epoch) !== check) throw new Error("chave que não confere");
        this.channelKeys.set(k, key);
        opened++;
      } catch (_) {
        // A copy for an old key of mine (before a password reset): someone re-shares it
        if (mine && entry.forKey === mine && token !== undefined) {
          Promise.resolve(this.callServer("rejectChannelKey", { channelId, epoch: entry.epoch }, token)).catch(() => {});
        }
      }
    }
    return opened;
  }

  // Gives members the copies they are missing, for every epoch this PC can open
  async reshareMissing(userId, channelId, info, token) {
    let shared = 0;
    for (const miss of info.missing || []) {
      if (miss.userId === userId) continue;
      const key = this.channelKeys.get(this.cacheKey(userId, channelId, miss.epoch));
      if (!key) continue;
      const res = await this.callServer(
        "shareChannelKey",
        {
          channelId,
          epoch: miss.epoch,
          targetUserId: miss.userId,
          wrapped: c.wrapChannelKey(key, miss.publicKey, channelId, miss.epoch),
          forKey: c.fingerprint(miss.publicKey)
        },
        token
      );
      if (res?.ok) shared++;
    }
    return shared;
  }

  // Current key of the conversation, creating it when it isn't protected yet.
  // { ok:false, reason } when it can't be protected (plain sending stays allowed
  // only while the conversation was never protected).
  //   DM:      protected once both people have keys
  //   server:  protected right away (members without keys yet get theirs later);
  //            after someone leaves, the next message starts a new key
  async currentKey(userId, channelId, token) {
    if (!this.getMyKey(userId)) return { ok: false, reason: "NO_ACCOUNT_KEY" };
    for (let attempt = 0; attempt < 3; attempt++) {
      const info = await this.info(channelId, token);
      if (info.epoch > 0 && !info.rotatePending) {
        this.unlockMine(userId, channelId, info, token);
        this.reshareMissing(userId, channelId, info, token).catch(() => {});
        const key = this.channelKeys.get(this.cacheKey(userId, channelId, info.epoch));
        return key ? { ok: true, epoch: info.epoch, key } : { ok: false, reason: "NO_CHANNEL_KEY", protected: true };
      }
      if (info.kind !== "guild" && info.members.some((m) => !m.publicKey)) return { ok: false, reason: "MEMBER_WITHOUT_KEYS" };
      const epoch = info.epoch + 1;
      const key = c.newChannelKey();
      const res = await this.callServer(
        "createChannelKey",
        {
          channelId,
          epoch,
          keyCheck: c.keyCheck(key, channelId, epoch),
          keys: info.members
            .filter((m) => m.publicKey)
            .map((m) => ({ userId: m.userId, wrapped: c.wrapChannelKey(key, m.publicKey, channelId, epoch), forKey: m.forKey }))
        },
        token
      );
      if (res?.ok) {
        this.channelKeys.set(this.cacheKey(userId, channelId, epoch), key);
        return { ok: true, epoch, key, created: true };
      }
      if (res?.code !== "EPOCH_CONFLICT") return { ok: false, reason: res?.code || "CREATE_FAILED", error: res?.error, protected: info.epoch > 0 };
      // Someone else made the key at the same moment: use theirs
    }
    return { ok: false, reason: "CREATE_FAILED" };
  }

  async encrypt(userId, channelId, envelope, token) {
    const cur = await this.currentKey(userId, channelId, token);
    if (!cur.ok) return cur;
    return { ok: true, content: c.encryptMessage(envelope, cur.key, channelId, cur.epoch), epoch: cur.epoch };
  }

  // [{ id, content }] -> [{ id, envelope } | { id, plain } | { id, locked }]
  async decryptMany(userId, channelId, items, token) {
    const out = [];
    let info = null;
    for (const item of items || []) {
      if (!c.isEncryptedMessage(item.content)) {
        out.push({ id: item.id, plain: true });
        continue;
      }
      const epoch = c.messageEpoch(item.content);
      let key = this.channelKeys.get(this.cacheKey(userId, channelId, epoch));
      if (!key && !info) {
        try {
          info = await this.info(channelId, token);
          this.unlockMine(userId, channelId, info, token);
          this.reshareMissing(userId, channelId, info, token).catch(() => {});
        } catch (_) {
          info = { mine: [] };
        }
        key = this.channelKeys.get(this.cacheKey(userId, channelId, epoch));
      }
      if (!key) {
        out.push({ id: item.id, locked: true });
        continue;
      }
      try {
        out.push({ id: item.id, envelope: c.decryptMessage(item.content, key, channelId) });
      } catch (_) {
        out.push({ id: item.id, locked: true });
      }
    }
    return out;
  }

  // Someone got new keys ("Esqueci minha senha" on another PC): hand them this
  // PC's copies of the conversations we share
  async reshare(userId, channelId, token) {
    const info = await this.info(channelId, token);
    this.unlockMine(userId, channelId, info, token);
    return this.reshareMissing(userId, channelId, info, token);
  }
}

module.exports = { E2eClient };
