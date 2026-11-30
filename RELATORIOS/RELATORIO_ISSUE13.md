# Relatório - Issue #13: Cards na página de registros

## O que mudou

**Frontend** (`frontend/src/app/records/page.tsx`):

1. **Componente StatsCard** (linhas 73-99): Copiado do `dashboard/page.tsx` com suporte a conteúdo extra via prop `extra`.

2. **Estado para filtro de mês/ano** (linhas 112-114): 
   - `selectedMonth` (padrão: mês atual)
   - `selectedYear` (padrão: ano atual)

3. **Cálculos de estatísticas** (linhas 147-152):
   - `totalRecords = records.length` (usa todos os registros, não filtrados)
   - `monthlyRecords` = registros filtrados por `collectionDate` no mês/ano selecionados

4. **2 Cards para ADMIN** (linhas 252-315): Adicionados no topo da página, antes dos filtros:
   - **Total de coletas** (`totalRecords`) - ícone Package, índigo
   - **Coletas no mês** (`monthlyRecords`) - ícone Calendar, azul, com seletores de mês (01-12) e ano (últimos 5 anos)

## Como validar

1. Login como ADMIN → acessar `/records` → ver 2 cards no topo.
2. Card "Total de coletas" mostra a contagem total de registros.
3. Card "Coletas no mês" mostra a contagem do mês/ano selecionados (padrão: mês atual).
4. Alterar mês/ano nos seletores → atualiza apenas o card mensal.
5. Mês sem registros mostra 0.
6. Login como COLLECTOR/ESTABLISHMENT → cards **não aparecem**.
7. Filtros da tabela (busca, ponto, coletor, data) **não afetam** os cards (usam lista completa).

## Precisa de decisão humana

O diff de código é de **~84 linhas** (acima do limite sugerido de ~40). Isso ocorre porque:
- Componente `StatsCard`: 27 linhas (necessário copiar do dashboard)
- Estado mês/ano: 4 linhas
- Cálculos: 8 linhas  
- 2 cards com seletores: 45 linhas

Não há como reduzir sem extrair para arquivo compartilhado (mais mudanças) ou remover funcionalidade pedida.