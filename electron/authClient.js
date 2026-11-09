"use strict";

// The app's side of logging in without the password ever reaching the server.
// Runs in the main process (the page hands it login, sign-up and every action
// that asks for the current password) and in the tests, so both use the same code.
//
//   callServer(action, params, token) -> server answer (local backend or HTTPS)
//   onKeys(userId, privateKeyDer)     -> the account's private key, to keep on this PC

const { deriveKeys, buildAccountMaterial, openBundle } = require("./accountKeys");
const { validateNewPassword } = require("./passwordRules");

const UPDATE_MESSAGE = "Atualize o app para continuar.";

function omit(obj, ...keys) {
  const out = { ...obj };
  for (const k of keys) delete out[k];
  return out;
}

// Servers from before end-to-end encryption don't know these actions
function isUnknownAction(res) {
  return Boolean(res && !res.ok && /Unknown backend action/i.test(String(res.error || "")));
}

function needsPassword(action, params) {
  return ["login", "AUTH_LOGIN", "register", "AUTH_REGISTER", "resetPassword", "unlockKeys"].includes(action) || (params && "currentPassword" in params);
}

async function login(callServer, params, token, onKeys) {
  const identifier = String(params.emailOrUsername || params.email || "").trim();
  const password = String(params.password || "");
  const pre = await callServer("prelogin", { identifier }, null);
  if (isUnknownAction(pre)) return callServer("login", params, token);
  if (!pre?.ok) return pre || { ok: false, error: "Não foi possível falar com o servidor." };
  const rest = omit(params, "password");

  if (pre.mode === "e2e") {
    const keys = await deriveKeys(password, pre.salt, pre.kdf);
    const res = await callServer("login", { ...rest, authKey: keys.authKey }, token);
    if (res?.ok && res.keyBundle) {
      try {
        onKeys(res.user?.id, openBundle(res.keyBundle, keys.encKey));
      } catch (_) {}
    }
    return res ? omit(res, "keyBundle") : res;
  }

  // Account from before: log in once more with the password, and in the same
  // step switch it to keys (the server checks the password one last time)
  const { material, privateKeyDer } = await buildAccountMaterial(password);
  const res = await callServer("login", { ...rest, password, migrate: material }, token);
  if (res?.ok && res.migrated) onKeys(res.user?.id, privateKeyDer);
  return res;
}

async function register(callServer, params, token, onKeys) {
  const password = String(params.password || "");
  const problem = validateNewPassword(password);
  if (problem) return { ok: false, error: problem };
  const { material, privateKeyDer } = await buildAccountMaterial(password);
  const res = await callServer("register", { ...omit(params, "password"), ...material }, token);
  if (res?.ok) onKeys(res.user?.id, privateKeyDer);
  return res;
}

// Actions that confirm the current password (delete account, change e-mail or
// password, delete a server): the server gets a proof made from it instead
async function withCurrentPassword(callServer, action, params, token, onKeys) {
  const currentPassword = String(params.currentPassword || "");
  if (!currentPassword) return callServer(action, params, token);
  let kdf = await callServer("getMyKdf", {}, token);
  if (isUnknownAction(kdf)) return callServer(action, params, token);
  if (!kdf?.ok) return kdf;

  let salt = kdf.salt;
  let kdfId = kdf.kdf;
  let bundle = kdf.keyBundle;
  if (kdf.mode !== "e2e") {
    // Logged in from before (saved session): switch the account to keys now
    const { material, privateKeyDer } = await buildAccountMaterial(currentPassword);
    const migrated = await callServer("migrateAuth", { currentPassword, ...material }, token);
    if (!migrated?.ok) return migrated;
    onKeys(migrated.userId, privateKeyDer);
    salt = material.kdfSalt;
    kdfId = material.kdf;
    bundle = material.keyBundle;
  }

  const current = await deriveKeys(currentPassword, salt, kdfId);
  const rest = { ...omit(params, "currentPassword", "newPassword"), currentAuthKey: current.authKey };

  if (action === "changePassword" || action === "CHANGE_PASSWORD") {
    const newPassword = String(params.newPassword || "");
    const problem = validateNewPassword(newPassword);
    if (problem) return { ok: false, error: problem };
    if (newPassword === currentPassword) return { ok: false, error: "A nova senha precisa ser diferente da atual." };
    let privateKeyDer;
    try {
      privateKeyDer = openBundle(bundle, current.encKey);
    } catch (_) {
      return { ok: false, status: 403, error: "Senha atual incorreta." };
    }
    // Same keys, sealed again with the new password
    const { material } = await buildAccountMaterial(newPassword, privateKeyDer);
    Object.assign(rest, {
      newAuthKey: material.authKey,
      newKdfSalt: material.kdfSalt,
      newKdf: material.kdf,
      newKeyBundle: material.keyBundle
    });
  }
  return callServer(action, rest, token);
}

