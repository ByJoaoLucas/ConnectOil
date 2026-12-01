# ETAPA 1 — Issue #20

## O que mudou
- `frontend/src/app/records/page.tsx`: substituiu os dois calendários por um único filtro de data e aplicou a regra `<=` na data escolhida.
- `frontend/src/app/records/page.test.tsx`: adicionou validação do filtro pela data selecionada.

## Como validar
- Executar `npm test -- --runInBand src/app/records/page.test.tsx` em `frontend/`.
- Executar `npm run build` em `frontend/`.
- Em `/records`, selecionar uma data e confirmar que permanecem somente registros até essa data.

## Precisa de decisão humana
Nenhuma.
