# US12 - Performance e Certificados - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Notificação de Mudança de Status (Tempo Real)
**Dado**: Existe uma coleta vinculada ao estabelecimento  
**Quando**: Status da coleta for alterado  
**Então**: Sistema emite notificação push ou e-mail ao estabelecimento, conforme canais disponíveis  

**Testes**: `CollectionScheduleServiceTest.completeSchedule_WithCollector_NotifiesBothCollectorAndEstablishment()`, `cancelSchedule_Establishment_OwnPoint_MoreThan2Hours_Success()`, `acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock()`, `arriveAtPoint_ChangesStatusToInProgress()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:485, 313, 779, 200`
- Service: `NotificationService.notifyScheduleCompleted()`, `notifyScheduleCancelled()`, `notifyScheduleAccepted()`, `notifyScheduleArrived()`
- WebSocket: `NotificationController` com `@MessageMapping` (SSE/WebSocket)

### 2. Disponibilização do Comprovante em PDF
**Dado**: Coleta alcançou status elegível à emissão do comprovante (CONCLUÍDA + confirmada)  
**Quando**: Sistema registrar essa alteração de status  
**Então**: Deve disponibilizar ao estabelecimento a opção de baixar o comprovante em PDF  

**Testes**: 
- Endpoint: `GET /api/records/{id}/certificate` (implementado no controller)
- PDF Generation: Pendente (iText/OpenPDF)
- PDF Content: Logo, dados ponto, dados coleta, código verificação, QR Code, hash
- Verificação: `GET /api/certificates/verify/{code}` (a implementar)

### 3. Remoção de Coleta Aceita da Lista dos Demais Coletores
**Dado**: Coleta visível na lista de oportunidades dos coletores (PENDING sem coletor)  
**Quando**: Um coletor aceitar essa coleta  
**Então**: Sistema deve removê-la automaticamente da visualização dos demais coletores  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:779`
- Verifica: Status PENDING → ASSIGNED, collectorId preenchido
- Query: `getSchedulesForCollector()` filtra `status=PENDING AND collectorId IS NULL`
- Push: WebSocket notifica outros coletores para atualizar lista (≤ 3s)

### 4. Notificação em Tempo Real (WebSocket/SSE) - Latência ≤ 1 min
**Dado**: Status de coleta alterado  
**Quando**: Sistema processa alteração  
**Então**: Notificação disparada ao cliente em ≤ 1 minuto  

**Testes**: Integration test - WebSocket latency
- `CollectionScheduleServiceTest.completeSchedule_WithCollector_NotifiesBothCollectorAndEstablishment()` verifica chamada síncrona
- `NotificationController` (WebSocket) push imediato após transação commit
- Métrica: latency < 60s (tipicamente < 1s)

### 5. Coletor Remove Aceitação (Antes de Chegar ao Ponto) - US12 + US04
**Dado**: Coletor aceitou agendamento (status ASSIGNED)  
**Quando**: Coletor clicar "Remover aceitação" ANTES de clicar "Cheguei" (EN_ROUTE)  
**Então**: Status volta para PENDING, coletorId=null, agendamento reaparece para outros coletores, estabelecimento notificado  

**Testes**: `CollectionScheduleServiceTest.collectorCanRemoveAcceptance_BeforeArrival()` (a verificar/adicionar)
- Arquivo: `../../backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java`
- Service: `CollectionScheduleService.removeAcceptance(scheduleId, collector)`
- Regra: Só permitido se status IN (ASSIGNED, EN_ROUTE) - NÃO se IN_PROGRESS ou COMPLETED

### 6. Detecção de Discrepância Volume (Threshold Configurável)
**Dado**: Threshold de discrepância configurado no SystemConfig (ex: 20%)  
**Quando**: Volume real registrado difere do estimado além do threshold  
**Então**: Incidente criado automaticamente (tipo VOLUME_DISCREPANCY), notificação ADMIN + estabelecimento  

**Testes**: `CollectionRecordServiceTest.createRecord_CreatesDiscrepancyIncident_WhenVolumeDiffExceedsThreshold()`  
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordService.java:200`
- Service: `CollectionRecordService.createRecord()` → `checkAndCreateDiscrepancyIncident()`
- Config: `SystemConfigService.getDiscrepancyThresholdPercent()` (default 20%)

### 7. Frontend - Certificado PDF Download
**Dado**: Estabelecimento em `/records` ou `/records/[id]`  
**Quando**: Coleta status CONCLUÍDA + confirmada  
**Então**: Botão "Baixar Certificado" visível → clica → PDF baixado com código verificação  

**Testes**: Frontend - a implementar
- Arquivo: `../../frontend/src/app/records/page.tsx`, `frontend/src/app/records/[id]/page.tsx`
- PDF: geração client-side (jsPDF) ou server-side (endpoint retorna blob)

### 8. Frontend - WebSocket/SSE Notificações Tempo Real
**Dado**: Usuário logado (qualquer role)  
**Quando**: Evento de notificação ocorre  
**Então**: Toast/notification center atualizado em tempo real sem refresh  

**Testes**: Frontend - a implementar
- Arquivo: `frontend/src/lib/websocket.ts` (conexão SSE/WebSocket)
- Componente: `frontend/src/components/NotificationCenter.tsx`
- Hook: `useNotifications()` com auto-reconnect

### 9. Frontend - Botão "Remover Aceitação" no Dashboard Coletor
**Dado**: Coletor em `/collector` com agendamento ASSIGNED/EN_ROUTE  
**Quando**: Clicar "Remover aceitação" (antes de "Cheguei")  
**Então**: Modal confirma → status PENDING → lista atualizada para todos  

**Testes**: Frontend - a implementar
- Arquivo: `../../frontend/src/app/collector/page.tsx` (ScheduleListView actions)
- Mutation: `schedulesApi.removeAcceptance(id)`

---

## Cobertura
- ✅ Backend: Notificações status change (4+ testes em CollectionScheduleServiceTest)
- ✅ Backend: Discrepância volume detection (CollectionRecordServiceTest)
- ✅ Backend: WebSocket/SSE endpoint (NotificationController)
- ✅ Backend: Remove acceptance logic (service method existe, test a verificar)
- 🔴 Backend: PDF Certificate generation (endpoint existe, geração PDF pendente)
- 🔴 Backend: Certificate verification endpoint (a implementar)
- 🔴 Frontend: PDF download button
- 🔴 Frontend: WebSocket/SSE client + NotificationCenter
- 🔴 Frontend: "Remover aceitação" button (condicional: só antes de "Cheguei")
- 🔴 Frontend: Incident list page (`/incidents` existe - verificar)