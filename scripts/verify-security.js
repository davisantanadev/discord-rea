// Security checks for the backend, against a real server on a throwaway data
// folder (plain Node, no Electron): event tickets, signed attachment links,
// rate limits, body size, password rules and security headers. It also checks
// the update signature verifier. Every check tries to get around a protection.
//
// Usage: node scripts/verify-security.js

process.env.REQUIRE_VERIFIED_EMAIL = "0";
process.env.ECO_SERVER_URL = "";

const fs = require("fs");
const os = require("os");
const path = require("path");
const http = require("http");
const crypto = require("crypto");
const { authCall } = require("../electron/authClient");
const { loadAppConfig } = require("../electron/appConfig");
const accountKeys = require("../electron/accountKeys");
const { DiscordBackendServer } = require("../electron/backendServer");
const { readSignedManifest } = require("../electron/updateSignature");

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "[PASS]" : "[FAIL]"} ${name}${detail ? ` -> ${detail}` : ""}`);
}

function request(port, method, urlPath, { body, headers = {}, readAll = true } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    const req = http.request({ host: "127.0.0.1", port, method, path: urlPath, headers: { ...(data ? { "Content-Type": "application/json", "Content-Length": data.length } : {}), ...headers } }, (res) => {
      if (!readAll) {
        // Event stream: the status and headers are enough
        resolve({ status: res.statusCode, headers: res.headers, body: "" });
        res.destroy();
        return;
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") }));
    });
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

// What the app does: passwords become keys before anything is sent (electron/authClient.js)
const lastKeys = new Map(); // userId -> private key handed back by a login
async function rpc(port, action, params = {}, token = null) {
  // Sign-ups agree to the policy and confirm 18+ unless a check says otherwise
  if (action === "register" && !("acceptPolicy" in params)) params = { acceptPolicy: true, adultConfirmed: true, ...params };
  return authCall((a, p, t) => rawRpc(port, a, p, t), action, params, token, (userId, der) => lastKeys.set(userId, der));
}

// Straight to the server, exactly as given (to check what it refuses)
async function rawRpc(port, action, params = {}, token = null) {
  const res = await request(port, "POST", "/api/rpc", { body: { action, params }, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  try {
    return { status: res.status, ...JSON.parse(res.body) };
  } catch (_) {
    return { status: res.status, raw: res.body };
  }
}

async function startServer(env = {}) {
  const saved = {};
  for (const [k, v] of Object.entries(env)) {
    saved[k] = process.env[k];
    process.env[k] = v;
  }
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "huddle-sec-"));
  // Never the real e-mail service: codes stay inside the test
  const config = { ...loadAppConfig(), serverUrl: "", publicUrl: "", supabase: { url: "", publishableKey: "" } };
  const server = new DiscordBackendServer({ dataDir, seedDemoData: false, config });
  const port = await server.startHttpServer(0, "127.0.0.1");
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return { server, port, dataDir };
}

// 1x1 PNG
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

(async () => {
  const { server, port } = await startServer();

  // ---- Passwords ----------------------------------------------------------
  const weak = await rpc(port, "register", { email: "a@example.test", username: "fraco", displayName: "Fraco", password: "12345678" });
  check("Senha só de números é recusada", !weak.ok, weak.error);
  const common = await rpc(port, "register", { email: "b@example.test", username: "comum", displayName: "Comum", password: "Senha123" });
  check("Senha comum é recusada", !common.ok, common.error);
  const reg = await rpc(port, "register", { email: "c@example.test", username: "seguro", displayName: "Seguro", password: "cavalo42azul" });
  check("Senha boa é aceita", reg.ok && Boolean(reg.sessionToken), reg.error || "");
  const token = reg.sessionToken;
  const reg2 = await rpc(port, "register", { email: "d@example.test", username: "outra", displayName: "Outra", password: "girafa77verde" });
  const token2 = reg2.sessionToken;

  // ---- Event tickets --------------------------------------------------------
  const t1 = await rpc(port, "getEventTicket", {}, token);
  check("App recebe um bilhete para o canal de eventos", t1.ok && typeof t1.ticket === "string" && t1.ticket.length > 20);
  const s1 = await request(port, "GET", `/api/events?ticket=${encodeURIComponent(t1.ticket)}`, { readAll: false });
  check("Canal de eventos abre com o bilhete", s1.status === 200, `HTTP ${s1.status}`);
  const s2 = await request(port, "GET", `/api/events?ticket=${encodeURIComponent(t1.ticket)}`);
  check("O mesmo bilhete não funciona duas vezes", s2.status === 401, `HTTP ${s2.status}`);
  const s3 = await request(port, "GET", `/api/events?ticket=inventado123456789012345`);
  check("Bilhete inventado é recusado", s3.status === 401, `HTTP ${s3.status}`);
  const anon = await rpc(port, "getEventTicket", {});
  check("Sem login não há bilhete", !anon.ok && anon.status === 401, `HTTP ${anon.status}`);
  const legacy = await request(port, "GET", `/api/events?token=${encodeURIComponent(token)}`, { readAll: false });
  check("Apps antigos (token na URL) ainda conectam no modo de transição", legacy.status === 200, `HTTP ${legacy.status}`);
  // Expired ticket
  const t3 = await rpc(port, "getEventTicket", {}, token);
  server.eventTickets.get(t3.ticket).expiresAt = Date.now() - 1;
  const s4 = await request(port, "GET", `/api/events?ticket=${encodeURIComponent(t3.ticket)}`);
  check("Bilhete vencido é recusado", s4.status === 401, `HTTP ${s4.status}`);
  // Signed out on that device: its ticket is useless, even with another session still open
  const other = await rpc(port, "login", { emailOrUsername: "outra", password: "girafa77verde" });
  const t4 = await rpc(port, "getEventTicket", {}, token2);
  await rpc(port, "logout", {}, token2);
  const s5 = await request(port, "GET", `/api/events?ticket=${encodeURIComponent(t4.ticket)}`);
  check("Bilhete de uma sessão que saiu é recusado (mesmo com outra aberta)", other.ok && s5.status === 401, `HTTP ${s5.status}`);

  // ---- Attachments -----------------------------------------------------------
  const up = await rpc(port, "uploadMedia", { fileName: "foto.png", mimeType: "image/png", base64Data: PNG.toString("base64"), kind: "file" }, token);
  const signedPath = up.url ? up.url.slice(up.url.indexOf("/uploads/")) : "";
  check("Anexo enviado volta com link assinado", up.ok && /\?exp=\d+&sig=[0-9a-f]{40}$/.test(signedPath), signedPath.replace(/sig=.*/, "sig=..."));
  const g1 = await request(port, "GET", signedPath);
  check("Link assinado abre o anexo", g1.status === 200, `HTTP ${g1.status}`);
  const g2 = await request(port, "GET", signedPath.split("?")[0]);
  check("Sem assinatura o anexo não abre", g2.status === 403, `HTTP ${g2.status}`);
  const g3 = await request(port, "GET", signedPath.replace(/sig=[0-9a-f]/, (m) => (m.endsWith("0") ? "sig=1" : "sig=0")));
  check("Assinatura alterada é recusada", g3.status === 403, `HTTP ${g3.status}`);
  const name = path.basename(signedPath.split("?")[0]);
  const pastExp = Math.floor(Date.now() / 1000) - 10;
  const g4 = await request(port, "GET", `/uploads/${name}?exp=${pastExp}&sig=${server.uploadSignature(name, pastExp)}`);
  check("Link vencido é recusado", g4.status === 403, `HTTP ${g4.status}`);
  const avatar = await rpc(port, "uploadMedia", { fileName: "eu.png", mimeType: "image/png", base64Data: PNG.toString("base64"), kind: "avatar" }, token);
  const g5 = await request(port, "GET", avatar.url.slice(avatar.url.indexOf("/uploads/")));
  check("Avatar continua público (aparece em convites)", avatar.ok && !avatar.url.includes("sig=") && g5.status === 200, `HTTP ${g5.status}`);

  // The link the client sends back is stored without host or signature
  const dm = await rpc(port, "openOrCreateDm", { targetUserId: reg2.user.id }, token);
  const sent = await rpc(port, "sendMessage", { channelId: dm.dmId, content: "", attachment: { name: "foto.png", size: PNG.length, isImage: true, mimeType: "image/png", url: up.url } }, token);
  const row = server.db.prepare(`SELECT attachment_json FROM messages WHERE channel_id = ?`).get(dm.dmId);
  const storedUrl = row ? JSON.parse(server.sealer.open(row.attachment_json)).url : "";
  check("Anexo é guardado sem assinatura nem endereço do servidor", sent.ok && storedUrl === `/uploads/${name}`, storedUrl);

  // ---- Rate limits and body size --------------------------------------------
  let limited = 0;
  for (let i = 0; i < 26; i++) {
    const r = await rpc(port, "sendMessage", { channelId: dm.dmId, content: `spam ${i}` }, token);
    if (r.status === 429) limited++;
  }
  check("Rajada de mensagens é barrada (429)", limited > 0, `${limited} de 26 barradas`);
  const big = await request(port, "POST", "/api/rpc", { body: { action: "updateProfile", params: { bio: "x".repeat(3 * 1024 * 1024) } }, headers: { Authorization: `Bearer ${token}` } });
  check("Pedido enorme que não é upload é recusado (413)", big.status === 413, `HTTP ${big.status}`);

  // ---- Headers -----------------------------------------------------------------
  const h = await request(port, "POST", "/api/rpc", { body: { action: "inspectInvite", params: { tokenOrUrl: "nada" } } });
  check("Respostas trazem nosniff, no-referrer e DENY", h.headers["x-content-type-options"] === "nosniff" && h.headers["referrer-policy"] === "no-referrer" && h.headers["x-frame-options"] === "DENY");
  const inv = await request(port, "GET", "/convite/naoexiste");
  check("Página de convite tem CSP sem scripts", /default-src 'none'/.test(inv.headers["content-security-policy"] || ""));

  // ---- Strict mode (after the transition) -------------------------------------
  const strict = await startServer({ ALLOW_LEGACY_EVENT_TOKEN: "0" });
  const r3 = await rpc(strict.port, "register", { email: "e@example.test", username: "estrito", displayName: "Estrito", password: "lontra55roxa" });
  const legacyStrict = await request(strict.port, "GET", `/api/events?token=${encodeURIComponent(r3.sessionToken)}`);
  check("Com ALLOW_LEGACY_EVENT_TOKEN=0 o token na URL é recusado", legacyStrict.status === 401, `HTTP ${legacyStrict.status}`);

  // ---- SQL Injection, Password Hash Non-Leakage & DM/Server Permissions ----
  const sqliLogin = await rpc(port, "login", { emailOrUsername: "' OR 1=1 --", password: "' OR '1'='1" });
  check("SQL Injection no login é neutralizado (prepared statements)", !sqliLogin.ok && !sqliLogin.sessionToken);

  const sqliSearch = await rpc(port, "searchUsers", { query: "'; DROP TABLE users; --" }, token);
  const usersStillExist = server.db.prepare("SELECT COUNT(*) AS c FROM users").get().c >= 2;
  check("SQL Injection na busca de usuários não afeta o banco", sqliSearch.ok && usersStillExist);

  const fullState = await rpc(port, "getStateSnapshot", {}, token);
  const serializedState = JSON.stringify(fullState);
  check(
    "Hash de senha (scrypt) e tokens nunca vazam no snapshot da API",
    fullState.ok && !serializedState.includes("password_hash") && !serializedState.includes("scrypt$")
  );

  // Register fresh users (not rate-limited by the spam test above) to test DM & Server isolation and permissions
  const regAuthor = await rpc(port, "register", {
    email: "autor@example.test",
    username: "autor_dm",
    displayName: "Autor",
    password: "falcao99dourado"
  });
  const tokenAuthor = regAuthor.sessionToken;

  const regPeer = await rpc(port, "register", {
    email: "peer@example.test",
    username: "parceiro_dm",
    displayName: "Parceiro",
    password: "tigre77prateado"
  });
  const tokenPeer = regPeer.sessionToken;

  const regOutsider = await rpc(port, "register", {
    email: "outsider@example.test",
    username: "intruso",
    displayName: "Intruso",
    password: "pantera88negra"
  });
  const tokenOutsider = regOutsider.sessionToken;

  // Author opens DM with Peer and sends a message
  const dmSec = await rpc(port, "openOrCreateDm", { targetUserId: regPeer.user.id }, tokenAuthor);
  const dmMsgRes = await rpc(port, "sendMessage", { channelId: dmSec.dmId, content: "Mensagem privada na DM" }, tokenAuthor);
  const dmMsgId = dmMsgRes.messageId;

  // Outsider tries to send/delete in Author & Peer's DM
  const outsiderSendDm = await rpc(port, "sendMessage", { channelId: dmSec.dmId, content: "Tentando invadir DM" }, tokenOutsider);
  check("Terceiro fora da DM não consegue enviar mensagem na DM (403)", !outsiderSendDm.ok && outsiderSendDm.status === 403);

  // Peer (the other DM participant) tries to delete Author's message in the DM -> MUST BE BLOCKED (403)
  const peerDeleteDm = await rpc(port, "deleteMessage", { channelId: dmSec.dmId, messageId: dmMsgId }, tokenPeer);
  check("Participante da DM NÃO consegue excluir mensagem da outra pessoa (403)", !peerDeleteDm.ok && peerDeleteDm.status === 403);

  // Author deletes their own DM message -> MUST SUCCEED
  const authorDeleteDm = await rpc(port, "deleteMessage", { channelId: dmSec.dmId, messageId: dmMsgId }, tokenAuthor);
  check("Autor consegue excluir a própria mensagem na DM", authorDeleteDm.ok);

  // Server permissions: Regular member vs Admin role deleting someone else's message
  const guildRes = await rpc(port, "createGuild", { name: "Servidor Seguro" }, tokenAuthor);
  const guildId = guildRes.guildId;
  const guildChannelId = guildRes.generalChannelId;
  const adminRole = server.db.prepare("SELECT id FROM guild_roles WHERE guild_id = ? AND name = 'Admin'").get(guildId);

  // Outsider tries to read guild invites without being a member
  const outsiderInvites = await rpc(port, "getGuildInvites", { guildId }, tokenOutsider);
  check("Não-membro não consegue listar convites do servidor (403)", !outsiderInvites.ok && outsiderInvites.status === 403);

  // Invite Peer to the server as a regular member
  const invCreate = await rpc(port, "createInvite", { guildId }, tokenAuthor);
  await rpc(port, "acceptInvite", { code: invCreate.invite.code }, tokenPeer);

  // Owner (Author) posts a message in the server
  const srvMsg = await rpc(port, "sendMessage", { channelId: guildChannelId, content: "Mensagem no servidor" }, tokenAuthor);
  const srvMsgId = srvMsg.messageId;

  // Peer (regular member without Admin/MANAGE_MESSAGES) tries to delete Author's message -> MUST FAIL (403)
  const memberDeleteSrv = await rpc(port, "deleteMessage", { channelId: guildChannelId, messageId: srvMsgId }, tokenPeer);
  check("Membro comum sem cargo Admin não exclui mensagem alheia no servidor (403)", !memberDeleteSrv.ok && memberDeleteSrv.status === 403);

  // Grant Admin role to Peer, then Peer deletes Author's message -> MUST SUCCEED
  await rpc(port, "assignMemberRole", { guildId, targetUserId: regPeer.user.id, roleId: adminRole.id }, tokenAuthor);
  const adminDeleteSrv = await rpc(port, "deleteMessage", { channelId: guildChannelId, messageId: srvMsgId }, tokenPeer);
  check("Membro com cargo Admin consegue excluir mensagem de outra pessoa no servidor", adminDeleteSrv.ok);

  // ---- Privacy (LGPD) -----------------------------------------------------------
  const noConsent = await rpc(port, "register", { email: "nc@example.test", username: "semaceite", displayName: "Sem", password: "tatu88preto", acceptPolicy: false, adultConfirmed: true });
  check("Conta não é criada sem aceitar a política", !noConsent.ok);
  const noAdult = await rpc(port, "register", { email: "na@example.test", username: "menor", displayName: "Menor", password: "tatu88preto", acceptPolicy: true, adultConfirmed: false });
  check("Conta não é criada sem confirmar 18+", !noAdult.ok);
  check("Conta nova sai com a política aceita", regAuthor.user && regAuthor.user.policyAccepted === true);

  // Policy versions: each agreement records the version the app showed
  {
    server.authAttempts.clear();
    const pv = await rpc(port, "register", { email: `pv_${crypto.randomBytes(3).toString("hex")}@teste.dev`, username: `pv_${crypto.randomBytes(3).toString("hex")}`, displayName: "Pv", password: "tatu88preto" });
    const oldApp = await rawRpc(port, "acceptPrivacyPolicy", { adultConfirmed: true }, pv.sessionToken);
    check("App antigo (sem versão) registra o aceite da 1.0, não da atual", oldApp.ok && oldApp.user.policyVersionAccepted === "1.0" && oldApp.user.policyAccepted === true);
    const newApp = await rawRpc(port, "acceptPrivacyPolicy", { adultConfirmed: true, policyVersion: oldApp.user.policyVersion }, pv.sessionToken);
    check("App novo registra o aceite da versão atual", newApp.ok && newApp.user.policyVersionAccepted === newApp.user.policyVersion && newApp.user.policyVersion === "1.1");
    const bogus = await rawRpc(port, "acceptPrivacyPolicy", { adultConfirmed: true, policyVersion: "9.9" }, pv.sessionToken);
    check("Versão de política desconhecida não é registrada como aceita", bogus.ok && bogus.user.policyVersionAccepted === "1.0");
  }

  // Minimum app version: turned off by default; when on, older apps are told to update
  {
    const plain = await request(port, "POST", "/api/rpc", { body: { action: "prelogin", params: { emailOrUsername: "x" } } });
    process.env.ECO_MIN_APP_VERSION = "1.2.35";
    const noHeader = await request(port, "POST", "/api/rpc", { body: { action: "prelogin", params: { emailOrUsername: "x" } } });
    const older = await request(port, "POST", "/api/rpc", { body: { action: "prelogin", params: { emailOrUsername: "x" } }, headers: { "X-Huddle-Version": "1.2.34" } });
    const same = await request(port, "POST", "/api/rpc", { body: { action: "prelogin", params: { emailOrUsername: "x" } }, headers: { "X-Huddle-Version": "1.2.35" } });
    const newer = await request(port, "POST", "/api/rpc", { body: { action: "prelogin", params: { emailOrUsername: "x" } }, headers: { "X-Huddle-Version": "1.10.0" } });
    delete process.env.ECO_MIN_APP_VERSION;
    const code = (r) => { try { return JSON.parse(r.body).code; } catch (_) { return null; } };
    check("Sem versão mínima configurada, nenhum app é recusado", plain.status === 200);
    check("Versão mínima recusa app antigo e app sem versão (426)", noHeader.status === 426 && code(noHeader) === "APP_TOO_OLD" && older.status === 426);
    check("Versão mínima aceita a mesma versão e as mais novas", same.status === 200 && newer.status === 200);
    const pre = await request(port, "OPTIONS", "/api/rpc", { headers: { Origin: "file://", "Access-Control-Request-Headers": "x-huddle-version" } });
    check("O cabeçalho da versão é liberado para o app (CORS)", /x-huddle-version/i.test(pre.headers["access-control-allow-headers"] || ""));
  }

  const secret = "segredo-que-nao-pode-vazar-" + crypto.randomBytes(4).toString("hex");
  const sentSecret = await rpc(port, "sendMessage", { channelId: guildChannelId, content: secret }, tokenAuthor);
  const dbFile = fs.readdirSync(server.dataDir).find((f) => f.endsWith(".sqlite"));
  const flushed = server.db.prepare(`SELECT content FROM messages WHERE id = ?`).get(sentSecret.message?.id || "");
  const onDisk = fs.readFileSync(path.join(server.dataDir, dbFile)).toString("latin1") + (fs.existsSync(path.join(server.dataDir, dbFile + "-wal")) ? fs.readFileSync(path.join(server.dataDir, dbFile + "-wal")).toString("latin1") : "");
  check("Texto da mensagem fica criptografado no banco", sentSecret.ok && String(flushed?.content).startsWith("enc1:") && !onDisk.includes(secret));
  const seen = JSON.stringify(await rpc(port, "getStateSnapshot", {}, tokenPeer)).includes(secret);
  check("Quem pode ler recebe o texto normal", seen);

  const exportAnon = await rpc(port, "exportMyData", {}, null);
  check("Exportar dados exige login", !exportAnon.ok && exportAnon.status === 401);
  const exported = await rpc(port, "exportMyData", {}, tokenAuthor);
  check(
    "Exportação traz as mensagens da pessoa e nunca a senha",
    exported.ok && exported.data.messages.some((m) => m.text === secret) && !JSON.stringify(exported.data).includes("password_hash") && !JSON.stringify(exported.data).includes("scrypt$")
  );

  // ---- End-to-end keys: the password never reaches the server -------------------
  {
    // The checks above used up this address's sign-up allowance
    server.authAttempts.clear();
    const seen = [];
    const original = server.handleClientRequest.bind(server);
    server.handleClientRequest = (action, params, token, meta) => {
      seen.push(JSON.stringify(params || {}));
      return original(action, params, token, meta);
    };
    const pubOf = (der) =>
      crypto.createPublicKey(crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" })).export({ type: "spki", format: "der" }).toString("base64");
    const hashMatches = (password, stored) => {
      const [, salt, hash] = String(stored).split("$");
      return crypto.scryptSync(password, salt, 64).toString("hex") === hash;
    };

    const pw = "Cofre" + crypto.randomBytes(5).toString("hex") + "9";
    const uname = "e2e_" + crypto.randomBytes(3).toString("hex");
    const reg = await rpc(port, "register", { email: `${uname}@teste.dev`, username: uname, displayName: "E2E", password: pw });
    const row = server.db.prepare(`SELECT * FROM users WHERE id = ?`).get(reg.user?.id || "");
    check("Cadastro funciona sem a senha sair do PC", reg.ok && !seen.some((s) => s.includes(pw)), reg.error || "");
    check("Conta nova já nasce com chaves de ponta a ponta", row?.auth_mode === "e2e" && accountKeys.isValidPublicKey(row.public_key) && String(row.key_bundle).startsWith("kb1:"));
    check("O que o servidor guarda não confere com a senha", Boolean(row) && !hashMatches(pw, row.password_hash));
    const keyAtSignup = lastKeys.get(reg.user?.id);
    check("A chave privada fica no PC e bate com a pública do servidor", Boolean(keyAtSignup) && pubOf(keyAtSignup) === row?.public_key);

    const legacyReg = await rawRpc(port, "register", { email: `x${uname}@teste.dev`, username: "x" + uname, displayName: "X", password: pw, acceptPolicy: true, adultConfirmed: true });
    check("Servidor recusa cadastro que manda a senha", !legacyReg.ok && legacyReg.code === "UPDATE_REQUIRED");
    const weak = await rpc(port, "register", { email: `w${uname}@teste.dev`, username: "w" + uname, displayName: "W", password: "senha123" });
    check("Senha fraca é recusada no próprio app", !weak.ok && /comum|fácil/.test(weak.error || ""));

    seen.length = 0;
    lastKeys.clear();
    const login = await rpc(port, "login", { emailOrUsername: uname, password: pw });
    check("Login funciona sem a senha sair do PC", login.ok && !seen.some((s) => s.includes(pw)), login.error || "");
    check("Login devolve a mesma chave da conta (outro PC recebe sozinho)", Buffer.isBuffer(lastKeys.get(reg.user?.id)) && lastKeys.get(reg.user?.id).equals(keyAtSignup));
    check("O pacote cifrado da chave não chega à página", login.ok && login.keyBundle === undefined);
    const wrong = await rpc(port, "login", { emailOrUsername: uname, password: pw + "x" });
    check("Senha errada não entra", !wrong.ok);
    const plainLogin = await rawRpc(port, "login", { emailOrUsername: uname, password: pw });
    check("Servidor recusa a senha em texto para conta com chaves", !plainLogin.ok && plainLogin.code === "UPDATE_REQUIRED");
    const pre1 = await rawRpc(port, "prelogin", { identifier: "ninguem@nada.dev" });
    const pre2 = await rawRpc(port, "prelogin", { identifier: "ninguem@nada.dev" });
    const pre3 = await rawRpc(port, "prelogin", { identifier: "outro@nada.dev" });
    check("Conta inexistente recebe um sal com cara de real, sempre o mesmo", pre1.mode === "e2e" && pre1.salt === pre2.salt && pre1.salt !== pre3.salt);
    const kdfAnon = await rawRpc(port, "getMyKdf", {}, null);
    check("Configuração de chave da conta exige login", !kdfAnon.ok);

    // Change the password: same keys, sealed again
    const tok = login.sessionToken;
    const newPw = pw + "Z1";
    seen.length = 0;
    const changed = await rpc(port, "changePassword", { currentPassword: pw, newPassword: newPw }, tok);
    check("Trocar a senha funciona sem nenhuma das duas sair do PC", changed.ok && !seen.some((s) => s.includes(pw) || s.includes(newPw)), changed.error || "");
    lastKeys.clear();
    const afterChange = await rpc(port, "login", { emailOrUsername: uname, password: newPw });
    const oldAfter = await rpc(port, "login", { emailOrUsername: uname, password: pw });
    check("Depois da troca: senha nova entra, antiga não", afterChange.ok && !oldAfter.ok);
    check("A troca de senha mantém a mesma chave da conta", lastKeys.get(reg.user?.id)?.equals(keyAtSignup) === true);
    const badChange = await rpc(port, "changePassword", { currentPassword: "errada123", newPassword: newPw + "2" }, afterChange.sessionToken);
    check("Trocar senha com a senha atual errada é recusado", !badChange.ok);
    const plainConfirm = await rawRpc(port, "deleteMyAccount", { currentPassword: newPw, confirm: "EXCLUIR" }, afterChange.sessionToken);
    check("Confirmar a senha em texto não vale para conta com chaves", !plainConfirm.ok);

    // An account from before: switches to keys on its next login
    const insertLegacy = (id, password) => {
      const s = crypto.randomBytes(16).toString("hex");
      server.db
        .prepare(
          `INSERT INTO users (id, email, username, password_hash, display_name, created_at, updated_at, version, email_verified, policy_version_accepted, adult_confirmed)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, '1.0', 1)`
        )
        .run(id, `${id}@teste.dev`, id, `scrypt$${s}$${crypto.scryptSync(password, s, 64).toString("hex")}`, "Antiga", "01 Jan 2026", Date.now());
    };
    const legacyId = "u_leg" + crypto.randomBytes(3).toString("hex");
    const legacyPw = "Antiga" + crypto.randomBytes(4).toString("hex") + "7";
    insertLegacy(legacyId, legacyPw);
    const preLegacy = await rawRpc(port, "prelogin", { identifier: legacyId });
    lastKeys.clear();
    const legacyLogin = await rpc(port, "login", { emailOrUsername: legacyId, password: legacyPw });
    const legacyRow = server.db.prepare(`SELECT * FROM users WHERE id = ?`).get(legacyId);
    check(
      "Conta antiga ganha chaves no próximo login",
      preLegacy.mode === "legacy" && legacyLogin.ok && legacyLogin.migrated === true && legacyRow.auth_mode === "e2e" && !hashMatches(legacyPw, legacyRow.password_hash)
    );
    const legacyKey = lastKeys.get(legacyId);
    lastKeys.clear();
    const legacyAgain = await rpc(port, "login", { emailOrUsername: legacyId, password: legacyPw });
    check("Conta convertida entra com a mesma senha e recebe a mesma chave", legacyAgain.ok && Boolean(legacyKey) && lastKeys.get(legacyId)?.equals(legacyKey) === true);

    // Saved session from before (no password typed): switches when the password is confirmed
    const sessId = "u_ses" + crypto.randomBytes(3).toString("hex");
    const sessPw = "Sessao" + crypto.randomBytes(4).toString("hex") + "5";
    insertLegacy(sessId, sessPw);
    const oldStyle = await rawRpc(port, "login", { emailOrUsername: sessId, password: sessPw });
    const sessChange = await rpc(port, "changePassword", { currentPassword: sessPw, newPassword: sessPw + "N1" }, oldStyle.sessionToken);
    const sessRow = server.db.prepare(`SELECT * FROM users WHERE id = ?`).get(sessId);
    check("Sessão antiga: confirmar a senha converte a conta e troca a senha", oldStyle.ok && sessChange.ok && sessRow.auth_mode === "e2e", sessChange.error || "");
    const sessLogin = await rpc(port, "login", { emailOrUsername: sessId, password: sessPw + "N1" });
    check("Depois da conversão, a senha nova entra", sessLogin.ok);
    server.handleClientRequest = original;
  }

  // ---- "Esqueci minha senha" -------------------------------------------------------
  {
    server.authAttempts.clear();
    const seen = [];
    const original = server.handleClientRequest.bind(server);
    server.handleClientRequest = (action, params, token, meta) => {
      seen.push(JSON.stringify(params || {}));
      return original(action, params, token, meta);
    };
    const call = (action, params, token, getLocalKey = () => null) =>
      authCall((a, p, tk) => rawRpc(port, a, p, tk), action, params, token, (id, der) => lastKeys.set(id, der), getLocalKey);
    const pubOf = (der) =>
      crypto.createPublicKey(crypto.createPrivateKey({ key: der, format: "der", type: "pkcs8" })).export({ type: "spki", format: "der" }).toString("base64");

    const pw = "Lembra" + crypto.randomBytes(4).toString("hex") + "3";
    const uname = "rec_" + crypto.randomBytes(3).toString("hex");
    const email = `${uname}@teste.dev`;
    const reg = await rpc(port, "register", { email, username: uname, displayName: "Rec", password: pw });
    const userId = reg.user?.id;
    const keyBefore = lastKeys.get(userId);
    const oldToken = reg.sessionToken;

    delete process.env.ECO_DEV_RESET_CODES;
    const noCode = await rawRpc(port, "requestPasswordReset", { email });
    check("O código de recuperação nunca vem na resposta", noCode.devCode === undefined);
    const unknown = await rawRpc(port, "requestPasswordReset", { email: "naoexiste@teste.dev" });
    check("E-mail sem conta recebe a mesma resposta genérica", unknown.ok && unknown.devCode === undefined);

    process.env.ECO_DEV_RESET_CODES = "1";
    server.db.prepare(`UPDATE verification_codes SET created_at = created_at - 600000 WHERE user_id = ?`).run(userId);
    const req1 = await rawRpc(port, "requestPasswordReset", { email });
    const wrongCode = await call("resetPassword", { email, code: "000000" === req1.devCode ? "111111" : "000000", newPassword: "NovaSenha" + crypto.randomBytes(3).toString("hex") + "1" });
    check("Código errado não troca a senha", !wrongCode.ok);

    // Same PC (it still has the account's key): the key survives the reset
    const newPw = "Recuperada" + crypto.randomBytes(3).toString("hex") + "8";
    seen.length = 0;
    const reset1 = await call("resetPassword", { email, code: req1.devCode, newPassword: newPw }, null, (id) => (id === userId ? keyBefore : null));
    const row1 = server.db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    check("Recuperar a senha funciona e já entra na conta", reset1.ok && Boolean(reset1.sessionToken), reset1.error || "");
    check("A nova senha não sai do PC durante a recuperação", !seen.some((s) => s.includes(newPw)));
    check("No mesmo PC, a recuperação mantém a chave da conta", reset1.keysKept === true && Boolean(keyBefore) && row1.public_key === pubOf(keyBefore));
    const oldSession = await rawRpc(port, "getMyKdf", {}, oldToken);
    check("A recuperação encerra as sessões que estavam abertas", !oldSession.ok);
    const oldPwLogin = await rpc(port, "login", { emailOrUsername: uname, password: pw });
    const newPwLogin = await rpc(port, "login", { emailOrUsername: uname, password: newPw });
    check("Depois da recuperação: senha antiga não entra, nova entra", !oldPwLogin.ok && newPwLogin.ok);

    // Another PC (no key here): the account gets new keys
    server.db.prepare(`UPDATE verification_codes SET created_at = created_at - 600000 WHERE user_id = ?`).run(userId);
    const req2 = await rawRpc(port, "requestPasswordReset", { email });
    const newPw2 = newPw + "B2";
    const reset2 = await call("resetPassword", { email, code: req2.devCode, newPassword: newPw2 });
    const row2 = server.db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId);
    check("Em outro PC, a recuperação cria chaves novas e entra", reset2.ok && reset2.keysKept === false && row2.public_key !== row1.public_key, reset2.error || "");

    // The one-time permission can't be used twice
    server.db.prepare(`UPDATE verification_codes SET created_at = created_at - 600000 WHERE user_id = ?`).run(userId);
    const req3 = await rawRpc(port, "requestPasswordReset", { email });
    const conf = await rawRpc(port, "confirmPasswordReset", { email, code: req3.devCode });
    const { material } = await accountKeys.buildAccountMaterial("Outra" + crypto.randomBytes(3).toString("hex") + "9");
    const first = await rawRpc(port, "completePasswordReset", { resetToken: conf.resetToken, ...material });
    const second = await rawRpc(port, "completePasswordReset", { resetToken: conf.resetToken, ...material });
    check("A permissão de criar a senha nova vale uma vez só", conf.ok && first.ok && !second.ok);
    const usedCode = await rawRpc(port, "confirmPasswordReset", { email, code: req3.devCode });
    check("O código de recuperação não vale duas vezes", !usedCode.ok);
    delete process.env.ECO_DEV_RESET_CODES;
    server.handleClientRequest = original;
  }

  // ---- End-to-end DMs ------------------------------------------------------------
  {
    server.authAttempts.clear();
    const { E2eClient } = require("../electron/e2eClient");
    const raw = (a, p, tk) => rawRpc(port, a, p, tk);
    // Each "PC" keeps its own private keys, like the app's main process
    const pcKeys = { a: new Map(), b: new Map(), b2: new Map(), c: new Map() };
    const signUp = async (pc, name, password) => {
      const res = await authCall(raw, "register", { email: `${name}@teste.dev`, username: name, displayName: name, password, acceptPolicy: true, adultConfirmed: true }, null, (id, der) => pcKeys[pc].set(id, der));
      return res;
    };
    const tag = crypto.randomBytes(3).toString("hex");
    const A = await signUp("a", `ana_${tag}`, "AnaSenha2026x");
    const B = await signUp("b", `bia_${tag}`, "BiaSenha2026x");
    const C = await signUp("c", `caio_${tag}`, "CaioSenha2026x");
    const befriend = (x, y) =>
      server.db
        .prepare(`INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at) VALUES (?, ?, ?, 'accepted', ?, ?)`)
        .run("f_" + crypto.randomBytes(4).toString("hex"), x, y, Date.now(), Date.now());
    befriend(A.user.id, B.user.id);
    const dm = await rawRpc(port, "openOrCreateDm", { targetUserId: B.user.id }, A.sessionToken);
    const dmId = dm.dmId;
    const pcA = new E2eClient({ callServer: raw, getMyKey: (id) => pcKeys.a.get(id) || null });
    const pcB = new E2eClient({ callServer: raw, getMyKey: (id) => pcKeys.b.get(id) || null });

    const secret = "segredo de ponta a ponta " + crypto.randomBytes(4).toString("hex");
    const sealedA = await pcA.encrypt(A.user.id, dmId, { v: 1, t: secret }, A.sessionToken);
    check("Primeira mensagem protegida cria a chave da DM sozinha", sealedA.ok && sealedA.epoch === 1 && String(sealedA.content).startsWith("e2e1:1:"), sealedA.reason || "");
    const sent = await rawRpc(port, "sendMessage", { channelId: dmId, content: sealedA.content }, A.sessionToken);
    check("Mensagem cifrada é aceita na DM", sent.ok, sent.error || "");
    const dbFile = fs.readdirSync(server.dataDir).filter((f) => f.endsWith(".sqlite") || f.endsWith(".sqlite-wal"));
    const onDisk = dbFile.map((f) => fs.readFileSync(path.join(server.dataDir, f)).toString("latin1")).join("");
    const stored = server.sealer.open(server.db.prepare(`SELECT content FROM messages WHERE id = ?`).get(sent.message?.id || "")?.content);
    check("Nem o servidor abrindo a própria criptografia vê o texto", String(stored).startsWith("e2e1:") && !String(stored).includes(secret) && !onDisk.includes(secret));
    const opened = await pcB.decryptMany(B.user.id, dmId, [{ id: "x", content: sent.message.content }], B.sessionToken);
    check("A outra pessoa abre a mensagem no PC dela", opened[0]?.envelope?.t === secret);
    const outsider = new E2eClient({ callServer: raw, getMyKey: (id) => pcKeys.c.get(id) || null });
    const outsiderTry = await outsider.decryptMany(C.user.id, dmId, [{ id: "x", content: sent.message.content }], C.sessionToken);
    check("Quem não está na DM não abre", Boolean(outsiderTry[0]?.locked));
    const infoC = await rawRpc(port, "getChannelKeyInfo", { channelId: dmId }, C.sessionToken);
    check("Quem não está na DM não recebe as chaves dela", !infoC.ok && infoC.status === 403);

    const plain = await rawRpc(port, "sendMessage", { channelId: dmId, content: "texto em claro" }, B.sessionToken);
    check("DM protegida recusa texto em claro (app antigo)", !plain.ok && plain.code === "UPDATE_REQUIRED");
    const poll = await rawRpc(port, "sendMessage", { channelId: dmId, content: sealedA.content, poll: { question: "q?", options: ["a", "b"] } }, A.sessionToken);
    check("DM protegida recusa enquete (ainda não é cifrada)", !poll.ok);
    const plainEdit = await rawRpc(port, "editMessage", { messageId: sent.message.id, newContent: "editada em claro" }, A.sessionToken);
    check("Edição em claro numa DM protegida é recusada", !plainEdit.ok);
    const plainReply = await rawRpc(port, "sendThreadReply", { parentMessageId: sent.message.id, content: "resposta em claro" }, B.sessionToken);
    check("Resposta em tópico em claro numa DM protegida é recusada", !plainReply.ok);
    const plainFile = await rawRpc(port, "sendMessage", { channelId: dmId, content: sealedA.content, attachment: { name: "x.png", url: "/uploads/x.png", isImage: true } }, A.sessionToken);
    check("Arquivo sem cifra numa DM protegida é recusado", !plainFile.ok);

    const again = await rawRpc(port, "createChannelKey", { channelId: dmId, epoch: 1, keys: [] }, B.sessionToken);
    check("Ninguém troca a chave da DM por cima (conflito de época)", !again.ok && again.code === "EPOCH_CONFLICT");
    const before = server.db.prepare(`SELECT wrapped FROM channel_keys WHERE channel_id = ? AND user_id = ?`).get(dmId, B.user.id).wrapped;
    const bInfo = await rawRpc(port, "getChannelKeyInfo", { channelId: dmId }, A.sessionToken);
    const bPub = bInfo.members.find((m) => m.userId === B.user.id);
    const e2eCrypto = require("../electron/e2eCrypto");
    const fake = e2eCrypto.wrapChannelKey(e2eCrypto.newChannelKey(), bPub.publicKey, dmId, 1);
    const overwrite = await rawRpc(port, "shareChannelKey", { channelId: dmId, epoch: 1, targetUserId: B.user.id, wrapped: fake, forKey: bPub.forKey }, A.sessionToken);
    const after = server.db.prepare(`SELECT wrapped FROM channel_keys WHERE channel_id = ? AND user_id = ?`).get(dmId, B.user.id).wrapped;
    check("Uma cópia válida da chave nunca é substituída", overwrite.ok && overwrite.already === true && before === after);

    // Bia forgets her password on another PC (no key there): new keys; Ana's PC re-shares by itself
    process.env.ECO_DEV_RESET_CODES = "1";
    const req = await rawRpc(port, "requestPasswordReset", { email: `bia_${tag}@teste.dev` });
    const reset = await authCall(raw, "resetPassword", { email: `bia_${tag}@teste.dev`, code: req.devCode, newPassword: "BiaNova2026x" }, null, (id, der) => pcKeys.b2.set(id, der), () => null);
    delete process.env.ECO_DEV_RESET_CODES;
    const pcB2 = new E2eClient({ callServer: raw, getMyKey: (id) => pcKeys.b2.get(id) || null });
    const lockedNow = await pcB2.decryptMany(B.user.id, dmId, [{ id: "x", content: sent.message.content }], reset.sessionToken);
    check("Com chaves novas, a mensagem antiga fica trancada até alguém repassar", reset.ok && Boolean(lockedNow[0]?.locked), reset.error || "");
    const reshared = await pcA.reshare(A.user.id, dmId, A.sessionToken);
    const pcB3 = new E2eClient({ callServer: raw, getMyKey: (id) => pcKeys.b2.get(id) || null });
    const backAgain = await pcB3.decryptMany(B.user.id, dmId, [{ id: "x", content: sent.message.content }], reset.sessionToken);
    check("O PC da outra pessoa repassa a chave sozinho e o histórico volta", reshared === 1 && backAgain[0]?.envelope?.t === secret);

    // Someone without keys yet (account from before): the DM stays as it was
    befriend(A.user.id, C.user.id);
    const legacyId = "u_lg" + tag;
    const s3 = crypto.randomBytes(16).toString("hex");
    server.db
      .prepare(
        `INSERT INTO users (id, email, username, password_hash, display_name, created_at, updated_at, version, email_verified, policy_version_accepted, adult_confirmed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, '1.0', 1)`
      )
      .run(legacyId, `${legacyId}@teste.dev`, legacyId, `scrypt$${s3}$${crypto.scryptSync("Velha2026x", s3, 64).toString("hex")}`, "Velha", "01 Jan 2026", Date.now());
    befriend(A.user.id, legacyId);
    const dmLegacy = await rawRpc(port, "openOrCreateDm", { targetUserId: legacyId }, A.sessionToken);
    const tryLegacy = await pcA.encrypt(A.user.id, dmLegacy.dmId, { v: 1, t: "oi" }, A.sessionToken);
    const plainOk = await rawRpc(port, "sendMessage", { channelId: dmLegacy.dmId, content: "oi em claro" }, A.sessionToken);
    check("Com quem ainda não tem chaves, a DM continua funcionando como antes", !tryLegacy.ok && tryLegacy.reason === "MEMBER_WITHOUT_KEYS" && plainOk.ok);

    // Encrypted files: opaque bytes, never shown inline by the server
    const blob = crypto.randomBytes(300).toString("base64");
    const up = await rawRpc(port, "uploadMedia", { fileName: "arquivo.bin", mimeType: "application/octet-stream", base64Data: blob, purpose: "e2e" }, A.sessionToken);
    const served = up.ok ? await request(port, "GET", new URL(up.url).pathname + new URL(up.url).search) : null;
    check(
      "Arquivo cifrado é aceito e servido como download opaco",
      up.ok && served && served.status === 200 && /octet-stream/.test(served.headers["content-type"] || "") && /attachment/.test(served.headers["content-disposition"] || "")
    );
  }

  // ---- End-to-end server channels ------------------------------------------------
  {
    server.authAttempts.clear();
    const { E2eClient } = require("../electron/e2eClient");
    const e2eCrypto = require("../electron/e2eCrypto");
    const raw = (a, p, tk) => rawRpc(port, a, p, tk);
    const keys = new Map(); // userId -> private key, one "PC" each
    const tag = crypto.randomBytes(3).toString("hex");
    const signUp = (name) =>
      authCall(raw, "register", { email: `${name}_${tag}@teste.dev`, username: `${name}_${tag}`, displayName: name, password: `${name}Senha2026x`, acceptPolicy: true, adultConfirmed: true }, null, (id, der) => keys.set(id, der));
    const pc = () => new E2eClient({ callServer: raw, getMyKey: (id) => keys.get(id) || null });
    const Dono = await signUp("dono");
    const Bia = await signUp("biag");
    const Caio = await signUp("caiog");
    const g = await rawRpc(port, "createGuild", { name: "Servidor E2E " + tag, isPublic: true }, Dono.sessionToken);
    const ch = g.generalChannelId;
    await rawRpc(port, "joinPublicGuild", { guildId: g.guildId }, Bia.sessionToken);
    // Someone from before (no keys yet) is in the server too
    const legacyId = "u_lgg" + tag;
    const s3 = crypto.randomBytes(16).toString("hex");
    server.db
      .prepare(
        `INSERT INTO users (id, email, username, password_hash, display_name, created_at, updated_at, version, email_verified, policy_version_accepted, adult_confirmed)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 1, '1.0', 1)`
      )
      .run(legacyId, `${legacyId}@teste.dev`, legacyId, `scrypt$${s3}$${crypto.scryptSync("Velha2026x", s3, 64).toString("hex")}`, "Velha", "01 Jan 2026", Date.now());
    server.db.prepare(`INSERT INTO guild_members (guild_id, user_id, roles_json, joined_at) VALUES (?, ?, '[]', ?)`).run(g.guildId, legacyId, Date.now());

    const segredo = "segredo do servidor " + crypto.randomBytes(4).toString("hex");
    const pcDono = pc();
    const sealed1 = await pcDono.encrypt(Dono.user.id, ch, { v: 1, t: segredo }, Dono.sessionToken);
    check("Canal de servidor fica protegido na primeira mensagem (mesmo com alguém ainda sem chaves)", sealed1.ok && sealed1.epoch === 1, sealed1.reason || "");
    const sent1 = await rawRpc(port, "sendMessage", { channelId: ch, content: sealed1.content }, Dono.sessionToken);
    const stored1 = server.sealer.open(server.db.prepare(`SELECT content FROM messages WHERE id = ?`).get(sent1.message?.id || "")?.content);
    check("Servidor guarda só o texto cifrado do canal", sent1.ok && String(stored1).startsWith("e2e1:") && !String(stored1).includes(segredo));
    const biaOpen = await pc().decryptMany(Bia.user.id, ch, [{ id: "x", content: sent1.message.content }], Bia.sessionToken);
    check("Outro membro abre a mensagem do canal", biaOpen[0]?.envelope?.t === segredo);
    const plainG = await rawRpc(port, "sendMessage", { channelId: ch, content: "em claro" }, Bia.sessionToken);
    check("Canal protegido recusa texto em claro (app antigo)", !plainG.ok && plainG.code === "UPDATE_REQUIRED");
    const noCheck = await rawRpc(port, "createChannelKey", { channelId: (await rawRpc(port, "createChannel", { guildId: g.guildId, name: "outro", type: "text" }, Dono.sessionToken)).channelId, epoch: 1, keys: [] }, Dono.sessionToken);
    check("Chave de canal de servidor exige a prova da chave", !noCheck.ok);

    // Polls: question and options only inside the encrypted message
    const pergunta = "qual pizza " + tag;
    const sealedPoll = await pcDono.encrypt(Dono.user.id, ch, { v: 1, t: "", p: { q: pergunta, o: ["calabresa", "marguerita"] } }, Dono.sessionToken);
    const pollSent = await rawRpc(port, "sendMessage", { channelId: ch, content: sealedPoll.content, poll: { e2e: true, count: 2 } }, Dono.sessionToken);
    const pollRow = server.sealer.open(server.db.prepare(`SELECT poll_json FROM messages WHERE id = ?`).get(pollSent.message?.id || "")?.poll_json);
    check("Enquete protegida: o servidor não vê pergunta nem opções", pollSent.ok && !String(pollRow).includes(pergunta) && !String(pollRow).includes("calabresa"));
    const vote = await rawRpc(port, "votePoll", { messageId: pollSent.message.id, optionId: "o2" }, Bia.sessionToken);
    check("Votar em enquete protegida funciona", vote.ok && (vote.poll.votes.o2 || []).includes(Bia.user.id));
    const plainPoll = await rawRpc(port, "sendMessage", { channelId: ch, content: sealedPoll.content, poll: { question: "q?", options: ["a", "b"] } }, Dono.sessionToken);
    check("Enquete em claro num canal protegido é recusada", !plainPoll.ok);

    // Links: the app declares them, the server still applies the permission
    const guildRow = server.db.prepare(`SELECT everyone_permissions_json FROM guilds WHERE id = ?`).get(g.guildId);
    const everyone = server.getEveryonePermissions({ everyone_permissions_json: guildRow.everyone_permissions_json }).filter((f) => f !== "EMBED_LINKS");
    server.db.prepare(`UPDATE guilds SET everyone_permissions_json = ? WHERE id = ?`).run(JSON.stringify(everyone), g.guildId);
    const linkSealed = await pc().encrypt(Bia.user.id, ch, { v: 1, t: "olha https://exemplo.dev" }, Bia.sessionToken);
    const linkTry = await rawRpc(port, "sendMessage", { channelId: ch, content: linkSealed.content, hasLinks: true }, Bia.sessionToken);
    check("Permissão de links vale também em mensagens cifradas", !linkTry.ok && linkTry.status === 403);
    server.db.prepare(`UPDATE guilds SET everyone_permissions_json = ? WHERE id = ?`).run(guildRow.everyone_permissions_json, g.guildId);

    // New member: an online member's app hands over the keys, history opens
    await rawRpc(port, "joinPublicGuild", { guildId: g.guildId }, Caio.sessionToken);
    const before = await pc().decryptMany(Caio.user.id, ch, [{ id: "x", content: sent1.message.content }], Caio.sessionToken);
    const handed = await pc().reshare(Bia.user.id, ch, Bia.sessionToken);
    const after = await pc().decryptMany(Caio.user.id, ch, [{ id: "x", content: sent1.message.content }], Caio.sessionToken);
    check("Novo membro recebe a chave de outro membro sozinho e lê o histórico", Boolean(before[0]?.locked) && handed >= 1 && after[0]?.envelope?.t === segredo);

    // Planted copy: a member hands over a key that isn't the channel's
    const Davi = await signUp("davig");
    await rawRpc(port, "joinPublicGuild", { guildId: g.guildId }, Davi.sessionToken);
    const infoD = await rawRpc(port, "getChannelKeyInfo", { channelId: ch }, Caio.sessionToken);
    const dPub = infoD.members.find((m) => m.userId === Davi.user.id);
    const planted = e2eCrypto.wrapChannelKey(e2eCrypto.newChannelKey(), dPub.publicKey, ch, 1);
    const plant = await rawRpc(port, "shareChannelKey", { channelId: ch, epoch: 1, targetUserId: Davi.user.id, wrapped: planted, forKey: dPub.forKey }, Caio.sessionToken);
    const pcDavi = pc();
    const tricked = await pcDavi.decryptMany(Davi.user.id, ch, [{ id: "x", content: sent1.message.content }], Davi.sessionToken);
    await new Promise((r) => setTimeout(r, 150));
    const gone = !server.db.prepare(`SELECT 1 FROM channel_keys WHERE channel_id = ? AND epoch = 1 AND user_id = ?`).get(ch, Davi.user.id);
    const replant = await rawRpc(port, "shareChannelKey", { channelId: ch, epoch: 1, targetUserId: Davi.user.id, wrapped: planted, forKey: dPub.forKey }, Caio.sessionToken);
    check("Cópia plantada é recusada pelo app de quem recebe", plant.ok && Boolean(tricked[0]?.locked) && gone);
    check("Quem plantou não consegue entregar outra cópia", !replant.ok && replant.code === "SHARE_REFUSED");
    await pc().reshare(Bia.user.id, ch, Bia.sessionToken);
    const fixed = await pc().decryptMany(Davi.user.id, ch, [{ id: "x", content: sent1.message.content }], Davi.sessionToken);
    check("Outro membro entrega a chave certa e a mensagem abre", fixed[0]?.envelope?.t === segredo);

    // Someone is kicked: their copies go, the next message uses a new key
    const kick = await rawRpc(port, "kickMember", { guildId: g.guildId, targetUserId: Bia.user.id }, Dono.sessionToken);
    const biaRows = server.db.prepare(`SELECT COUNT(*) AS n FROM channel_keys WHERE channel_id = ? AND user_id = ?`).get(ch, Bia.user.id).n;
    check("Quem é expulso perde as cópias das chaves do servidor", kick.ok && biaRows === 0);
    const oldKey = await rawRpc(port, "sendMessage", { channelId: ch, content: e2eCrypto.encryptMessage({ v: 1, t: "velha" }, crypto.randomBytes(32), ch, 1) }, Caio.sessionToken);
    check("Depois de alguém sair, a chave antiga não serve mais para enviar", !oldKey.ok && oldKey.code === "E2E_STALE");
    const segredo2 = "depois da saída " + tag;
    const sealed2 = await pc().encrypt(Caio.user.id, ch, { v: 1, t: segredo2 }, Caio.sessionToken);
    const sent2 = await rawRpc(port, "sendMessage", { channelId: ch, content: sealed2.content }, Caio.sessionToken);
    const epoch2Bia = server.db.prepare(`SELECT 1 FROM channel_keys WHERE channel_id = ? AND epoch = 2 AND user_id = ?`).get(ch, Bia.user.id);
    const donoReads = await pc().decryptMany(Dono.user.id, ch, [{ id: "x", content: sent2.message?.content }], Dono.sessionToken);
    check("Próxima mensagem cria chave nova sem quem saiu", sealed2.ok && sealed2.epoch === 2 && sent2.ok && !epoch2Bia && donoReads[0]?.envelope?.t === segredo2);
    const biaInfo = await rawRpc(port, "getChannelKeyInfo", { channelId: ch }, Bia.sessionToken);
    check("Quem saiu não recebe mais nada das chaves do canal", !biaInfo.ok && biaInfo.status === 403);
    const noRotate = await rawRpc(port, "createChannelKey", { channelId: ch, epoch: 3, keyCheck: "0".repeat(64), keys: [] }, Caio.sessionToken);
    check("Ninguém troca a chave à toa (só depois de alguém sair)", !noRotate.ok && noRotate.code === "EPOCH_CONFLICT");
  }

  // ---- Calls: nobody stays in a call as a ghost ----------------------------------
  const voiceCh = server.db.prepare(`SELECT id FROM channels WHERE guild_id = ? AND type = 'voice' LIMIT 1`).get(guildId);
  const joinedCall = await rpc(port, "joinVoiceChannel", { guildId, channelId: voiceCh?.id }, tokenPeer);
  const roomHas = (uid) => Boolean(server.voiceRooms.get(voiceCh?.id)?.has(uid));
  check("Entrar na call funciona", joinedCall.ok && roomHas(regPeer.user.id));
  const pingOk = await rpc(port, "voicePing", {}, tokenPeer);
  check("Sinal de vida da call responde que a pessoa está nela", pingOk.ok && pingOk.inRoom === true);
  server.sweepVoiceGhosts(Date.now() + 20_000);
  check("Quem manda sinal de vida não é tirado da call", roomHas(regPeer.user.id));
  server.sweepVoiceGhosts(Date.now() + 60_000);
  check("Sem sinal de vida por 45 s a pessoa sai da call", !roomHas(regPeer.user.id));
  const pingGone = await rpc(port, "voicePing", {}, tokenPeer);
  check("Depois de sair, o sinal de vida avisa que não está mais na call", pingGone.ok && pingGone.inRoom === false);
  await rpc(port, "joinVoiceChannel", { guildId, channelId: voiceCh?.id }, tokenAuthor);
  server.sweepVoiceGhosts(Date.now() + 120_000);
  check("Cliente antigo (nunca mandou sinal) só sai ao fechar a conexão", roomHas(regAuthor.user.id));
  await rpc(port, "leaveVoiceChannel", {}, tokenAuthor);

  // ---- Feedback to the administrator --------------------------------------------
  const fbAnon = await rpc(port, "sendFeedback", { kind: "bug", message: "sem login nenhum" }, null);
  check("Enviar feedback exige login", !fbAnon.ok && fbAnon.status === 401);
  const fbShort = await rpc(port, "sendFeedback", { kind: "bug", message: "oi" }, tokenAuthor);
  check("Feedback vazio ou curto demais é recusado", !fbShort.ok);
  const fbText = "Sugestão de teste " + crypto.randomBytes(6).toString("hex");
  const fbSent = await rpc(port, "sendFeedback", { kind: "sugestao", message: fbText, appVersion: "9.9.9" }, tokenAuthor);
  check("Feedback é aceito", fbSent.ok);
  const fbRaw = server.db.prepare(`SELECT message FROM feedback WHERE user_id = ?`).get(regAuthor.user.id);
  check("Feedback fica criptografado no banco", Boolean(fbRaw) && String(fbRaw.message).startsWith("enc1:") && !String(fbRaw.message).includes(fbText));
  const fbListUser = await rpc(port, "listFeedback", {}, tokenPeer);
  check("Quem não é o administrador não lê o feedback", !fbListUser.ok && fbListUser.status === 403);
  const fbSelfAdmin = await rpc(port, "listFeedback", {}, tokenAuthor);
  check("Nem o autor consegue listar a caixa", !fbSelfAdmin.ok && fbSelfAdmin.status === 403);
  // Same e-mail as the administrator but not confirmed: still no access
  server.db.prepare(`UPDATE users SET email = 'davwits@gmail.com', email_verified = 0 WHERE id = ?`).run(regPeer.user.id);
  const fbUnverified = await rpc(port, "listFeedback", {}, tokenPeer);
  check("E-mail de administrador sem confirmar não dá acesso", !fbUnverified.ok);
  server.db.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).run(regPeer.user.id);
  const fbAdmin = await rpc(port, "listFeedback", {}, tokenPeer);
  check("O administrador lê o feedback (descriptografado)", fbAdmin.ok && fbAdmin.items.some((i) => i.message === fbText && i.kind === "sugestao" && i.appVersion === "9.9.9"));
  const meAdmin = await rpc(port, "getStateSnapshot", {}, tokenPeer);
  check("Só a conta de administrador recebe a marca isAppAdmin", JSON.stringify(meAdmin).includes('"isAppAdmin":true') && !JSON.stringify(await rpc(port, "getStateSnapshot", {}, tokenAuthor)).includes('"isAppAdmin":true'));
  let burst = null;
  for (let i = 0; i < 6; i++) burst = await rpc(port, "sendFeedback", { kind: "outro", message: "mensagem de teste número " + i }, tokenAuthor);
  check("Limite de envios por hora", burst && !burst.ok && burst.status === 429);
  const fbExport = await rpc(port, "exportMyData", {}, tokenAuthor);
  check("Feedback enviado aparece em Baixar meus dados", fbExport.ok && fbExport.data.feedbackSent.some((f) => f.message === fbText));

  const delNoPw = await rpc(port, "deleteMyAccount", { confirm: "EXCLUIR" }, tokenAuthor);
  check("Excluir conta exige a senha", !delNoPw.ok);
  const delNoWord = await rpc(port, "deleteMyAccount", { currentPassword: "falcao99dourado", confirm: "" }, tokenAuthor);
  check("Excluir conta exige digitar EXCLUIR", !delNoWord.ok);
  const delOk = await rpc(port, "deleteMyAccount", { currentPassword: "falcao99dourado", confirm: "excluir" }, tokenAuthor);
  const db = server.db;
  const gone = !db.prepare(`SELECT 1 FROM users WHERE id = ?`).get(regAuthor.user.id) && !db.prepare(`SELECT 1 FROM messages WHERE author_id = ?`).get(regAuthor.user.id);
  const guildAfter = db.prepare(`SELECT owner_id FROM guilds WHERE id = ?`).get(guildId);
  check("Conta excluída leva mensagens e sessões junto", delOk.ok && gone, delOk.error || "");
  check("Servidor da pessoa passa para outro membro (não some)", guildAfter && guildAfter.owner_id === regPeer.user.id);
  const afterDelete = await rpc(port, "exportMyData", {}, tokenAuthor);
  check("Sessão da conta excluída deixa de valer", !afterDelete.ok);
  const logged = db.prepare(`SELECT COUNT(*) AS n FROM privacy_log WHERE event = 'ACCOUNT_DELETED'`).get().n;
  const logLeaks = JSON.stringify(db.prepare(`SELECT * FROM privacy_log`).all()).includes(regAuthor.user.id);
  check("Exclusão fica registrada sem guardar quem era", logged === 1 && !logLeaks);
  check("Excluir a conta apaga o feedback dela", server.db.prepare(`SELECT COUNT(*) AS n FROM feedback WHERE user_id = ?`).get(regAuthor.user.id).n === 0);

  // ---- Stylesheet ---------------------------------------------------------------
  // A brace left open swallows every rule after it (it hid the privacy screens in 1.2.27)
  const css = fs.readFileSync(path.join(__dirname, "..", "src", "styles", "app.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  let depth = 0;
  let lowest = 0;
  for (const ch of css) {
    if (ch === "{") depth++;
    if (ch === "}") depth--;
    lowest = Math.min(lowest, depth);
  }
  check("Folha de estilos sem chave aberta ou sobrando", depth === 0 && lowest === 0, `profundidade final ${depth}`);

  // ---- Update signatures ------------------------------------------------------
  const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const manifest = Buffer.from(JSON.stringify({ version: "99.0.0", sha256: "a".repeat(64), size: 1, publishedAt: "x" }));
  const foreignSig = crypto.sign("sha256", manifest, { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64");
  let rejected = false;
  try {
    readSignedManifest(manifest, foreignSig, "1.0.0");
  } catch (e) {
    rejected = e.message === "signature";
  }
  check("Atualização assinada com outra chave é recusada", rejected);

  server.server.close();
  strict.server.server.close();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed} de ${results.length} verificações de segurança passaram`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
