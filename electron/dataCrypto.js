"use strict";

// Encryption at rest for what people write (message text, thread replies,
// polls, attachment details). AES-256-GCM; each value carries its own random
// IV and authentication tag, stored as "enc1:<base64>".
//
// The key never sits in the database, so a copy of the database or of its
// backups does not reveal the messages:
//   ECO_DATA_KEY       base64 key (32 bytes), or
//   ECO_DATA_KEY_FILE  file holding that base64 key (server: /etc/eco/data.key,
//                      readable by root and the app only, not in the backup), or
//   <dataDir>/data.key generated on first use (a PC running its own server).
//
// This is not end-to-end encryption: the server holds the key so it can show
// messages to the people allowed to read them.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PREFIX = "enc1:";

function decodeKey(text) {
  const key = Buffer.from(String(text || "").trim(), "base64");
  if (key.length !== 32) throw new Error("A chave de criptografia dos dados precisa ter 32 bytes em base64.");
  return key;
}

function loadDataKey(dataDir) {
  if (process.env.ECO_DATA_KEY) return decodeKey(process.env.ECO_DATA_KEY);
  if (process.env.ECO_DATA_KEY_FILE) return decodeKey(fs.readFileSync(process.env.ECO_DATA_KEY_FILE, "utf8"));
  const file = path.join(dataDir, "data.key");
  if (fs.existsSync(file)) return decodeKey(fs.readFileSync(file, "utf8"));
  const key = crypto.randomBytes(32);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, key.toString("base64"), { mode: 0o600 });
  return key;
}

function createSealer(key) {
  return {
    // null/undefined/"" stay as they are (nothing to protect, and SQL checks rely on NULL)
    seal(value) {
      if (value === null || value === undefined || value === "") return value;
      const text = String(value);
      if (text.startsWith(PREFIX)) return text;
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
      const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
      return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
    },
    // Values written before encryption existed come back unchanged
    open(value) {
      if (typeof value !== "string" || !value.startsWith(PREFIX)) return value;
      const raw = Buffer.from(value.slice(PREFIX.length), "base64");
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
      decipher.setAuthTag(raw.subarray(12, 28));
      return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
    },
    isSealed(value) {
      return typeof value === "string" && value.startsWith(PREFIX);
    }
  };
}

module.exports = { loadDataKey, createSealer };
