"use strict";

// Password rules for new accounts and password changes. Since end-to-end
// encryption the server never sees the password, so the app checks them before
// anything is sent (the server still applies them to old-style accounts).

// The most common passwords (refused)
const COMMON_PASSWORDS = new Set([
  "12345678", "123456789", "1234567890", "password", "password1", "qwerty123", "abc12345", "senha123",
  "senha1234", "senha12345", "11111111", "00000000", "a1b2c3d4", "iloveyou1", "admin123", "brasil123",
  "flamengo123", "corinthians1", "palmeiras1", "q1w2e3r4", "1q2w3e4r", "qwertyuiop", "mudar123", "teste123"
]);

function validateNewPassword(password) {
  const pw = String(password || "");
  if (pw.length < 8) return "A senha deve ter pelo menos 8 caracteres.";
  if (pw.length > 128) return "A senha deve ter no máximo 128 caracteres.";
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return "Use letras e números na senha.";
  if (COMMON_PASSWORDS.has(pw.toLowerCase())) return "Essa senha é muito comum e fácil de adivinhar. Escolha outra.";
  return null;
}

module.exports = { validateNewPassword, COMMON_PASSWORDS };
