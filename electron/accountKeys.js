"use strict";

// Account keys for end-to-end encryption, with nothing for the person to do:
//
//   password ──scrypt(salt)──► master key ──HKDF──► authKey (proves who you are)
//                                           └──HKDF──► encKey  (opens your keys)
//
// Only authKey goes to the server (which stores just a scrypt hash of it), so
// the server never sees the password and can't open the key bundle. The
// account's X25519 private key travels to the server only sealed with encKey
// (AES-256-GCM), which is how a new PC gets it back with a normal login.
//
// Used by the app's main process (electron/authClient.js) and by the tests.

const crypto = require("crypto");

// One KDF setting today; the id is stored per account so it can be raised later
const KDF_ID = "scrypt-n15-r8-p1";
const KDF_PARAMS = { [KDF_ID]: { N: 1 << 15, r: 8, p: 1 } };
const BUNDLE_PREFIX = "kb1:";
const BUNDLE_AAD = Buffer.from("huddle/key-bundle/v1");

function scryptAsync(password, salt, params) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 32, { ...params, maxmem: 128 * params.N * params.r * 2 }, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

function hkdf(master, info) {
  return Buffer.from(crypto.hkdfSync("sha256", master, Buffer.alloc(0), Buffer.from(info), 32));
}

function newSalt() {
  return crypto.randomBytes(16).toString("base64");
}

async function deriveKeys(password, saltB64, kdfId = KDF_ID) {
  const params = KDF_PARAMS[kdfId];
  if (!params) throw new Error("Configuração de chave desconhecida. Atualize o app.");
  const salt = Buffer.from(String(saltB64 || ""), "base64");
  if (salt.length !== 16) throw new Error("Dados de login inválidos.");
  const master = await scryptAsync(Buffer.from(String(password || ""), "utf8"), salt, params);
  return { authKey: hkdf(master, "huddle/auth/v1").toString("hex"), encKey: hkdf(master, "huddle/keys/v1") };
}

function generateAccountKeyPair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("x25519");
  return {
    publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64"),
    privateKeyDer: privateKey.export({ type: "pkcs8", format: "der" })
  };
}

function sealBundle(privateKeyDer, encKey) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encKey, iv);
  cipher.setAAD(BUNDLE_AAD);
  const ct = Buffer.concat([cipher.update(privateKeyDer), cipher.final()]);
  return BUNDLE_PREFIX + Buffer.concat([iv, cipher.getAuthTag(), ct]).toString("base64");
}

// Throws when the key is wrong or the bundle was tampered with
function openBundle(bundle, encKey) {
  const raw = Buffer.from(String(bundle || "").slice(BUNDLE_PREFIX.length), "base64");
  if (!String(bundle || "").startsWith(BUNDLE_PREFIX) || raw.length < 29) throw new Error("Chave da conta inválida.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encKey, raw.subarray(0, 12));
  decipher.setAAD(BUNDLE_AAD);
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

// Everything a new (or upgrading) account sends: no password among it
async function buildAccountMaterial(password, existingPrivateKeyDer = null) {
  const kdfSalt = newSalt();
  const { authKey, encKey } = await deriveKeys(password, kdfSalt);
  let publicKey;
  let privateKeyDer = existingPrivateKeyDer;
  if (privateKeyDer) {
    publicKey = crypto.createPublicKey(crypto.createPrivateKey({ key: privateKeyDer, format: "der", type: "pkcs8" })).export({ type: "spki", format: "der" }).toString("base64");
  } else {
    ({ publicKey, privateKeyDer } = generateAccountKeyPair());
  }
  return {
    material: { authKey, kdfSalt, kdf: KDF_ID, publicKey, keyBundle: sealBundle(privateKeyDer, encKey) },
    privateKeyDer
  };
}

// ---- Checks the server runs on what clients send --------------------------
function isValidAuthKey(v) {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}

function isValidSalt(v) {
  return typeof v === "string" && Buffer.from(v, "base64").length === 16 && v.length <= 32;
}

function isValidPublicKey(v) {
  if (typeof v !== "string" || v.length > 200) return false;
  try {
    return crypto.createPublicKey({ key: Buffer.from(v, "base64"), format: "der", type: "spki" }).asymmetricKeyType === "x25519";
  } catch (_) {
    return false;
  }
}

function isValidBundle(v) {
  return typeof v === "string" && v.startsWith(BUNDLE_PREFIX) && v.length <= 400 && Buffer.from(v.slice(BUNDLE_PREFIX.length), "base64").length >= 29;
}

function validateMaterial(m, prefix = "") {
  const get = (k) => m?.[prefix ? prefix + k[0].toUpperCase() + k.slice(1) : k];
  if (!isValidAuthKey(get("authKey"))) return "Dados de login inválidos.";
  if (!isValidSalt(get("kdfSalt"))) return "Dados de login inválidos.";
  if (get("kdf") !== KDF_ID) return "Configuração de chave desconhecida. Atualize o app.";
  if (!prefix && !isValidPublicKey(get("publicKey"))) return "Chave pública inválida.";
  if (!isValidBundle(get("keyBundle"))) return "Chave da conta inválida.";
  return null;
}

// Salt answered for an e-mail/username with no account (same shape as a real one)
function placeholderSalt(secret, identifier) {
  return crypto.createHmac("sha256", secret).update(`huddle/prelogin/${String(identifier || "").toLowerCase()}`).digest().subarray(0, 16).toString("base64");
}

module.exports = {
  KDF_ID,
  deriveKeys,
  newSalt,
  generateAccountKeyPair,
  sealBundle,
  openBundle,
  buildAccountMaterial,
  validateMaterial,
  isValidPublicKey,
  placeholderSalt
};
