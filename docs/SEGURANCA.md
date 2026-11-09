# Segurança do Huddle

Resumo do que protege o app, o servidor e o site, e do que ainda depende de você.
Atualizado na versão 1.2.27.

## Atualizações assinadas
- Cada versão publica `manifest.json` (versão, tamanho, SHA-256) e `manifest.sig`
  (ECDSA P-256). A chave privada fica só no seu PC (`docs/PUBLICAR.md`).
- O app (`electron/main.js` + `electron/updateSignature.js`), o instalador
  (`installer/Instalador.cs`) e o `scripts/install.ps1` recusam pacote sem
  assinatura válida, com tamanho ou hash diferente, ou com versão igual/mais antiga.
- O script que troca os arquivos confere o hash de novo logo antes de instalar.
- Limite honesto: quem baixa o **instalador** ou roda o comando do PowerShell pela
  primeira vez confia no que o servidor entrega naquele momento. Um certificado de
  assinatura de código do Windows (pago) fecharia esse ponto e o aviso do SmartScreen.

## App (Electron 45)
- Electron 45.2.2 (Chrome 156), versão com suporte.
- Páginas em sandbox, `contextIsolation`, sem `nodeIntegration`, sem `<webview>`,
  DevTools só fora do app instalado (`HUDDLE_DEVTOOLS=1` libera).
- CSP nas páginas: só scripts do próprio app (nada inline ou remoto);
  `wasm-unsafe-eval` só para o filtro de ruído.
- Todo canal IPC só responde às páginas do próprio app (`isTrustedIpcSender`).
- A página só altera 5 configurações, cada uma com tipo validado.
- Permissões (microfone, câmera, tela, notificações) só para as páginas do app;
  navegação para fora e janelas novas bloqueadas; links externos só `http(s)`.
- Links `eco://` só no formato `eco://convite/<código>`.
- Notificações do Windows com o nome e o ícone do Huddle (atalho com o ID do app e
  registro em `HKCU\Software\Classes\AppUserModelId`); versões de desenvolvimento e
  os testes não mostram notificações.
- Login salvo em `%APPDATA%\Eco\auth-store.json` criptografado com a proteção do
  Windows (DPAPI, via `safeStorage`), só depois que a chave dela já está gravada
  (a falha antiga era a chave se perder num fechamento forçado). Se um dia não
  abrir, a pessoa só digita a senha de novo.

## Servidor (backend)
- Senhas com scrypt e sal; contas novas e trocas de senha exigem 8+ caracteres
  com letras e números e recusam senhas comuns.
- Toda ação é feita como o dono da sessão; limite de login e de criação de contas;
  limite por pessoa em todas as ações (mensagens, uploads, servidores, convites).
- Pedidos maiores que 2 MB só para upload.
- Canal de eventos com bilhete de uso único (1 minuto) preso à sessão; o token
  de sessão não vai mais na URL (apps antigos ainda aceitos: `ALLOW_LEGACY_EVENT_TOKEN`).
- Anexos de conversa (`file_*`, `attachment_*`) só com link assinado que vence em
  24-48 h; avatares, banners e sons continuam públicos.
- Cabeçalhos `nosniff`, `no-referrer`, `DENY` em tudo; CSP sem scripts na página de convite.
- Testes: `npm run test:security` (24 verificações tentando burlar cada proteção).

## Dados guardados (1.2.27)
- Texto das mensagens, respostas, enquetes e dados de anexos criptografados no banco
  (AES-256-GCM, `electron/dataCrypto.js`). A chave fica em `/etc/eco/data.key`,
  fora do banco e dos backups: uma cópia do banco sozinha não mostra as mensagens.
- Backup diário criptografado (`/usr/local/sbin/eco-backup`, chave `/etc/eco/backup.key`),
  guardado 14 dias. Cópias antigas sem criptografia foram removidas (`ops/privacidade-servidor.sh`).
- Banco e uploads legíveis só pelo app (UMask 0077); registros do sistema por até 30 dias.
- Chamadas usam o STUN do próprio servidor (o do Google não vê mais o IP de ninguém) e há
  a opção "Ocultar meu IP nas chamadas" (só retransmissão).

## Ponta a ponta — fase 1: chaves da conta (1.2.32)

