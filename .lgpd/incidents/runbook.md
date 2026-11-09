# Plano de resposta a incidentes (LGPD Art. 48 + Res. CD/ANPD nº 15/2024)

Incidente = acesso, vazamento, perda ou alteração indevida de dados pessoais
(ex.: servidor invadido, chave vazada, backup exposto, conta de admin comprometida).

## Hora 0: descobriu

1. Anote **data e hora** em que soube que dados pessoais foram afetados. Os prazos contam daqui.
2. Registre no `log.md` (todo incidente, notificável ou não, fica guardado por **5 anos**: Art. 10).

## Primeiras horas: conter

- Servidor: `ssh` → `sudo systemctl stop eco` se o ataque estiver em andamento.
- Revogar sessões de todos: `sudo -u eco sqlite3 /var/lib/eco/discord_platform_v2.sqlite "UPDATE sessions SET revoked = 1"`.
- Chave do servidor ou de assinatura vazou: gerar outra (`npm run new-signing-key`; para `/etc/eco/data.key`, recriptografar antes de trocar).
- Guardar evidências (cópia criptografada do banco, `journalctl -u eco`, `/var/log/auth.log`). Não apagar nada.

## Até 24 h: avaliar

- Quais dados? Quantas pessoas? Algum menor (não deveria haver)?
- **Teste do Art. 5º da Res. 15/2024** (os dois juntos = notificar a ANPD):
  - A) pode causar risco ou dano relevante às pessoas? e
  - B) envolve ao menos um destes: dados sensíveis; crianças, adolescentes ou idosos; dados financeiros; **dados de autenticação** (senhas, sessões); sigilo legal; larga escala.
- Escreva a decisão e o porquê no `log.md`.

## Até 3 dias úteis: comunicar (se notificável)

Como pessoa natural sem fins econômicos que se enquadra como agente de pequeno porte, o prazo pode ser em dobro (6 dias úteis, Res. 2/2022), mas use 3 como meta.

- **ANPD**: portal https://www.gov.br/anpd, com os 12 itens do Art. 6º, § 2º.
- **Pessoas afetadas**: aviso no app (mensagem para todos) e e-mail, em linguagem simples, com: o que aconteceu, quais dados, riscos, o que foi feito, o que a pessoa deve fazer (ex.: trocar a senha), data em que soubemos e contato.

## Depois

- Corrigir a causa, revisar este plano e registrar tudo no `log.md`.
