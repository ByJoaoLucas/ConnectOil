# TAREFA: Issues #8, #9, #10, #11, #12 e #13 do ConnectOil (ESCOPO MÍNIMO)

Você é o Claude Code no terminal da IDE, na pasta do projeto ConnectOil (Windows/PowerShell), em uma branch NOVA criada a partir da `main`. As 6 issues abaixo são pequenas. O erro da tentativa anterior foi fazer coisa demais. **Aqui vale a regra: fazer SÓ o que está escrito, e nada além.**

## REGRAS (valem para tudo)

1. **Git somente leitura:** só `git status`, `git diff`, `git log`, `git branch --show-current`. Proibido commit, push, checkout, switch, stash, reset, restore, clean, merge, rebase.
2. **Escopo fechado:** altere APENAS os arquivos listados em cada seção. Se achar que outro arquivo precisa mudar, NÃO mude: anote no relatório em "Precisa de decisão humana" e siga em frente.
3. **Proibido (em qualquer seção):**
    - criar migrations, mexer em `User.java`, `AuthService`, `UserService`, DTOs de usuário, validação de CNPJ/CPF;
    - mudar regra de negócio existente (quem pode aceitar, quem pode agendar, validações, mensagens de erro existentes);
    - criar endpoints, métodos de repository ou métodos de service novos (exceto se a seção disser que pode);
    - mudar fuso horário, logs, segurança, JWT, `SecurityConfig`;
    - refatorar, renomear, reformatar ou reordenar imports de arquivos;
    - criar componentes novos fora do que a seção permite;
    - "melhorar" qualquer coisa que não seja pedida (inclusive o formulário "Novo Registro de Coleta").
4. **Testes:** rode os testes existentes. Ajuste SOMENTE os que quebrarem por causa da mudança. Acrescente no máximo 1 ou 2 testes pequenos por issue, direto ao ponto. NÃO crie suítes grandes nem reescreva arquivos de teste inteiros. Nunca apague teste existente.
5. **Orçamento de diff:** ao fim de cada seção rode `git diff --stat` e mostre. Se o diff **de código (sem testes) da seção** passar de ~40 linhas, PARE e revise: você provavelmente saiu do escopo.
6. **Relatório curto por seção** em `RELATORIOS/` (máximo 25 linhas): o que mudou (arquivo e uma frase), como validar, e "Precisa de decisão humana". Nada de relatório longo.
7. **Java:** o terminal deve estar com Java 21. Rode `java -version` no início; se não for 21, PARE.
8. Não toque em `.claude/` nem neste arquivo.

## SEÇÃO 0 (leitura, 2 minutos)

`git branch --show-current` (confirmar que NÃO é `main`), `git status` e `java -version`. Não rode a suíte inteira agora. Siga.

---

## SEÇÃO 1: Issue #10, filtro de usuários

**O que a issue diz:** o filtro de perfil mostra Administrador, Coletor e Cliente, mas não mostra Estabelecimento. Tarefa 1: verificar se "Cliente" é na verdade confusão com estabelecimento. Tarefa 2: implementar o filtro "Estabelecimento".

**Diagnóstico (confirme no código, só leia):** `CLIENT` é um papel residual que o cadastro público não permite criar; `ESTABLISHMENT` é o papel real, e o rótulo "Estabelecimento" já existe em `USER_ROLE_LABELS` em `frontend/src/types/index.ts`.

**Faça (somente frontend, `frontend/src/app/users/page.tsx`):**
- No filtro de perfil, trocar a opção "Cliente" (`CLIENT`) por "Estabelecimento" (`ESTABLISHMENT`).
- No `<select>` do formulário de criação, remover a opção "Cliente". NÃO adicionar Estabelecimento ao formulário, NÃO mexer no schema Zod além de tirar `'CLIENT'` do enum se isso for necessário para não quebrar o TypeScript.

**NÃO faça:** nenhuma mudança no backend, nenhuma migration, nenhuma validação nova, nenhum campo de CNPJ/CPF novo.

**Aceite:** o filtro lista Administrador, Coletor e Estabelecimento; selecionar Estabelecimento lista só usuários desse perfil; nenhuma tela mostra "Cliente".

**Relatório:** `RELATORIOS/RELATORIO_ISSUE10.md` (inclua a conclusão da tarefa 1: confusão de nome ou não).

---

## SEÇÃO 2: Issue #8, admin não cria agendamento

**Faça:**
- `CollectionScheduleController.java`: no `@PreAuthorize` do `POST /api/schedules`, remover `ADMIN` (fica `hasAnyRole('COLLECTOR','ESTABLISHMENT')`). Mudança de 1 linha.
- `frontend/src/app/schedules/page.tsx`: ocultar o botão "Novo Agendamento" quando o usuário for `ADMIN`.

**NÃO faça:** não mexer em `CollectionScheduleService`, nas regras de coletor/ponto, nem no conteúdo do formulário.

**Testes:** ajustar o teste de autorização existente que esperava ADMIN criando (passa a esperar 403) e o teste de página, se quebrar; acrescentar 1 teste de 403 para ADMIN e 1 de botão oculto para ADMIN.