- A senha não sai do PC. `electron/authClient.js` (processo principal) deriva do
  sal da conta, com scrypt (N=2^15) e HKDF, uma `authKey` (vai ao servidor, que
  guarda só um hash scrypt dela) e uma `encKey` (nunca sai do PC).
- Cada conta tem um par X25519 (`electron/accountKeys.js`). A chave privada vai
  ao servidor só cifrada com a `encKey` (AES-256-GCM): um login em outro PC
  recebe esse pacote e o abre sozinho. No PC, fica em `account-keys.json`,
  cifrada pelo Windows (safeStorage), e sai junto com o logout.
- Contas antigas mudam sozinhas: no próximo login com senha, ou na primeira
  confirmação de senha numa sessão salva. Depois disso, o servidor recusa a
  senha em texto (código `UPDATE_REQUIRED`), e o cadastro só aceita o formato novo.
- "Esqueci minha senha": código por e-mail (nunca devolvido na resposta, só
  aos testes com `ECO_DEV_RESET_CODES=1`), permissão de uso único por 10 min,
  20 pedidos por rede a cada 15 min. A senha nova vira chaves no PC; se o PC
  ainda tem a chave da conta (ela fica enquanto a conta está em "Contas neste
  dispositivo"), a mesma chave é mantida; senão a conta ganha chaves novas e
  o servidor avisa `USER_KEYS_CHANGED`. Todas as sessões são encerradas.
- Limite sem verificação de chaves: um servidor alterado de propósito poderia
  entregar chaves falsas. Protege contra vazamento do banco e dos backups e
  contra leitura por quem administra o servidor.
- Próximas fases: DMs cifradas, servidores e canais (repasse automático de
  chaves e troca de chave quando alguém sai), busca e exportação no app e
  política 1.1.

## Ponta a ponta — fase 2: DMs (1.2.33)

- Cada DM tem uma chave sorteada no PC de quem manda a primeira mensagem
  protegida (`electron/e2eClient.js`), entregue a cada pessoa cifrada com a
  chave pública dela (X25519 efêmero + HKDF + AES-256-GCM, `electron/e2eCrypto.js`).
  O servidor guarda só essas cópias (`channel_keys`) e a época atual (`channel_e2e`).
- Mensagem: `e2e1:<época>:` + AES-256-GCM com a chave da DM, ligada à conversa e
  à época. O texto, e nome, tipo e chave de cada arquivo, vão juntos dentro dela.
  Arquivos são cifrados no PC (chave própria) e enviados como bytes opacos (`e2e_*.bin`).
- Tudo roda no processo principal; a página só recebe o texto aberto.
- DM protegida: o servidor recusa texto, edição, resposta ou arquivo sem cifra
  (`UPDATE_REQUIRED`) e enquetes. Uma cópia válida da chave nunca é substituída.
- Chaves novas ("Esqueci minha senha" em outro PC): o servidor avisa
  `USER_KEYS_CHANGED` e o app da outra pessoa repassa a chave sozinho.
- Contas de antes com login salvo confirmam a senha uma vez (aviso na DM).
- Limites: sem verificação de chaves (um servidor alterado de propósito poderia
  entregar uma chave falsa); metadados (quem fala com quem, quando, tamanhos)
  continuam visíveis; mensagens enviadas antes de a DM ficar protegida
  continuam só com a criptografia do servidor.

## Ponta a ponta — fase 3: canais de servidor (1.2.34)

- Cada canal (texto e chat da call) tem sua chave, como as DMs. Fica protegido na
  primeira mensagem de quem já tem chaves; quem ainda não tem (conta antiga com
  login salvo) recebe a cópia assim que confirmar a senha.
- Quem entra no servidor recebe as chaves (e o histórico) do app de qualquer
  membro online, sozinho (`GUILD_MEMBER_JOINED` → `reshareGuild`).
- Quem sai, é expulso ou banido perde as cópias, e o canal fica com
  `rotate_pending`: a próxima mensagem cria uma época nova sem essa pessoa, e o
  servidor recusa mensagens na época antiga (`E2E_STALE`, o app sela de novo).
  Época nova só depois de alguém sair.
- Prova da chave (`channel_key_checks`): quem cria a chave publica um HMAC dela.
  Uma cópia entregue depois que não confere (ou não abre) é recusada pelo app de
  quem recebe (`rejectChannelKey`), e quem a entregou não pode entregar outra;
  outro membro repassa a certa.
- Enquetes: pergunta e opções vão dentro da mensagem cifrada; o servidor só
  conta votos por opção. Links: o app avisa que há link (`hasLinks`) para a
  permissão "Inserir links" continuar valendo.
- Apagar canal, servidor ou conta apaga as chaves junto.
- Limites: os mesmos das DMs; mensagens de antes de o canal ficar protegido
  continuam só com a criptografia do servidor.

## Fase 4: política 1.1 e versão mínima (1.2.35)

- Busca e menções já rodavam no PC, sobre o texto aberto: nada mudou para elas.
- Política e Termos v1.1 (`.lgpd/policies/*-v1.1.md`) explicam a proteção de ponta
  a ponta e seus limites. O servidor registra a versão que cada app mostrou
  (`policyVersion`; app antigo = 1.0) e devolve `policyVersionAccepted`; da 1.2.35
  em diante o app pede o aceite de novo quando a versão aceita não é a atual. Assim
  ninguém aceita a 1.1 lendo o texto da 1.0, e ninguém fica preso numa versão antiga.
- Versão mínima: o app manda `X-Huddle-Version` em todo pedido. Com
  `ECO_MIN_APP_VERSION` (ou `minAppVersion` na config) o servidor responde 426
  `APP_TOO_OLD` a apps mais antigos (ou sem o cabeçalho, ou seja, antes da 1.2.35),
  e o app mostra só a tela "Atualize o Huddle" com o botão de atualizar. Desligado
  por padrão.

## Privacidade (LGPD) — pasta `.lgpd/`
- Política de Privacidade e Termos de Uso v1.1 no app (gerados de `.lgpd/policies/` por
  `scripts/build-legal.js`) e no site.
- Cadastro exige 18+ e aceite; contas existentes aceitam uma vez por versão.
- *Configurações > Privacidade e dados*: baixar meus dados (JSON), excluir minha conta
  (senha + "EXCLUIR"; servidores passam para outro membro), ocultar IP, documentos.
- Pedidos registrados em `privacy_log` com hash irreversível (5 anos).
- ROPA, plano de incidentes, operadores, transferências e pendências em `.lgpd/`.

## Máquina do servidor
`ops/endurecer-servidor.sh`: pacotes atualizados, fail2ban no SSH, root sem SSH,
rpcbind desligado, backup diário do banco (14 dias, só root lê), cabeçalhos extras
no Caddy. Já existiam: firewall que recusa tudo fora 22/80/443/voz, SSH só por
chave, app só em 127.0.0.1 atrás do Caddy com HTTPS e HSTS, coturn autenticado e
recusando redes internas.

`ops/apagar-conta-de-teste.sh`: remove a conta de teste criada por engano.

## Site (huddle-call.vercel.app)
`vercel.json` com CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`,
`Permissions-Policy`; scripts de CDN com SRI (integridade conferida).

## O que depende de você
1. Guardar uma cópia da chave privada de assinatura em lugar seguro e offline.
2. Trocar a senha do banco do Supabase que foi colada numa conversa.
3. GitHub: verificação em duas etapas, proteção do branch `main`, "secret
   scanning" e "push protection" nos dois repositórios.
4. Pôr uma senha (passphrase) na chave SSH do servidor (`~/.ssh/eco-server.key`).
5. Quando todos estiverem na 1.2.15+, ligar `ALLOW_LEGACY_EVENT_TOKEN=0` no servidor.
6. (Opcional) Certificado de assinatura de código do Windows.

## Limites que continuam
- Mensagens de antes da proteção de ponta a ponta (antes da 1.2.33 nas DMs e da
  1.2.34 nos servidores) seguem só com a criptografia do banco, que o servidor abre.
- Metadados (quem fala com quem, quando, tamanhos, reações, votos) continuam
  visíveis para o servidor; não há verificação de chaves.
- A voz é P2P por padrão: quem está na call vê o IP de quem fala com ele, a menos
  que a pessoa ligue "Ocultar meu IP nas chamadas".
- Dependências de build com alertas moderados do `npm audit` (minimatch, usado só
  ao empacotar; nada disso vai para o app).
