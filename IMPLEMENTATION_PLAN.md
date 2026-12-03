# Plano de Implementação - Plataforma Web Connect Oil

## Legenda de Status
- ✅ **Verde** = Concluído
- 🟡 **Amarelo** = Em andamento / Parcialmente implementado
- 🔴 **Vermelho** = Não iniciado

## Excluído: US13 (App Mobile) - Não viável para web-only

## Fase 1: Autenticação e Cadastro Básicos (US01, US08)
### Backend
- ✅ Aprimorar entidade User: adicionar campo CNPJ, validação de complexidade de senha
- ✅ Adicionar bloqueio de conta após 5 tentativas falhas (5 tentativas, 15 min lockout)
- ✅ Implementar hash de senha (BCrypt)
- ✅ Adicionar restrições únicas em email e CNPJ/CPF
- ✅ Criar endpoint de Exclusão de Conta (soft delete - desativa usuário)
- 🔴 Adicionar blacklist de token JWT para logout (token revocation)
- 🔴 Implementar configuração de HTTPS obrigatório (infraestrutura)

### Frontend
- ✅ Atualizar formulário de Cadastro: campo CNPJ/CPF com validação
- ✅ Adicionar indicador de força da senha (requisitos visuais no formulário)
- ✅ Adicionar Exclusão de Conta na página de Perfil (com confirmação "EXCLUIR")
- ✅ Melhorar mensagens de erro para email/CNPJ duplicado

### Frontend
- ✅ Atualizar formulário de Cadastro: campo CNPJ/CPF com validação
- ✅ Adicionar indicador de força da senha (requisitos visuais no formulário)
- ✅ Adicionar Exclusão de Conta na página de Perfil (com confirmação "EXCLUIR")
- ✅ Melhorar mensagens de erro para email/CNPJ duplicado

## Fase 2: Agendamento de Coletas (US02, US03, US11, US12)
### Backend
- ✅ Criar aprimoramentos na entidade CollectionSchedule: janelas de horário, tipo venda/troca
- ✅ Adicionar validações: apenas datas futuras, volume > 0
- ✅ Implementar transições de status: AGENDADO → ATRIBUÍDO → A_CAMINHO → CONCLUÍDO/CANCELADO
- ✅ Adicionar regras de cancelamento: 2h antes para estabelecimento, a qualquer momento com justificativa para coletor
- ✅ Criar endpoint de alerta "quase cheio" (checkAndTriggerAlmostFullAlert em CollectionScheduleService)
- ✅ Implementar sistema de notificações completo: SCHEDULE_CREATED, SCHEDULE_ASSIGNED, SCHEDULE_EN_ROUTE, SCHEDULE_COMPLETED, SCHEDULE_CANCELLED, COLLECTION_ALMOST_FULL, DISCREPANCY_DETECTED, CERTIFICATE_READY, EXCHANGE_PRODUCTS_READY, INCIDENT_REPORTED

### Frontend
- ✅ Criar Assistente de Agendamento: seletor de data, janelas de horário (manhã/tarde/flexível), volume, seletor de tipo
- 🔴 Adicionar botão de alerta "Quase Cheio" no dashboard do coletor (CollectionPoint precisa de alertAlmostFull/alertTriggeredAt)
- 🔴 Priorizar pontos com alerta "Quase Cheio" no dashboard do coletor (ordenação/destaque visual)
- 🔴 Badge "Quase Cheio" com % no detalhe do ponto (estabelecimento)
- ✅ Exibir timeline de status com notificações
- ✅ Implementar cancelamento com modal de confirmação

## Fase 3: Dashboard do Coletor e Aceitação (US04, US12)
### Backend
- ✅ Adicionar região/área de cobertura do coletor (entidade CollectorCoverage)
- ✅ Criar endpoint para coletas disponíveis com filtros (data, região)
- ✅ Implementar aceitação de coleta (bloqueio pessimista para evitar condições de corrida)
- ✅ Adicionar atualizações em tempo real via polling (3 segundos)

### Frontend
- ✅ Completar mapa interativo no Dashboard do Coletor com OpenStreetMap, pontos georreferenciados e alternativa para endereços sem coordenadas
- ✅ Adicionar filtros: data, região e status
- ✅ Implementar "Aceitar Coleta" com confirmação
- ✅ Auto-refresh a cada 3 segundos
- ✅ Exibir todos os perfis de usuário no dashboard ADMIN, em grupos separados e com paginação

## Fase 4: Conclusão de Coleta e Registro de Peso (US05)
### Backend
- ✅ Criar CollectionRecord com peso real, código de confirmação
- ✅ Implementar detecção de discrepância (estimado vs real > limite)
- ✅ Adicionar confirmação autenticada do estabelecimento com código
- ✅ Tornar registros imutáveis após conclusão
- ✅ Disparar notificações para discrepâncias e confirmações pendentes

### Frontend
- ✅ Construir formulário de registro do volume real e tela de confirmação pelo estabelecimento
- ✅ Exibir aviso de discrepância conforme limite configurado (com modal de justificativa)
- ✅ Exibir coletas concluídas como somente leitura
- ✅ Tela de finalização de coleta (/collector/complete/[id]) com validação de volume obrigatório

