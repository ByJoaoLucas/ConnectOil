# US11 - Alerta "Quase Cheio" (Almost Full Alert) - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Alerta Disparado ao Concluir Coleta com Volume ≥ 80%
**Dado**: Ponto com capacidade 1000L, volume atual 800L (80%), alerta não ativo  
**Quando**: Coletor conclui agendamento (registra pesagem + confirma)  
**Então**: Alerta "Quase Cheio" disparado - point.alertAlmostFull=true, alertTriggeredAt=now, notificações para coletor e estabelecimento  

**Testes**: `CollectionScheduleServiceTest.checkAndTriggerAlmostFullAlert_TriggersAt80Percent_NotifiesCollectorAndEstablishment()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:1143`
- Service: `CollectionScheduleService.checkAndTriggerAlmostFullAlert()` (linha 829)
- Notificação: `NotificationService.notifyAlmostFull()` (tipo COLLECTION_ALMOST_FULL)

### 2. Não Dispara Alerta Abaixo de 80%
**Dado**: Ponto com capacidade 1000L, volume 700L (70%), alerta não ativo  
**Quando**: Coletor conclui agendamento  
**Então**: Não dispara alerta - point.alertAlmostFull mantém false, nenhuma notificação COLLECTION_ALMOST_FULL  

**Testes**: `CollectionScheduleServiceTest.checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenBelow80Percent()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:1175`

### 3. Não Re-dispara Se Alerta Já Ativo (Evita Spam)
**Dado**: Ponto com alerta já ativo (alertAlmostFull=true, volume 850L = 85%)  
**Quando**: Nova coleta concluída com volume ≥ 80%  
**Então**: Não notifica novamente - alertAlmostFull mantém true, alertTriggeredAt não altera, zero notificações novas  

**Testes**: `CollectionScheduleServiceTest.checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenAlertAlreadyActive()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:1204`

### 4. Reseta Alerta Quando Volume Cai Abaixo de 70%
**Dado**: Ponto com alerta ativo (850L = 85%, alertAlmostFull=true)  
**Quando**: Nova coleta concluída com volume 600L (60% < 70%)  
**Então**: Alerta resetado - alertAlmostFull=false, alertTriggeredAt=null, log "Alerta de quase cheio resetado"  

**Testes**: `CollectionScheduleServiceTest.checkAndTriggerAlmostFullAlert_ResetsAlert_WhenVolumeDropsBelow70Percent()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:1234`

### 5. Modelo CollectionPoint - Campos de Alerta
**Dado**: Entidade CollectionPoint  
**Quando**: Alerta quase cheio gerenciado  
**Então**: Campos persistidos: alertAlmostFull (Boolean), alertTriggeredAt (LocalDateTime), getFillPercentage(), isFull() (≥90%)  

**Testes**: Model coverage via service tests  
- Arquivo: `../../backend/src/main/java/com/oilcollection/model/CollectionPoint.java` (campos + métodos)
- DTO: `backend/src/main/java/com/oilcollection/dto/CollectionPointDTO.java:78-81, 112-113` (alertAlmostFull, alertTriggeredAt, getFillPercentage())

### 6. Notificação para Coletor e Estabelecimento
**Dado**: Alerta disparado  
**Quando**: checkAndTriggerAlmostFullAlert() executado  
**Então**: Duas notificações criadas - uma para collectorId, outra para establishmentId, tipo COLLECTION_ALMOST_FULL  

**Testes**: `checkAndTriggerAlmostFullAlert_TriggersAt80Percent_NotifiesCollectorAndEstablishment()`  
- Verifica: `verify(notificationService).notifyAlmostFull(collectorId, pointId, pointName)` e `verify(notificationService).notifyAlmostFull(establishmentId, pointId, pointName)`

### 7. Frontend - Dashboard Coletor Prioriza Pontos com Alerta
**Dado**: Coletor logado no dashboard (`/collector`)  
**Quando**: Existem pontos com alertAlmostFull=true  
**Então**: Pontos com alerta aparecem no topo da lista, com badge "⚠️ Quase Cheio" e % preenchimento  

**Testes**: Frontend - a implementar  
- Arquivo: `../../frontend/src/app/collector/page.tsx` (ordenação + badge visual)
- Type: `../../frontend/src/types/index.ts` (CollectionPoint com alertAlmostFull, alertTriggeredAt)

### 8. Frontend - Detalhe Ponto Estabelecimento Mostra Badge
**Dado**: Estabelecimento dono do ponto acessa detalhes (`/establishment/points/[id]`)  
**Quando**: Ponto tem alertAlmostFull=true  
**Então**: Badge "Quase Cheio" visível com % preenchimento, botão "Solicitar Coleta" destacado  

**Testes**: Frontend - a implementar  
- Arquivo: `frontend/src/app/establishment/points/[id]/page.tsx`

---

## Cobertura
- ✅ Backend Service Tests: 4 testes (CollectionScheduleServiceTest - checkAndTriggerAlmostFullAlert*)
- ✅ Backend Model/DTO: CollectionPoint + CollectionPointDTO com campos alerta
- ✅ Backend Service: checkAndTriggerAlmostFullAlert() em CollectionScheduleService.completeSchedule()
- ✅ Backend Notification: NotificationService.notifyAlmostFull()
- 🔴 Frontend: Dashboard coletor priorização + badge
- 🔴 Frontend: Detalhe ponto estabelecimento badge
- 🔴 Frontend: NotificationCenter in-app para COLLECTION_ALMOST_FULL