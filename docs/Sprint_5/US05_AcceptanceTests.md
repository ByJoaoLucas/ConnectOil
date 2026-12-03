# US05 - Confirmação de Pesagem - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Coletor Registra Volume Real
**Dado**: Coletor autenticado em agendamento IN_PROGRESS  
**Quando**: Registrar volume real da coleta  
**Então**: Sistema armazena volume real, gera código de confirmação (8 chars), notifica estabelecimento, status permanece IN_PROGRESS  

**Testes**: `CollectionRecordServiceTest.createRecord_StoresActualVolumeAndLeavesSchedulePendingConfirmation()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:73-104`

### 2. Impede Coletor de Registrar Coleta de Outro Coletor
**Dado**: Coletor autenticado em agendamento de outro coletor  
**Quando**: Tentar registrar volume real  
**Então**: Sistema lança UNAUTHORIZED_ACTION  

**Testes**: `CollectionRecordServiceTest.createRecord_CollectorCannotRegisterAnotherCollectorsSchedule()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:106-121`

### 3. Impede Segundo Registro Para Mesmo Agendamento
**Dado**: Agendamento já possui registro de coleta  
**Quando**: Coletor tentar criar outro registro  
**Então**: Sistema lança RECORD_ALREADY_EXISTS  

**Testes**: `CollectionRecordServiceTest.createRecord_RejectsSecondRecordForSchedule()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:123-139`

### 4. Detecção de Discrepância (>20%)
**Dado**: Volume real difere do estimado em mais de 20%  
**Quando**: Coletor registrar volume  
**Então**: Sistema marca discrepancyFlag=true, registra detalhes, notifica coletor e estabelecimento  

**Testes**: Coberto em `createRecord_StoresActualVolumeAndLeavesSchedulePendingConfirmation()` - volume 130 vs estimado 100 = 30% discrepância
- `assertTrue(result.getDiscrepancyFlag())`
- `verify(notificationService).notifyDiscrepancy(collector.getId(), ...)`
- `verify(notificationService).notifyDiscrepancy(establishment.getId(), ...)`

### 5. Estabelecimento Confirma Com Código Válido
**Dado**: Registro aguardando confirmação com código correto  
**Quando**: Estabelecimento confirmar com código válido  
**Então**: Sistema marca establishmentConfirmed=true, completa agendamento (COMPLETED), notifica coletor  

**Testes**: `CollectionRecordServiceTest.confirmCollection_CompletesScheduleAfterValidConfirmation()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:168-183`

### 6. Apenas Estabelecimento Dono Pode Confirmar
**Dado**: Registro com código de confirmação de estabelecimento X  
**Quando**: Estabelecimento Y (diferente) tentar confirmar  
**Então**: Sistema lança UNAUTHORIZED_ACTION  

**Testes**: `CollectionRecordServiceTest.confirmCollection_OnlyOwningEstablishmentCanConfirm()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:141-153`

### 7. Rejeita Código de Confirmação Inválido
**Dado**: Registro com código de confirmação válido  
**Quando**: Estabelecimento informar código incorreto  
**Então**: Sistema lança INVALID_CONFIRMATION_CODE  

**Testes**: `CollectionRecordServiceTest.confirmCollection_RejectsInvalidCode()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:155-166`

### 8. Impede Alteração/Exclusão de Coleta Confirmada
**Dado**: Registro já confirmado pelo estabelecimento  
**Quando**: Tentar atualizar ou excluir o registro  
**Então**: Sistema lança RECORD_COMPLETED  

**Testes**: `CollectionRecordServiceTest.updateAndDelete_RejectCompletedCollection()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java:185-201`

### 9. Geração de Certificado (Pós-Confirmação Admin)
**Dado**: Registro confirmado e verificado por admin  
**Quando**: Solicitar certificado  
**Então**: Sistema gera certificateCode único, retorna dados para PDF  

**Testes**: `CollectionRecordServiceTest.verifyRecord_GeneratesCertificateCode()`
- Arquivo: `../../backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java` (teste existente)

---

## Fluxo Completo US05

```
1. Coletor cria registro (IN_PROGRESS)
   → volume real armazenado
   → confirmationCode gerado (8 chars alfanumérico)
   → establishmentConfirmed = false
   → discrepancyFlag se |real - estimado|/estimado > 20%
   → notificação para estabelecimento

2. Estabelecimento confirma
   → valida confirmationCode
   → valida ownership (mesmo establishment do ponto)
   → establishmentConfirmed = true
   → schedule.status = COMPLETED
   → schedule.completedAt = now()
   → notificação para coletor

3. Admin verifica (opcional)
   → verifiedByManager = true
   → certificateCode gerado
   → dados disponíveis para PDF
```

---

## Cobertura
- ✅ Backend Service Tests: 7 testes (100% dos critérios GWT)
- ✅ Backend Controller Tests: Endpoints implementados
  - POST /api/records (createRecord)
  - PUT /api/records/{id}/confirm (confirmCollection)
  - GET /api/records/{id}/certificate (generateCertificate)
- ⬜ Frontend Tests: A implementar