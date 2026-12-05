# US01 - Agendamento de Coleta - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Criação de Agendamento pelo Estabelecimento (sem coletor)
**Dado**: Estabelecimento autenticado com ponto de coleta ativo  
**Quando**: Criar agendamento informando data/hora futura e volume estimado  
**Então**: Sistema cria agendamento com status PENDING, saleType=SALE, notifica estabelecimento  

**Testes**: `CollectionScheduleServiceTest.createSchedule_Establishment_WithoutCollector_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:151-166`

### 2. Impede Estabelecimento Criar em Ponto de Outro Estabelecimento
**Dado**: Estabelecimento autenticado  
**Quando**: Tentar criar agendamento em ponto de outro estabelecimento  
**Então**: Sistema lança POINT_NOT_OWNED  

**Testes**: `CollectionScheduleServiceTest.createSchedule_Establishment_WithOtherEstablishmentPoint_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:168-178`

### 3. Impede Estabelecimento Criar em Ponto Sem Estabelecimento
**Dado**: Ponto de coleta sem estabelecimento vinculado  
**Quando**: Estabelecimento tentar criar agendamento  
**Então**: Sistema lança POINT_NOT_OWNED  

**Testes**: `CollectionScheduleServiceTest.createSchedule_Establishment_WithPointWithoutEstablishment_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:180-210`

### 4. Coleta Aceita Agendamento (Aceite de Disponível)
**Dado**: Agendamento com status PENDING sem coletor  
**Quando**: Coletor aceitar agendamento  
**Então**: Status muda para ASSIGNED, coletor associado, notificações enviadas  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:779-808`

### 5. Impede Aceitação de Agendamento Já Atribuído
**Dado**: Agendamento já atribuído a outro coletor  
**Quando**: Coletor tentar aceitar  
**Então**: Sistema lança INVALID_STATUS_TRANSITION  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_RejectsScheduleClaimedByAnotherCollector()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:796-808`

### 6. Coleta Chega ao Ponto (Início da Coleta)
**Dado**: Agendamento ASSIGNED/EN_ROUTE ao coletor  
**Quando**: Coletor confirmar chegada  
**Então**: Status muda para EN_ROUTE → IN_PROGRESS  

**Testes**: `CollectionScheduleServiceTest.arriveAtPoint_ChangesStatusToInProgress()` (teste existente)
- Arquivo: `../../backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java` (linhas originais ~200-222)

### 7. Coletor Conclui Agendamento (Com Registro de Pesagem)
**Dado**: Agendamento IN_PROGRESS com registro de coleta confirmado  
**Quando**: Coletor concluir agendamento  
**Então**: Status muda para COMPLETED, data de conclusão preenchida, notificações enviadas  

**Testes**: `CollectionScheduleServiceTest.completeSchedule_WithRecord_Success()` + `completeSchedule_WithCollector_NotifiesBothCollectorAndEstablishment()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:599-616, 485-506`

### 8. Impede Conclusão Sem Registro de Pesagem
**Dado**: Agendamento IN_PROGRESS sem registro de coleta  
**Quando**: Coletor tentar concluir  
**Então**: Sistema lança RECORD_REQUIRED  

**Testes**: `CollectionScheduleServiceTest.completeSchedule_WithoutRecord_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:569-591`

### 9. Cancelamento pelo Estabelecimento (com janela 2h configurável)
**Dado**: Agendamento PENDING/ASSIGNED com >2h de antecedência  
**Quando**: Estabelecimento cancelar com motivo  
**Então**: Status CANCELLED, motivo registrado, notificações enviadas  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_OwnPoint_MoreThan2Hours_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:313-329`

### 10. Cancelamento Estabelecimento - Menos de 2h (Bloqueado)
**Dado**: Agendamento com <2h de antecedência  
**Quando**: Estabelecimento tentar cancelar  
**Então**: Bloqueado com CANCELLATION_TOO_LATE  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_LessThan2Hours_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:331-356`

### 11. Cancelamento pelo Coletor (ASSIGNED/EN_ROUTE/IN_PROGRESS)
**Dado**: Coletor atribuído ao agendamento  
**Quando**: Cancelar com justificativa (obrigatória)  
**Então**: Status CANCELLED, notificações enviadas  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Collector_OwnSchedule_AnyTime_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:396-412`

### 12. Cancelamento Coletor - Exige Justificativa
**Dado**: Coletor tentando cancelar  
**Quando**: Não informar motivo  
**Então**: Lança REASON_REQUIRED  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Collector_WithoutReason_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:414-426`

### 13. Impede Cancelamento Coletor em Agendamento PENDING (sem atribuição)
**Dado**: Coletor não atribuído (agendamento PENDING)  
**Quando**: Tentar cancelar  
**Então**: Sistema lança UNAUTHORIZED_ACTION  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Collector_OtherCollectorSchedule_ThrowsException()` (similar)
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:428-448`

### 14. Admin Cria Agendamento com Coletor Atribuído
**Dado**: Admin autenticado  
**Quando**: Criar agendamento atribuindo coletor específico  
**Então**: Status ASSIGNED diretamente  

**Testes**: `CollectionScheduleServiceTest.createSchedule_AdminCreatesWithCollector()` (teste existente)

### 15. Admin Cria Agendamento Sem Coletor
**Dado**: Admin autenticado  
**Quando**: Criar agendamento sem informar coletor  
**Então**: Status PENDING  

**Testes**: `CollectionScheduleServiceTest.createSchedule_AdminCreatesWithoutCollector()` (teste existente)

---

## Cobertura
- ✅ Backend Service Tests: 18 testes (cobrindo US01 + US02 validações + US04 aceite)
- ✅ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar