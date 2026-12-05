# US04 - Visualização de Coletas na Região pelo Coletor - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Listagem de Coletas Disponíveis (PENDING sem coletor)
**Dado**: Coletor autenticado  
**Quando**: Acessar "Coletas Disponíveis" (GET /api/schedules/collector/me)  
**Então**: Sistema retorna agendamentos PENDING sem coletor atribuído na região  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_ReturnsAvailablePendingSchedulesInRegion()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:885-915`

### 2. Listagem de Coletas Atribuídas ao Coletor
**Dado**: Coletor com agendamentos atribuídos (ASSIGNED, EN_ROUTE, IN_PROGRESS)  
**Quando**: Acessar "Minhas Coletas"  
**Então**: Sistema retorna apenas os agendamentos atribuídos a ele  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_ReturnsAssignedSchedules()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:865-885`

### 3. Filtragem por Data
**Dado**: Agendamentos disponíveis em datas diferentes  
**Quando**: Coletor filtra por data específica  
**Então**: Retorna apenas agendamentos da data filtrada  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_FiltersByDate()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:917-940`

### 4. Filtragem por Cidade (com trim)
**Dado**: Agendamentos em cidades com nomes variados  
**Quando**: Coletor filtra por cidade com espaços  
**Então**: Filtro faz trim do parâmetro  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_FiltersByCityTrim()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:942-965`

### 5. Filtragem por Estado
**Dado**: Agendamentos em estados diferentes  
**Quando**: Coletor filtra por estado (ex: "SP", "RJ")  
**Então**: Retorna apenas agendamentos do estado filtrado  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_AppliesDateAndRegionFilters()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:762-777`

### 6. Combinação: Atribuídos + Disponíveis na Mesma Consulta
**Dado**: Coletor tem agendamentos atribuídos E existem disponíveis na região  
**Quando**: Acessa getSchedulesForCollector  
**Então**: Retorna ambos (atribuídos + disponíveis)  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_ReturnsBothAssignedAndAvailable()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:967-995`

### 7. Isolamento: Não Vê Agendamentos de Outros Coletores
**Dado**: Agendamento atribuído a outro coletor  
**Quando**: Coletor acessa getSchedulesForCollector  
**Então**: Não retorna agendamentos de outros coletores  

**Testes**: `CollectionScheduleServiceTest.getSchedulesForCollector_DoesNotReturnOtherCollectorsSchedules()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:997-1020`

### 8. Aceite de Coleta (Coletor Aceita Agendamento Disponível)
**Dado**: Agendamento PENDING sem coletor (disponível)  
**Quando**: Coletor clica em "Aceitar" (PUT /api/schedules/{id}/accept)  
**Então**: Agendamento atribuído ao coletor, status ASSIGNED  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:779-808`

### 9. Impede Aceite de Coleta Já Atribuída
**Dado**: Agendamento já atribuído a outro coletor  
**Quando**: Coletor tenta aceitar  
**Então**: Lança SCHEDULE_ALREADY_ASSIGNED / INVALID_STATUS_TRANSITION  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_RejectsScheduleClaimedByAnotherCollector()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:796-808`

### 10. Aceite Mantém Tipo de Agendamento (EXCHANGE)
**Dado**: Agendamento tipo EXCHANGE PENDING  
**Quando**: Coletor aceita  
**Então**: Agendamento atribuído mantendo saleType=EXCHANGE  

**Testes**: `CollectionScheduleServiceTest.acceptSchedule_WithExchangeType_MaintainsSaleType()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionScheduleServiceTest.java:1022-1040`

---

## Endpoints da API

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| GET | `/api/schedules/collector/me` | Coletas do coletor (atribuídas + disponíveis) com filtros: `date`, `city`, `state` |
| PUT | `/api/schedules/{id}/accept` | Coletor aceita coleta disponível |

---

## Implementação no Backend

### Repository (CollectionScheduleRepository.java:73-87)
```java
@Query("""
    SELECT s FROM CollectionSchedule s
    WHERE (s.collector = :collector OR (s.collector IS NULL AND s.status = :pendingStatus))
      AND (:scheduledDate IS NULL OR s.scheduledDate = :scheduledDate)
      AND (:city IS NULL OR LOWER(s.collectionPoint.city) LIKE LOWER(CONCAT('%', :city, '%')))
      AND (:state IS NULL OR LOWER(s.collectionPoint.state) = LOWER(:state))
    ORDER BY s.scheduledDate, s.startTime
    """)
List<CollectionSchedule> findByCollectorOrAvailable(
        @Param("collector") User collector,
        @Param("pendingStatus") CollectionSchedule.ScheduleStatus pendingStatus,
        @Param("scheduledDate") LocalDate scheduledDate,
        @Param("city") String city,
        @Param("state") String state);
```

### Service (CollectionScheduleService.java:145-159)
```java
public List<CollectionScheduleDTO> getSchedulesForCollector(
        UUID collectorId, LocalDate scheduledDate, String city, String state) {
    User collector = userRepository.findById(collectorId)
            .orElseThrow(() -> new ResourceNotFoundException("Collector", "id", collectorId));
    String cityFilter = city == null || city.isBlank() ? null : city.trim();
    String stateFilter = state == null || state.isBlank() ? null : state.trim();
    return scheduleRepository.findByCollectorOrAvailable(
                    collector, CollectionSchedule.ScheduleStatus.PENDING, scheduledDate, cityFilter, stateFilter)
            .stream().map(CollectionScheduleDTO::fromEntity).toList();
}
```

---

## Cobertura
- ✅ Backend Repository: 1 query otimizada
- ✅ Backend Service: 1 método com filtros
- ✅ Backend Controller: 2 endpoints
- ✅ Backend Service Tests: 9 testes (100% dos critérios GWT)
- ⬜ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar