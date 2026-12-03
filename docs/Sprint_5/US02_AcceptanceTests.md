# US02 - Validação de Agendamento - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Validação de Data no Passado (REGRAS DE NEGÓCIO)
**Dado**: Estabelecimento autenticado  
**Quando**: Tentar criar agendamento com data/hora no passado  
**Então**: Sistema lança exceção SCHEDULE_IN_PAST  

**Testes**: `CollectionScheduleServiceTest.createSchedule_RejectsPastDate()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:238-254`

### 2. Validação de Data de Hoje com Horário Passado
**Dado**: Estabelecimento autenticado  
**Quando**: Informa data de hoje mas horário de início já passou  
**Então**: Sistema impede agendamento com SCHEDULE_IN_PAST  

**Testes**: `CollectionScheduleServiceTest.createSchedule_WithTodayButPastTime_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:256-273`

### 3. Validação de Volume Estimado <= 0 (REGRAS DE NEGÓCIO)
**Dado**: Estabelecimento autenticado  
**Quando**: Tentar criar agendamento com volume estimado <= 0  
**Então**: Sistema lança exceção INVALID_VOLUME  

**Testes**: `CollectionScheduleServiceTest.createSchedule_WithZeroVolume_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:275-291`

### 4. Validação de Volume Estimado Negativo
**Dado**: Estabelecimento autenticado  
**Quando**: Tentar criar agendamento com volume negativo  
**Então**: Sistema lança exceção INVALID_VOLUME  

**Testes**: `CollectionScheduleServiceTest.createSchedule_WithNegativeVolume_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:293-309`

### 5. Tipo de Agendamento "Venda" (SALE) - Padrão
**Dado**: Estabelecimento criando agendamento sem informar tipo  
**Quando**: Cria agendamento  
**Então**: Agendamento é criado com saleType=SALE (padrão)  

**Testes**: `CollectionScheduleServiceTest.createSchedule_WithDefaultSaleType_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:840-860`

### 6. Tipo de Agendamento "Troca" (EXCHANGE)
**Dado**: Estabelecimento criando agendamento  
**Quando**: Seleciona tipo "Troca" (EXCHANGE)  
**Então**: Agendamento é criado com saleType=EXCHANGE  

**Testes**: `CollectionScheduleServiceTest.createSchedule_WithExchangeType_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:820-840`

### 7. Cancelamento Estabelecimento - Regra 2 Horas (Configurável)
**Dado**: Agendamento com mais de 2 horas de antecedência  
**Quando**: Estabelecimento cancela  
**Então**: Permitido  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_OwnPoint_MoreThan2Hours_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:313-329`

### 8. Cancelamento Estabelecimento - Menos de 2 Horas
**Dado**: Agendamento com menos de 2 horas de antecedência  
**Quando**: Estabelecimento tenta cancelar  
**Então**: Bloqueado com CANCELLATION_TOO_LATE  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_LessThan2Hours_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:331-356`

### 9. Cancelamento Estabelecimento - Exatamente 2 Horas (Limite)
**Dado**: Agendamento exatamente 2 horas no futuro  
**Quando**: Estabelecimento cancela  
**Então**: Permitido (>= 2 horas)  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_Exactly2HoursBefore_Success()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:960-985`

### 10. Cancelamento Estabelecimento - Configuração Personalizada (ex: 4h)
**Dado**: Sistema configurado com 4 horas de antecedência mínima  
**Quando**: Estabelecimento tenta cancelar com 3 horas  
**Então**: Bloqueado (precisa de 4 horas)  

**Testes**: `CollectionScheduleServiceTest.cancelSchedule_Establishment_WithCustomCancellationHours()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:987-1005`

---

## Implementação no Service (CollectionScheduleService.java)

### Validação de Data (linhas ~256-263)
```java
ZoneId saoPauloZone = ZoneId.of("America/Sao_Paulo");
LocalDateTime nowSaoPaulo = LocalDateTime.now(saoPauloZone);
LocalDateTime scheduledDateTime = request.getScheduledDate().atTime(request.getStartTime());
if (scheduledDateTime.isBefore(nowSaoPaulo)) {
    throw new BusinessException("Não é possível criar um agendamento para uma data ou horário no passado.", "SCHEDULE_IN_PAST");
}
```

### Validação de Volume (linhas ~265-269)
```java
if (request.getEstimatedVolumeLiters() == null || request.getEstimatedVolumeLiters() <= 0) {
    throw new BusinessException("Volume estimado deve ser maior que zero", "INVALID_VOLUME");
}
```

### Cancelamento com Janela Configurável (linhas ~683-697)
```java
int hoursBefore = systemConfigService.getCancellationHoursBefore(); // Default: 2h
LocalDateTime scheduledDateTime = schedule.getScheduledDate().atTime(schedule.getStartTime());
LocalDateTime minCancellationTime = scheduledDateTime.minusHours(hoursBefore);
if (nowSaoPaulo.isAfter(minCancellationTime)) {
    throw new BusinessException("Não é possível cancelar com menos de " + hoursBefore + " horas.", "CANCELLATION_TOO_LATE");
}
```

---

## Cobertura
- ✅ Backend Service Tests: 10 testes (100% dos critérios GWT)
- ⬜ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar