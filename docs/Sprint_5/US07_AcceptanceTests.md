# US07 - Histórico de Descartes e Impacto Ambiental - Testes de Aceitação

## Critérios de Aceitação (GWT)

### 1. Consulta do Histórico
**Dado**: Estabelecimento autenticado e possui coletas concluídas  
**Quando**: Acessar seu histórico de descartes  
**Então**: Sistema lista data, litros recolhidos e coletor responsável por cada coleta concluída  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getRecordsByEstablishmentAndDateRange_ReturnsHistory()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:96-120`

### 2. Histórico Vazio (Sem Coletas no Período)
**Dado**: Estabelecimento autenticado sem coletas no período  
**Quando**: Consultar histórico  
**Então**: Retorna lista vazia  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getRecordsByEstablishmentAndDateRange_EmptyWhenNoRecords()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:122-140`

### 3. Impede Acesso de Não-Estabelecimento (Coletor)
**Dado**: Coletor autenticado tentando acessar histórico  
**Quando**: Chamar endpoint de histórico  
**Então**: Lança exceção INVALID_ESTABLISHMENT_ROLE  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getRecordsByEstablishmentAndDateRange_InvalidRole_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:142-159`

### 4. Estabelecimento Não Encontrado
**Dado**: ID de estabelecimento inexistente  
**Quando**: Consultar histórico  
**Então**: Lança ResourceNotFoundException  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getRecordsByEstablishmentAndDateRange_NotFound_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:161-176`

### 5. Filtro por Período e Total Acumulado
**Dado**: Estabelecimento visualizando seu histórico  
**Quando**: Selecionar um período para consulta  
**Então**: Sistema exibe coletas concluídas dentro do período e total acumulado de litros  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getTotalVolumeByEstablishmentAndPeriod_ReturnsAccumulatedVolume()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:180-201`

### 6. Total Zero (Sem Coletas no Período)
**Dado**: Estabelecimento sem coletas no período selecionado  
**Quando**: Consultar total acumulado  
**Então**: Retorna zero  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getTotalVolumeByEstablishmentAndPeriod_ZeroWhenNoRecords()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:203-222`

### 7. Impede Acesso de Coletor ao Total Acumulado
**Dado**: Coletor autenticado  
**Quando**: Tentar consultar volume total de estabelecimento  
**Então**: Lança exceção INVALID_ESTABLISHMENT_ROLE  

**Testes**: `CollectionRecordEstablishmentHistoryServiceTest.getTotalVolumeByEstablishmentAndPeriod_InvalidRole_ThrowsException()`
- Arquivo: `backend/src/test/java/com/oilcollection/service/CollectionRecordEstablishmentHistoryServiceTest.java:224-241`

### 8. Geração de Comprovante (Certificado)
**Dado**: Coleta confirmada e verificada  
**Quando**: Estabelecimento solicitar comprovante  
**Então**: Sistema retorna dados do certificado (certificateCode, dados da coleta, QR code data) para geração de PDF  

**Testes**: `CollectionRecordServiceTest.verifyRecord_GeneratesCertificateCode()` + Controller endpoint
- Service: `../../backend/src/test/java/com/oilcollection/service/CollectionRecordServiceTest.java`
- Controller: `GET /api/records/{id}/certificate` em `CollectionRecordController.java:182-188`

---

## Implementação no Backend

### Repository (CollectionRecordRepository.java)
```java
// Linhas 70-75: Busca registros por estabelecimento e período
@Query("SELECT r FROM CollectionRecord r WHERE r.collectionPoint.establishment = :establishment AND r.collectionDate BETWEEN :start AND :end ORDER BY r.collectionDate DESC")
List<CollectionRecord> findByEstablishmentAndDateRange(
        @Param("establishment") User establishment,
        @Param("start") LocalDateTime start,
        @Param("end") LocalDateTime end
);

// Linhas 78-83: Total de volume por estabelecimento e período
@Query("SELECT SUM(r.volumeCollectedLiters) FROM CollectionRecord r WHERE r.collectionPoint.establishment = :establishment AND r.collectionDate BETWEEN :start AND :end")
BigDecimal getTotalVolumeByEstablishmentAndPeriod(
        @Param("establishment") User establishment,
        @Param("start") LocalDateTime start,
        @Param("end") LocalDateTime end
);
```

### Service (CollectionRecordService.java)
```java
// getRecordsByEstablishmentAndDateRange - valida role ESTABLISHMENT, chama repository
// getTotalVolumeByEstablishmentAndPeriod - valida role ESTABLISHMENT, chama repository
// generateCertificate - retorna dados para PDF (certificateCode, etc)
```

### Controller (CollectionRecordController.java)
```java
// Linhas 191-199: Histórico com filtro de data
@GetMapping("/establishment/history")
@PreAuthorize("hasRole('ESTABLISHMENT')")
public ResponseEntity<List<CollectionRecordDTO>> getEstablishmentHistory(
        @AuthenticationPrincipal User currentUser,
        @RequestParam LocalDateTime start,
        @RequestParam LocalDateTime end) { ... }

// Linhas 201-209: Total acumulado no período
@GetMapping("/establishment/history/total-volume")
@PreAuthorize("hasRole('ESTABLISHMENT')")
public ResponseEntity<BigDecimal> getEstablishmentTotalVolume(
        @AuthenticationPrincipal User currentUser,
        @RequestParam LocalDateTime start,
        @RequestParam LocalDateTime end) { ... }

// Linhas 182-188: Certificado para PDF
@GetMapping("/{id}/certificate")
@PreAuthorize("hasAnyRole('ADMIN', 'COLLECTOR', 'ESTABLISHMENT')")
public ResponseEntity<CollectionRecordDTO> getCertificate(@PathVariable UUID id) { ... }
```

---

## Cobertura
- ✅ Backend Repository: 2 queries implementadas
- ✅ Backend Service: 2 métodos implementados + generateCertificate (existente)
- ✅ Backend Controller: 3 endpoints implementados
- ✅ Backend Service Tests: 7 testes (100% dos critérios GWT)
- ⬜ Backend Controller Tests: A implementar
- ⬜ Frontend Tests: A implementar