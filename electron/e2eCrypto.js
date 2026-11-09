"use strict";

// End-to-end encryption primitives (no I/O). Each conversation has a random
// 32-byte key per "epoch". That key reaches each member wrapped with their
// account's X25519 public key; messages and files are AES-256-GCM with it.
//
//   wrapped key  "ck1:" + base64(ephemeral public key (DER) | iv | tag | ciphertext)
//   message      "e2e1:<epoch>:" + base64(iv | tag | ciphertext)   (plaintext = JSON envelope)
//   file         iv | tag | ciphertext (raw bytes; its key travels inside the message)

const crypto = require("crypto");

const WRAP_PREFIX = "ck1:";
const MSG_PREFIX = "e2e1:";
const SPKI_X25519_LEN = 44;

function fingerprint(publicKeyB64) {
  return crypto.createHash("sha256").update(String(publicKeyB64 || "")).digest("hex").slice(0, 32);
}

// The account's public key (as the server knows it) from its private key (DER)
function publicKeyOf(privateKeyDer) {
  const priv = crypto.createPrivateKey({ key: privateKeyDer, format: "der", type: "pkcs8" });
  return crypto.createPublicKey(priv).export({ type: "spki", format: "der" }).toString("base64");
}

// Published by whoever creates a key, so a member can tell a copy someone
// handed them is the real key (without revealing anything about it)
function keyCheck(channelKey, channelId, epoch) {
  return crypto.createHmac("sha256", channelKey).update(`huddle/key-check/v1|${channelId}|${epoch}`).digest("hex");
}

function isValidKeyCheck(v) {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function newChannelKey() {
  return crypto.randomBytes(32);
}

function wrapAad(channelId, epoch) {
  return Buffer.from(`huddle/channel-key/v1|${channelId}|${epoch}`);
}

function msgAad(channelId, epoch) {
  return Buffer.from(`huddle/message/v1|${channelId}|${epoch}`);
}

function gcmSeal(key, plaintext, aad) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  if (aad) cipher.setAAD(aad);
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]);
}

function gcmOpen(key, sealed, aad) {
  if (sealed.length < 28) throw new Error("dados cifrados inválidos");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  if (aad) decipher.setAAD(aad);
  decipher.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
}

function deriveWrapKey(shared, ephPubDer, recipientPubDer) {
  return Buffer.from(crypto.hkdfSync("sha256", shared, Buffer.concat([ephPubDer, recipientPubDer]), Buffer.from("huddle/wrap/v1"), 32));
}

// Channel key -> one copy only the holder of that public key can open
function wrapChannelKey(channelKey, recipientPublicKeyB64, channelId, epoch) {
  const recipientDer = Buffer.from(recipientPublicKeyB64, "base64");
  const recipient = crypto.createPublicKey({ key: recipientDer, format: "der", type: "spki" });
  const eph = crypto.generateKeyPairSync("x25519");
  const ephDer = eph.publicKey.export({ type: "spki", format: "der" });
  const shared = crypto.diffieHellman({ privateKey: eph.privateKey, publicKey: recipient });
  const sealed = gcmSeal(deriveWrapKey(shared, ephDer, recipientDer), channelKey, wrapAad(channelId, epoch));
  return WRAP_PREFIX + Buffer.concat([ephDer, sealed]).toString("base64");
}

function unwrapChannelKey(wrapped, privateKeyDer, channelId, epoch) {
  if (!String(wrapped || "").startsWith(WRAP_PREFIX)) throw new Error("chave da conversa inválida");
  const raw = Buffer.from(wrapped.slice(WRAP_PREFIX.length), "base64");
  const ephDer = raw.subarray(0, SPKI_X25519_LEN);
  const priv = crypto.createPrivateKey({ key: privateKeyDer, format: "der", type: "pkcs8" });
  const myDer = crypto.createPublicKey(priv).export({ type: "spki", format: "der" });
  const shared = crypto.diffieHellman({ privateKey: priv, publicKey: crypto.createPublicKey({ key: ephDer, format: "der", type: "spki" }) });
  return gcmOpen(deriveWrapKey(shared, ephDer, myDer), raw.subarray(SPKI_X25519_LEN), wrapAad(channelId, epoch));
}

function isEncryptedMessage(content) {
  return typeof content === "string" && content.startsWith(MSG_PREFIX);
}

function messageEpoch(content) {
  const m = /^e2e1:(\d+):/.exec(String(content || ""));
  return m ? Number(m[1]) : null;
}

function encryptMessage(envelope, channelKey, channelId, epoch) {
  const sealed = gcmSeal(channelKey, Buffer.from(JSON.stringify(envelope), "utf8"), msgAad(channelId, epoch));
  return `${MSG_PREFIX}${epoch}:${sealed.toString("base64")}`;
}

function decryptMessage(content, channelKey, channelId) {
  const epoch = messageEpoch(content);
  if (epoch === null) throw new Error("mensagem sem cifra");
  const body = String(content).slice(String(content).indexOf(":", MSG_PREFIX.length) + 1);
  const envelope = JSON.parse(gcmOpen(channelKey, Buffer.from(body, "base64"), msgAad(channelId, epoch)).toString("utf8"));
  if (!envelope || typeof envelope !== "object") throw new Error("mensagem inválida");
  return envelope;
}

// Files: a fresh key each, carried (with the real name and type) inside the message
function encryptFile(bytes) {
  const key = crypto.randomBytes(32);
  return { sealed: gcmSeal(key, bytes, Buffer.from("huddle/file/v1")), key: key.toString("base64") };
}

function decryptFile(sealed, keyB64) {
  return gcmOpen(Buffer.from(keyB64, "base64"), sealed, Buffer.from("huddle/file/v1"));
}

// What the server accepts as a wrapped key / encrypted message
function isValidWrapped(v) {
  return typeof v === "string" && v.startsWith(WRAP_PREFIX) && v.length <= 300 && Buffer.from(v.slice(WRAP_PREFIX.length), "base64").length >= SPKI_X25519_LEN + 28 + 32;
}

function isValidEncryptedMessage(v) {
  return isEncryptedMessage(v) && messageEpoch(v) !== null && v.length <= 64 * 1024;
}

module.exports = {
  fingerprint,
  publicKeyOf,
  keyCheck,
  isValidKeyCheck,
  newChannelKey,
  wrapChannelKey,
  unwrapChannelKey,
  isEncryptedMessage,
  messageEpoch,
  encryptMessage,
  decryptMessage,
  encryptFile,
  decryptFile,
  isValidWrapped,
  isValidEncryptedMessage
};