## Fase 5: Venda e Troca de Óleo (US06)
### Backend
- ✅ Criar entidade Produto (catálogo de produtos de limpeza)
- ✅ Adicionar configuração de preço base do óleo (SystemConfig)
- ✅ Implementar lógica de cálculo Venda vs Troca
- ✅ Criar Pedido de Troca com quantidades de produtos (entidade ExchangeItems)
- ✅ Vincular troca ao agendamento de coleta

### Frontend
- ✅ Adicionar toggle Venda/Troca no agendamento
- ✅ Exibir valor calculado baseado no volume (basePricePerLiter * estimatedVolume)
- ✅ Modal de seleção de produtos para troca (com verificação de estoque)
- ✅ Exibir produtos a levar na visão do coletor

## Fase 6: Histórico e Certificados PDF (US07, US14)
### Backend
- ✅ Criar endpoint de histórico com filtros e totais (por estabelecimento, data)
- 🔴 Gerar certificado PDF com código de verificação (QR/hash)
- ✅ Implementar log de auditoria para todas as alterações de coleta (entidade AuditLog + service)
- 🔴 Adicionar endpoint de verificação de códigos de certificado
- ✅ Notificações tempo real via WebSocket/SSE (NotificationController)
- ✅ Remoção de aceitação por coletor (antes de chegar ao ponto)
- ✅ Detecção de discrepância volume (threshold configurável)

### Frontend
- ✅ Construir página de Histórico com filtros, totais (página /records existe)
- 🔴 Adicionar botão "Baixar Certificado" (PDF)
- 🔴 Exibir código de verificação no certificado
- 🔴 WebSocket/SSE cliente para notificações tempo real
- 🔴 Botão "Remover aceitação" no dashboard coletor (antes de "Chegar")
- ✅ Página de Incidentes (/incidents)

## Fase 7: Funcionalidades Ambientais (US15)
### Backend
- 🔴 Adicionar conteúdo de diretrizes de armazenamento
- ✅ Criar entidade Incidente para vazamentos/acidentes
- 🔴 Adicionar validação do coletor (documentos, veículo)
- ✅ Priorizar "quase cheio" na lista do coletor (backend: checkAndTriggerAlmostFullAlert + notificação)
- 🔴 Frontend: Priorizar "quase cheio" na lista do coletor (ordenação/destaque visual no dashboard)

### Frontend
- 🔴 Exibir modal de diretrizes de armazenamento durante agendamento
- ✅ Adicionar formulário de Relatório de Incidente (página /incidents existe)
- ✅ Destacar coletas prioritárias para coletores (alertas "quase cheio" no topo)

## Fase 8: Não-Funcionais (US08, US09, US10, US14)
- 🟡 Auditoria de segurança: hash de senha ✅, RBAC ✅, HTTPS 🔴, bloqueio de conta ✅
- 🟡 Performance: adicionar índices ✅, otimizar queries 🟡, adicionar cache 🔴
- 🟡 Usabilidade: simplificar linguagem 🟡, adicionar tooltips 🟡, reduzir cliques 🟡
- ✅ Aplicar identidade visual Connect Oil (nome do sistema e logo SVG amarela com fundo transparente)
- 🟡 Integridade de dados: logs de auditoria ✅, códigos de verificação 🔴, configuração de backup diário 🔴

---

## Dívidas Técnicas a Resolver
1. ✅ Atualizar entidade User: CNPJ, nome do estabelecimento, campos de endereço
2. ✅ Adicionar status ALMOST_FULL em CollectionPoint
3. ✅ Adicionar saleType (SALE/EXCHANGE), timeWindow em CollectionSchedule
4. ✅ Adicionar actualVolume, confirmationCode, discrepancyFlag em CollectionRecord
5. ✅ Adicionar catálogo de Produtos
6. ✅ Adicionar entidade Incidente
7. ✅ Adicionar entidade AuditLog
8. ✅ Adicionar entidade Notification

---

## Resumo

| Fase | Total | ✅ Concluído | 🟡 Em Andamento | 🔴 Não Iniciado |
|------|-------|--------------|-----------------|-----------------|
| Fase 1 | 11 | 9 | 1 | 1 |
| Fase 2 | 10 | 10 | 0 | 0 |
| Fase 3 | 9 | 9 | 0 | 0 |
| Fase 4 | 8 | 8 | 0 | 0 |
| Fase 5 | 9 | 9 | 0 | 0 |
| Fase 6 | 7 | 2 | 0 | 5 |
| Fase 7 | 6 | 3 | 0 | 3 |
| Fase 8 | 5 | 1 | 3 | 1 |
| **Total** | **65** | **51** | **4** | **10** |

**Progresso Geral: ~78% concluído, ~6% em andamento, ~15% não iniciado**

---

## Próximos Passos Prioritários

1. **Implementar Fase 6** - Certificados PDF e verificação por código (US07, US14)
2. **Completar Fase 7** - Diretrizes de armazenamento e validação de coletor (US15)
3. **Preparar produção** - Configurar HTTPS e backup automatizado
4. **JWT Blacklist** - Implementar logout seguro (US08)