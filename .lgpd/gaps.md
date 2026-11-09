# Pendências de conformidade e segurança

| # | Pendência | Norma / motivo | Quem | Situação |
|---|---|---|---|---|
| 1 | Criar e-mail só do Huddle e preencher `privacyContactEmail` | Res. 2/2022 Art. 11 (canal do titular) | responsável | aberta |
| 2 | Revisão jurídica da política e dos termos v1.1 | boa prática (skill lgpd-privacy-policy) | responsável | aberta |
| 3 | Trocar a senha do banco do Supabase colada em conversa | Art. 46 (segurança) | responsável | aberta |
| 4 | Senha (passphrase) na chave SSH do servidor | Art. 46 | responsável | aberta |
| 5 | GitHub: 2FA, proteção do `main`, secret scanning | Art. 46 | responsável | aberta |
| 6 | Copiar as chaves `/etc/eco/data.key` e `backup.key` para lugar seguro offline | continuidade (sem elas os dados não abrem) | responsável | aberta |
| 7 | Assinatura de código do instalador | confiança do Windows/antivírus | responsável (custo) | aberta |
| 8 | Criptografia de ponta a ponta das mensagens | DMs (1.2.33) e servidores (1.2.34); política v1.1 informa os limites (metadados, mensagens antigas, sem verificação de chaves) | — | resolvida |
| 9 | Verificação de idade real se abrir ao público | ECA Digital Art. 9º | antes de abrir ao público | aberta |
| 10 | `ALLOW_LEGACY_EVENT_TOKEN=0` quando todos estiverem na 1.2.15+ | Art. 46 | responsável | aberta |
| 11 | Backup fora do servidor (cópia criptografada em outro lugar) | disponibilidade | projeto futuro | aberta |

Resolvidas nesta rodada (1.2.27): consentimento e 18+ no cadastro; aceite das contas existentes; baixar dados; excluir conta; política e termos no app; mensagens criptografadas no banco; backups criptografados com 14 dias; cópias antigas sem criptografia removidas; permissões do banco; registros do sistema por 30 dias; login salvo criptografado no PC; opção de ocultar IP; STUN próprio no lugar do Google; registro de pedidos de privacidade.
