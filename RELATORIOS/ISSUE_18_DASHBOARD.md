# Issue #18 — Dashboard Principal do ADM

## Resumo
- Removidos da seção "Visão Geral do Sistema" os cartões "Pendentes Aprovação" e "Pendentes Verificação".
- Mantidos intactos os cartões "Pontos", "Coletores", "Estabelecimentos" e "Volume".
- Atualizado o teste administrativo para confirmar os quatro cartões principais e a ausência dos dois removidos.

## Arquivos modificados
- `frontend/src/app/dashboard/page.tsx`
- `frontend/src/app/dashboard/page.test.tsx`
- `RELATORIOS/ISSUE_18_DASHBOARD.md`

## Saída do git diff --stat
```text
frontend/src/app/dashboard/page.test.tsx |  6 +++---
frontend/src/app/dashboard/page.tsx      | 18 ------------------
2 files changed, 3 insertions(+), 21 deletions(-)
```

## Validação
- Testes frontend: aprovados — 14 suítes e 98 testes.
- Build de produção: aprovado.
