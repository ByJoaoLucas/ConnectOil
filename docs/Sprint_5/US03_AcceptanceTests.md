# US03 - Acompanhamento de Status - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Visualização de Status em Tempo Real
**Dado**: Coletor/Estabelecimento autenticado com agendamento ativo  
**Quando**: Acessar detalhes do agendamento  
**Então**: Sistema exibe status atual (PENDING, ASSIGNED, EN_ROUTE, IN_PROGRESS, COMPLETED, CANCELLED)  

**Testes**: Cobertos indiretamente nos testes de transição de status
- `CollectionScheduleServiceTest.acceptSchedule_CollectorAssignsToSelf()` - ASSIGNED
- `CollectionScheduleServiceTest.arriveAtPoint_ChangesStatusToInProgress()` - EN_ROUTE → IN_PROGRESS
- `CollectionScheduleServiceTest.completeSchedule_CompletesWhenRecordConfirmed()` - COMPLETED
- `CollectionScheduleServiceTest.cancelSchedule_EstablishmentCancels()` - CANCELLED

### 2. Transições de Status Válidas
**Dado**: Agendamento em qualquer status  
**Quando**: Ação disparar transição  
**Então**: Sistema segue fluxo: PENDING → ASSIGNED → EN_ROUTE → IN_PROGRESS → COMPLETED/CANCELLED  

**Testes**: Todos os testes de transição validam o fluxo correto

### 3. Impede Transições Inválidas
**Dado**: Agendamento em status específico  
**Quando**: Tentar transição não permitida  
**Então**: Sistema lança INVALID_STATUS_TRANSITION  

**Testes**: 
- `CollectionScheduleServiceTest.arriveAtPoint_RejectsIfNotAssigned()` - PENDING → EN_ROUTE inválido
- `CollectionScheduleServiceTest.cancelSchedule_CollectorCannotCancelPending()` - Coletor não pode cancelar PENDING

---

## Fluxo de Status Implementado

```
PENDING 
  → (collector.accept) → ASSIGNED
  → (establishment.cancel) → CANCELLED

ASSIGNED
  → (collector.arrive) → EN_ROUTE
  → (collector.cancel) → CANCELLED
  → (establishment.cancel) → CANCELLED

EN_ROUTE
  → (collector.arrive) → IN_PROGRESS
  → (collector.cancel) → CANCELLED
  → (establishment.cancel) → CANCELLED

IN_PROGRESS
  → (collector.complete + record confirmed) → COMPLETED
  → (collector.cancel) → CANCELLED
  → (establishment.cancel) → CANCELLED

COMPLETED / CANCELLED → (terminais, sem transições)
```

---

## Cobertura
- ✅ Backend Service Tests: Cobertura completa via testes de transição (14 testes)
- ⬜ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar