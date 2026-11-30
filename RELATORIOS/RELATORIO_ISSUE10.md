# Relatório - Issue #10: Filtro de usuários

## O que mudou

**Frontend** (`frontend/src/app/users/page.tsx`):

1. **Zod schema (linha 46)**: Substituído `'CLIENT'` por `'ESTABLISHMENT'` no enum do role para não quebrar TypeScript.

2. **Filtro de perfil (linhas 195-199)**: Alterada a opção "Cliente" (`CLIENT`) para "Estabelecimento" (`ESTABLISHMENT`).

3. **Badge de perfil na tabela (linhas 257-264)**: Adicionado tratamento explícito para role `ESTABLISHMENT` com badge azul (`badge-blue`), antes caía no `badge-gray` genérico.

4. **Formulário de criação (linha 361)**: Valor padrão do role alterado de `'CLIENT'` para `'COLLECTOR'`.

5. **Select do formulário (linhas 410-414)**: Removida a opção "Cliente" (`CLIENT`). Mantidas apenas "Coletor" e "Administrador". Não adicionado "Estabelecimento" conforme solicitado.

## Conclusão da Tarefa 1

Sim, "Cliente" era confusão com estabelecimento. `CLIENT` é um papel residual que o cadastro público não permite criar; `ESTABLISHMENT` é o papel real, e o rótulo "Estabelecimento" já existia em `USER_ROLE_LABELS` em `frontend/src/types/index.ts`.

## Como validar

1. Acessar `/users` → filtro de perfil mostra: "Todos os perfis", "Administrador", "Coletor", "Estabelecimento" (sem "Cliente").
2. Selecionar "Estabelecimento" no filtro → lista apenas usuários com role `ESTABLISHMENT`.
3. Clicar em "Novo Usuário" → select de perfil mostra apenas "Coletor" e "Administrador" (sem "Cliente" e sem "Estabelecimento").
4. Usuários existentes com role `ESTABLISHMENT` aparecem com badge azul na tabela.

## Precisa de decisão humana

Não.