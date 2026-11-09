# LGPD Audit Status

**Projeto**: Huddle (app de chat, voz e tela para um grupo de amigos)
**Cenário**: B (legado: sistema em produção, retrofit)
**Início**: 2026-11-08 · **Última atualização**: 2026-11-08
**Encarregado**: dispensado (Res. 2/2022, Art. 11); canal do titular em `encarregado.md`

Referência usada: https://github.com/goul4rt/lgpd-skills (pipeline B).

Observação: o Huddle é mantido por uma pessoa natural, sem fins econômicos, para um grupo de amigos. A LGPD não se aplica a tratamento "por pessoa natural para fins exclusivamente particulares e não econômicos" (Art. 4º, I). Esta adequação foi feita como boa prática e para o caso de o app ser aberto a mais pessoas. Não é parecer jurídico: para abrir ao público, consulte um advogado de proteção de dados.

## Pipeline
- [x] L0 Setup `.lgpd/`
- [x] L1 Gap analysis → `gaps.md`
- [x] L2 Mapeamento de dados → `ROPA.md`
- [x] L3 Bases legais → `ROPA.md` (por atividade)
- [x] L4 Operadores → `vendors.md`, `transfers.md`
- [x] L5 Retenção → política seção 3; backups 14 dias; logs 30 dias; sessões 30 dias
- [x] L6 Anonimização → `privacy_log` guarda hash irreversível
- [x] L7 Direitos do titular → *Privacidade e dados* (baixar dados, excluir conta); demais pelo canal
- [x] L8 Incidentes → `incidents/runbook.md`, `incidents/log.md`
- [x] L9 Política de privacidade → `policies/privacy-policy-v1.1.md` + termos v1.1 (ponta a ponta; ⏸ revisão jurídica pendente). A v1.0 fica guardada como histórico.
- [x] L10 Menores → `eca-digital.md` (app só para adultos)
- [ ] L11 RIPD: não exigido (sem dado sensível, sem larga escala, sem decisão automatizada)
- [x] L12 Encarregado → `encarregado.md`
- [x] L13 Plano de remediação → `gaps.md`

## Artefatos
- `ROPA.md` v1.1 · `policies/privacy-policy-v1.1.md` · `policies/terms-of-use-v1.1.md` (v1.0 = histórico)
- `incidents/runbook.md` · `incidents/log.md` · `vendors.md` · `transfers.md`
- `encarregado.md` · `eca-digital.md` · `gaps.md`

## Próximo passo
Fechar as pendências do responsável em `gaps.md` (1 a 6).
