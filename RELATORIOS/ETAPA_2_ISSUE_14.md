# ETAPA 2 — Issue #14

## O que mudou
- `frontend/src/app/schedules/page.tsx`: manteve uma única opção “Atribuída” no filtro e fez essa opção considerar os status `CONFIRMED` e `ASSIGNED`.
- `frontend/src/app/schedules/page.test.tsx`: adicionou validação de que existe somente uma opção “Atribuída”.

## Como validar
- Executar `npm test -- --runInBand src/app/schedules/page.test.tsx` em `frontend/`.
- Em `/schedules`, abrir o filtro de status e confirmar uma única opção “Atribuída”.

## Precisa de decisão humana
Nenhuma.