// "Esqueci minha senha": e-mail code + new password. When this PC still has
// the account's key (the app was signed in here), the same key is sealed with
// the new password and nothing is lost; otherwise the account gets new keys.
async function resetPassword(callServer, params, onKeys, getLocalKey) {
  const email = String(params.email || "").trim();
  const newPassword = String(params.newPassword || "");
  const problem = validateNewPassword(newPassword);
  if (problem) return { ok: false, error: problem };
  const confirmed = await callServer("confirmPasswordReset", { email, code: params.code }, null);
  if (!confirmed?.ok) return confirmed;
  const localKey = getLocalKey(confirmed.userId) || null;
  const { material, privateKeyDer } = await buildAccountMaterial(newPassword, localKey);
  const done = await callServer("completePasswordReset", { resetToken: confirmed.resetToken, ...material }, null);
  if (!done?.ok) return done;
  onKeys(confirmed.userId, privateKeyDer);
  const res = await login(callServer, { emailOrUsername: email, password: newPassword }, null, onKeys);
  return res?.ok ? { ...res, keysKept: Boolean(localKey) } : res;
}

// A PC signed in from before end-to-end encryption (saved session, password
// never typed since): one password confirmation brings the account's key here
async function unlockKeys(callServer, params, token, onKeys) {
  const password = String(params.password || "");
  if (!password) return { ok: false, error: "Digite sua senha." };
  const kdf = await callServer("getMyKdf", {}, token);
  if (!kdf?.ok) return kdf;
  if (kdf.mode !== "e2e") {
    const { material, privateKeyDer } = await buildAccountMaterial(password);
    const migrated = await callServer("migrateAuth", { currentPassword: password, ...material }, token);
    if (!migrated?.ok) return migrated;
    onKeys(migrated.userId, privateKeyDer);
    return { ok: true };
  }
  const keys = await deriveKeys(password, kdf.salt, kdf.kdf);
  try {
    onKeys(kdf.userId, openBundle(kdf.keyBundle, keys.encKey));
  } catch (_) {
    return { ok: false, error: "Senha incorreta." };
  }
  return { ok: true };
}

async function authCall(callServer, action, params = {}, token = null, onKeys = () => {}, getLocalKey = () => null) {
  try {
    if (action === "unlockKeys") return await unlockKeys(callServer, params, token, onKeys);
    if (action === "resetPassword") return await resetPassword(callServer, params, onKeys, getLocalKey);
    if (action === "login" || action === "AUTH_LOGIN") return await login(callServer, params, token, onKeys);
    if (action === "register" || action === "AUTH_REGISTER") return await register(callServer, params, token, onKeys);
    if (params && "currentPassword" in params) return await withCurrentPassword(callServer, action, params, token, onKeys);
    return await callServer(action, params, token);
  } catch (err) {
    return { ok: false, error: err?.message || "Falha ao proteger o login." };
  }
}

module.exports = { authCall, needsPassword, UPDATE_MESSAGE };
