# Registro de incidentes (guardar por 5 anos: Res. CD/ANPD nº 15/2024, Art. 10)

| Data do conhecimento | O que aconteceu | Dados e pessoas afetados | Notificável? (Art. 5º) e por quê | Medidas |
|---|---|---|---|---|
| 2026-11-08 | Revisão de segurança encontrou cópias antigas do banco sem criptografia guardadas no servidor desde outubro (backups manuais antes de cada versão), algumas legíveis por outros usuários do sistema | todas as contas e mensagens da época; nenhum acesso indevido identificado | Não: não há sinal de acesso por terceiros (servidor só com login por chave SSH, sem outros usuários reais); sem risco relevante identificado | cópias com mais de 14 dias apagadas, as demais criptografadas; permissões restritas; backup passa a ser criptografado (`ops/privacidade-servidor.sh`) |
| 2026-11-08 | A senha do banco do Supabase foi colada numa conversa com assistente de IA (registrado em `docs/SEGURANCA.md`) | nenhum dado de usuário fica no Supabase (só a função que envia o e-mail) | Não: sem dado pessoal exposto | trocar a senha do banco do Supabase (pendente do responsável) |
