@'
# TAREFA: Issues #14, #19 e #20 do ConnectOil (branch `fix/issues-14-19-20-filtros-e-admin`)

Você é o Claude Code no terminal da IDE, na pasta do projeto ConnectOil (Windows/PowerShell), trabalhando na branch `fix/issues-14-19-20-filtros-e-admin` criada a partir da `main`. As 3 issues abaixo são pequenas e focadas no frontend. Aqui vale a regra: **fazer SÓ o que está escrito, e nada além**.

## REGRAS (valem para tudo)
1. **Git somente leitura:** só `git status`, `git diff`, `git diff --stat`, `git log`, `git branch --show-current`. **Proibido** `commit`, `push`, `checkout`, `switch`, `stash`, `reset`, `restore`, `clean`, `merge`, `rebase`.
2. **Escopo fechado:** altere APENAS os arquivos estritamente necessários para cada etapa (somente frontend). Se achar que outro arquivo (ou backend) precisa mudar, NÃO mude: anote no relatório em `"Precisa de decisão humana"` e siga em frente.
    - **Proibido (em qualquer seção):**
        - mexer em arquivos do `backend/`, migrations, `AuthContext`/regras de autenticação ou endpoints;
        - mudar regra de negócio existente além do que a issue pede;
        - refatorar, renomear, reformatar ou reordenar imports de arquivos;
        - criar componentes novos fora do necessário;
        - "melhorar" qualquer coisa que não seja pedida.
3. **Execução por etapa:** Execute **APENAS** a seção/etapa solicitada no prompt do usuário e pare para validação humana.
4. **Testes:** rode os testes existentes do frontend. Ajuste SOMENTE os que quebrarem por causa da mudança. Acrescente no máximo 1 ou 2 testes pequenos por issue, direto ao ponto. NÃO crie suítes grandes nem reescreva arquivos de teste inteiros. Nunca apague teste existente.
5. **Orçamento de diff:** ao fim de cada seção rode `git diff --stat` e mostre. Se o diff de código (sem testes) da seção passar de ~40 linhas, PARE e revise: você provavelmente saiu do escopo.
6. **Relatório curto por seção em `RELATORIOS/` (máximo 25 linhas):** crie um arquivo curto por etapa (ex.: `RELATORIOS/ETAPA_1_ISSUE_20.md`) contendo apenas: o que mudou (arquivo e uma frase), como validar, e `"Precisa de decisão humana"`. Nada de relatório longo.
7. **Não toque em `.claude/` nem neste arquivo.**

---

## SEÇÃO 0 (leitura, 2 minutos)
Rode apenas:
- `git branch --show-current` (confirmar que está em `fix/issues-14-19-20-filtros-e-admin` e NÃO em `main`)
- `git status`
- `node -v`
  Não rode a suíte inteira agora. Aguarde ou siga apenas se a etapa tiver sido solicitada.

---

## ETAPA 1 — Issue #20: Filtro de data único em Registros de Coleta (`/records`)
- **Problema:** Na página de Registros de Coleta (`/records`), existem dois campos de calendário (`dd/mm/aaaa`) duplicados na barra de filtros (visível para Coletor e Admin).
- **O que fazer:**
    1. Localizar a página/componente de registros de coleta (`frontend/src/app/.../records` ou equivalente).
    2. Remover a duplicação de calendários, deixando **apenas um único campo de data (`dd/mm/aaaa`)**.
    3. Garantir que a filtragem exiba os registros **da data selecionada para trás** (`<=` data escolhida).
    4. Rodar testes/build do frontend, `git diff --stat` e gerar `RELATORIOS/ETAPA_1_ISSUE_20.md` (máx. 25 linhas).

---

## ETAPA 2 — Issue #14: Remover duplicidade do status "Atribuída" em Agendamentos (`/schedules`)
- **Problema:** No dropdown de filtro por status da página de Agendamentos (`/schedules`), a opção **"Atribuída"** aparece duplicada (2x) para Coletor, Admin e Estabelecimento.
- **O que fazer:**
    1. Localizar a página/componente de agendamentos (`frontend/src/app/.../schedules` ou equivalente).
    2. Remover a opção duplicada de **"Atribuída"** no filtro de status, mantendo **apenas uma ocorrência** e preservando o funcionamento do filtro.
    3. Rodar testes/build do frontend, `git diff --stat` e gerar `RELATORIOS/ETAPA_2_ISSUE_14.md` (máx. 25 linhas).

---

## ETAPA 3 — Issue #19: Ocultar criação de "Novo Ponto" para Administrador (`/collection-points`)
- **Problema:** Na página de Pontos de Coleta (`/collection-points`), o botão **"+ Novo Ponto"** (e abertura do modal de criação) está visível para o Administrador (`ADMIN`), mas o ADM não precisa criar pontos de coleta.
- **O que fazer:**
    1. Localizar a página/componente de pontos de coleta (`frontend/src/app/.../collection-points` ou equivalente).
    2. Ocultar o botão **"+ Novo Ponto"** (e impedir abertura do modal de criação) quando o perfil logado for Administrador (`ADMIN`), mantendo intacto para os demais perfis e mantendo as demais ações da tela.
    3. Rodar testes/build do frontend, `git diff --stat` e gerar `RELATORIOS/ETAPA_3_ISSUE_19.md` (máx. 25 linhas).
       '@ | Set-Content -Path "TAREFAS_ISSUES_14_19_20.md" -Encoding UTF8