**Aceite:** ADMIN recebe 403 em `POST /api/schedules`; ADMIN não vê o botão; ESTABLISHMENT e COLLECTOR continuam criando; ADMIN continua listando, editando e atribuindo.

**Relatório:** `RELATORIOS/RELATORIO_ISSUE8.md`

---

## SEÇÃO 3: Issue #9, admin não cria registro de coleta

**Faça:**
- `CollectionRecordController.java`: no `@PreAuthorize` do `POST /api/records`, deixar só `hasRole('COLLECTOR')`. Mudança de 1 linha.
- `frontend/src/app/records/page.tsx`: ocultar o botão "Novo Registro" (e, por consequência, o modal) quando o usuário for `ADMIN`.

**NÃO faça:** não mexer em `CollectionRecordService`, em `CollectionRecordDTO`, no `collectorId`, nem nos campos do formulário "Novo Registro de Coleta" (o formulário atual já existia e não faz parte desta issue).

**Testes:** ajustar o que quebrar; acrescentar 1 teste de 403 para ADMIN e 1 de botão oculto para ADMIN.

**Aceite:** ADMIN recebe 403 em `POST /api/records`; ADMIN não vê o botão; ADMIN continua verificando, listando e vendo certificado; COLLECTOR continua criando.

**Relatório:** `RELATORIOS/RELATORIO_ISSUE9.md`

---

## SEÇÃO 4: Issue #12, cards na página de agendamentos

**O que a issue diz:** um card mostrando agendamentos totais, do dia e pendentes.

**Faça (somente frontend, `frontend/src/app/schedules/page.tsx`):**
- Para `ADMIN`, mostrar no topo 3 cards: Agendamentos Totais, Agendamentos do Dia, Agendamentos Pendentes.
- Os valores já existem no endpoint do dashboard (`totalSchedules`, `todaySchedules`, `pendingSchedules` em `DashboardStatsDTO`). Buscá-los com o cliente de API que a página do dashboard já usa. Reaproveite o componente de card que já existe no dashboard (se estiver dentro de `dashboard/page.tsx`, copie o mínimo necessário ou extraia para um arquivo pequeno sem mudar o dashboard).

**NÃO faça:** nenhuma mudança no backend, nenhum endpoint novo, nenhuma mudança de fuso no `DashboardService`.

**Aceite:** 3 cards visíveis para ADMIN; valores iguais aos do dashboard; não mudam ao filtrar ou paginar a tabela.

**Relatório:** `RELATORIOS/RELATORIO_ISSUE12.md`

---

## SEÇÃO 5: Issue #13, cards na página de registros

**O que a issue diz:** um card com o total de coletas e as coletas do mês, com filtro para analisar os meses de forma independente.

**Faça (somente frontend, `frontend/src/app/records/page.tsx`):**
- Para `ADMIN`, mostrar no topo 2 cards: **Total de coletas** e **Coletas no mês**, este com seletor de mês e ano (padrão: mês atual).
- A página já carrega a lista completa (`recordsApi.getAllList()`). Calcule: total = quantidade da lista; mês = registros cuja data de coleta cai no mês e ano escolhidos. Sem chamada nova de API.
- Trocar o mês atualiza só o card do mês. Mês sem registros mostra 0.

**NÃO faça:** nenhum endpoint novo, nenhum método novo em repository, service ou `api.ts`.

**Aceite:** os 2 cards aparecem para ADMIN; trocar o mês só muda o card mensal; mês vazio mostra 0.

**Relatório:** `RELATORIOS/RELATORIO_ISSUE13.md`

---

## SEÇÃO 6: Issue #11, dashboard do admin

**Executar por último.**

**Faça (somente `frontend/src/app/dashboard/page.tsx`, bloco do ADMIN):**
- Deixar 4 cards: **Pontos** (total, com ativos e cheios como texto secundário), **Coletores** (total, com ativos), **Estabelecimentos** (total, com ativos), **Volume** (total coletado, com o volume do mês).
- Remover: Agendamentos Hoje, Agendamentos Pendentes, Total de Coletas, Coletas Este Mês, Atrasados, Próximos Agendamentos, Últimas Coletas.
- Os cards "Pendentes Aprovação" e "Pendentes Verificação": **manter exatamente como estão** (sem links, sem filtros, sem novos componentes). Apenas explique no relatório a função de cada um, lendo o código: de onde vem cada número no backend e o que o admin faz com ele.

**NÃO faça:** nenhuma mudança nos dashboards de COLLECTOR e ESTABLISHMENT (o diff deles tem que ser vazio), nenhuma mudança no backend, nenhum campo removido de `DashboardStatsDTO`.

**Aceite:** dashboard admin com os 4 cards simplificados e os 2 cards de fila como já eram; nada mais aparece; COLLECTOR e ESTABLISHMENT idênticos.

**Relatório:** `RELATORIOS/RELATORIO_ISSUE11.md` (com a explicação das duas filas).

---

## FINAL

1. `mvn test` (em `backend/`), `npm test -- --watchAll=false`, `npm run lint` e `npm run build` (em `frontend/`).
2. `git diff --stat` completo.
3. Resumo curto: arquivos alterados por issue, resultado dos testes, e tudo que ficou em "Precisa de decisão humana". Não faça commit nem push.