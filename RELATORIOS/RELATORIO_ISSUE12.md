# Relatório - Issue #12: Cards na página de agendamentos

## O que mudou

**Frontend** (`frontend/src/app/schedules/page.tsx`):

1. **Imports**: Adicionado `dashboardApi` e `DashboardStatsDTO`.

2. **Componente StatsCard** (linhas 101-125): Copiado do `dashboard/page.tsx` para renderizar os cards de estatísticas.

3. **Query de estatísticas** (linhas 168-174): Adicionado `useQuery` para buscar `dashboardApi.getStats()`, habilitado apenas para ADMIN.

4. **3 Cards para ADMIN** (linhas 368-392): Adicionados no topo da página, antes dos filtros:
   - **Agendamentos Totais** (`stats.totalSchedules`) - ícone Calendar, azul
   - **Agendamentos do Dia** (`stats.todaySchedules`) - ícone Clock, verde
   - **Agendamentos Pendentes** (`stats.pendingSchedules`) - ícone AlertCircle, amarelo

## Como validar

1. Login como ADMIN → acessar `/schedules` → ver 3 cards no topo com valores iguais aos do dashboard.
2. Verificar que os valores **não mudam** ao filtrar ou paginar a tabela.
3. Login como COLLECTOR/ESTABLISHMENT → cards **não aparecem**.
4. Valores batem com `/dashboard` (usam o mesmo endpoint `dashboardApi.getStats()`).

## Precisa de decisão humana

O diff de código é de ~62 linhas (ligeiramente acima do limite sugerido de ~40). Isso ocorre porque o componente `StatsCard` (25 linhas) precisou ser copiado do dashboard e os 3 cards adicionam ~27 linhas. Não há como reduzir sem extrair para arquivo compartilhado (o que exigiria mais mudanças).