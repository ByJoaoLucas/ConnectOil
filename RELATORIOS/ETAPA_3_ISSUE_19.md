# ETAPA 3 — Issue #19

## O que mudou
- `frontend/src/app/collection-points/page.tsx`: ocultou “Novo Ponto” para `ADMIN` e bloqueou a abertura do modal de criação nesse perfil.
- `frontend/src/app/collection-points/page.test.tsx`: adicionou validação de que o botão e o modal não aparecem para `ADMIN`.

## Como validar
- Executar `npm test -- --runInBand src/app/collection-points/page.test.tsx` em `frontend/`.
- Entrar em `/collection-points` como `ADMIN` e confirmar que “Novo Ponto” não está visível nem pode abrir o modal.

## Precisa de decisão humana
Nenhuma.
