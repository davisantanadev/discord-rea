# Registro de Operações de Tratamento (ROPA, LGPD Art. 37)

**Controlador**: Davi Santana (pessoa física, Brasil), mantenedor do Huddle
**Contato / encarregado**: ver `.lgpd/encarregado.md`
**Versão**: 1.1 · **Data**: 2026-11-09 · **Próxima revisão**: 2027-05-09

Titulares: só **usuários adultos** (18+), com confirmação no cadastro. Nenhum dado sensível (Art. 5º, II) é pedido; o conteúdo livre das mensagens pode conter qualquer coisa que o usuário decida escrever. O app não toma **decisão automatizada**.

## A001 — Conta e autenticação

| Campo | Conteúdo |
|---|---|
| Finalidade | criar a conta, fazer login, recuperar acesso e verificar o e-mail |
| Base legal | Art. 7º, V (execução de contrato: Termos de Uso) |
| Dados | e-mail, @username, nome de exibição, sessões (datas), códigos de verificação; desde a 1.2.32 a senha não chega ao servidor: ele guarda o hash scrypt de uma chave derivada dela no PC (scrypt + HKDF), o sal, a chave pública X25519 da conta e a chave privada cifrada com uma chave que só a senha produz (AES-256-GCM) |
| Fonte | o próprio titular |
| Operadores | Oracle Cloud (hospedagem), Supabase + Brevo (envio do código por e-mail) |
| Transferência internacional | sim, só e-mail + código (Supabase/Brevo): `transfers.md` |
| Retenção | enquanto a conta existir; sessões vencem após 30 dias sem uso; códigos em minutos |
| Segurança | HTTPS, scrypt com sal, limite de tentativas, sessão com hash no banco, bilhete de uso único no canal de eventos |

## A002 — Perfil

| Campo | Conteúdo |
|---|---|
| Finalidade | mostrar o perfil para as pessoas com quem o titular interage |
| Base legal | Art. 7º, V |
| Dados | foto, banner, pronomes, sobre mim, status, temas, enquadramento |
| Retenção | enquanto a conta existir |
| Segurança | uploads validados (tipo e tamanho); avatar e banner são públicos de propósito (aparecem em convites) |

## A003 — Mensagens e conteúdo

| Campo | Conteúdo |
|---|---|
| Finalidade | entregar mensagens, anexos, reações, enquetes e tópicos a quem pode lê-los |
| Base legal | Art. 7º, V |
| Dados | texto, anexos, reações, enquetes, respostas, fixadas; chaves das conversas cifradas para cada participante (`channel_keys`), época atual (`channel_e2e`) e prova de cada chave (HMAC, `channel_key_checks`) |
| Retenção | até o titular apagar a mensagem ou a conta; backups criptografados por 14 dias |
| Segurança | desde a 1.2.33 (DMs) e a 1.2.34 (servidores): texto, anexos (com nome e tipo) e enquetes **cifrados de ponta a ponta** no PC de quem envia (AES-256-GCM; chave da conversa entregue a cada participante com X25519); o servidor não abre esse conteúdo. O resto (mensagens antigas, respostas, metadados de anexos) criptografado no banco (AES-256-GCM, chave fora do banco); anexos só com link assinado que vence; permissões por cargo |
| Limite | o servidor vê metadados (participantes, autor, horário, tamanhos, reações, fixadas, votos); mensagens de antes da proteção seguem só com a criptografia do banco; sem verificação de chaves (informado na política v1.1) |

## A004 — Relações e servidores

| Campo | Conteúdo |
|---|---|
| Finalidade | amizades, bloqueios, notas pessoais, servidores, cargos e apelidos |
| Base legal | Art. 7º, V |
| Retenção | enquanto a conta existir; na exclusão, servidores com outros membros passam para outro membro |

## A005 — Chamadas de voz, vídeo e tela

| Campo | Conteúdo |
|---|---|
| Finalidade | conectar os participantes da chamada |
| Base legal | Art. 7º, V |
| Dados | endereço IP (trocado entre os participantes); áudio e vídeo **não são gravados** |
| Operadores | servidor STUN/TURN próprio (coturn, Brasil) |
| Retenção | nada é guardado |
| Mitigação | opção "Ocultar meu IP nas chamadas" (só retransmissão) |

## A006 — Atividade (opcional)

| Campo | Conteúdo |
|---|---|
| Finalidade | mostrar "jogando" ou "ouvindo" no perfil |
| Base legal | Art. 7º, I (consentimento: o próprio titular liga e desliga) |
| Dados | nome do jogo e tempo jogado; música e artista do Spotify |
| Operadores | Apple iTunes (capa da música), Steam CDN (capas dos jogos) |
| Transferência internacional | sim: `transfers.md` |

## A007 — Segurança e prova de conformidade

| Campo | Conteúdo |
|---|---|
| Finalidade | proteger as contas, impedir abuso, comprovar o atendimento de pedidos de privacidade |
| Base legal | Art. 7º, IX (legítimo interesse) e Art. 7º, VI (exercício de direitos) |
| Dados | contadores de limite (memória), registros do sistema, `privacy_log` (evento + hash irreversível do id) |
| Retenção | registros do sistema 30 dias; `privacy_log` 5 anos sem identificar o titular |

## A009 — Feedback e sugestões

| Campo | Conteúdo |
|---|---|
| Finalidade | receber sugestões e relatos de problemas de quem usa o app |
| Base legal | Art. 7º, I (consentimento: só existe se a pessoa enviar) |
| Dados | texto escrito, tipo, versão do app, data, vínculo com a conta |
| Acesso | somente a conta do administrador (e-mail confirmado) |
| Retenção | até o administrador apagar ou a pessoa excluir a conta (cascata); entra no "Baixar meus dados" |
| Segurança | texto criptografado no banco (AES-256-GCM); limite de 5 envios por hora por conta |

## A008 — Busca de GIFs

| Campo | Conteúdo |
|---|---|
| Finalidade | buscar e mostrar GIFs quando o titular usa a busca |
| Base legal | Art. 7º, V |
| Dados | termo pesquisado (o servidor do Huddle faz a busca na Giphy e na KLIPY, sem dados do titular); IP do titular quando o PC carrega as imagens dos GIFs |
| Transferência internacional | sim, EUA: `transfers.md` |
