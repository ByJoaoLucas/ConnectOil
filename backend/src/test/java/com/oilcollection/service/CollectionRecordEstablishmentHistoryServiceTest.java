package com.oilcollection.service;

import com.oilcollection.dto.CollectionRecordDTO;
import com.oilcollection.exception.BusinessException;
import com.oilcollection.exception.ResourceNotFoundException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.CollectionRecord;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.CollectionRecordRepository;
import com.oilcollection.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Testes para US07 - Histórico de descartes e impacto ambiental do estabelecimento
 *
 * Critérios de aceitação:
 * - Consulta do histórico: Estabelecimento autenticado vê suas coletas concluídas
 * - Filtro por período e total acumulado: Seleciona período e vê total de litros
 * - Geração de comprovante: Solicita comprovante e recebe PDF com código de verificação
 */
@ExtendWith(MockitoExtension.class)
class CollectionRecordEstablishmentHistoryServiceTest {

    @Mock private CollectionRecordRepository recordRepository;
    @Mock private CollectionPointRepository pointRepository;
    @Mock private UserRepository userRepository;

    @InjectMocks
    private CollectionRecordService recordService;

    private User establishment;
    private User otherEstablishment;
    private User collector;
    private User admin;
    private CollectionPoint point;
    private CollectionRecord record1;
    private CollectionRecord record2;

    @BeforeEach
    void setUp() {
        establishment = user(User.UserRole.ESTABLISHMENT, "establishment@test.com");
        otherEstablishment = user(User.UserRole.ESTABLISHMENT, "other@test.com");
        collector = user(User.UserRole.COLLECTOR, "collector@test.com");
        admin = user(User.UserRole.ADMIN, "admin@test.com");

        point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Meu Posto")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .capacityLiters(1000)
                .currentVolumeLiters(300)
                .establishment(establishment)
                .build();

        record1 = CollectionRecord.builder()
                .id(UUID.randomUUID())
                .collectionPoint(point)
                .collector(collector)
                .collectionDate(LocalDateTime.now().minusDays(5))
                .volumeCollectedLiters(BigDecimal.valueOf(100))
                .actualVolumeLiters(BigDecimal.valueOf(100))
                .establishmentConfirmed(true)
                .verifiedByManager(true)
                .build();

        record2 = CollectionRecord.builder()
                .id(UUID.randomUUID())
                .collectionPoint(point)
                .collector(collector)
                .collectionDate(LocalDateTime.now().minusDays(2))
                .volumeCollectedLiters(BigDecimal.valueOf(150))
                .actualVolumeLiters(BigDecimal.valueOf(150))
                .establishmentConfirmed(true)
                .verifiedByManager(true)
                .build();
    }

    // ===== TESTS FOR US07 - CONSULTA DO HISTÓRICO =====

    /**
     * US07 - Consulta do histórico
     * Dado: Estabelecimento autenticado e possui coletas concluídas
     * Quando: Acessar seu histórico de descartes
     * Então: Sistema lista data, litros recolhidos e coletor responsável por cada coleta concluída
     */
    @Test
    void getRecordsByEstablishmentAndDateRange_ReturnsHistory() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        when(userRepository.findById(establishment.getId())).thenReturn(Optional.of(establishment));
        when(recordRepository.findByEstablishmentAndDateRange(establishment, start, end))
                .thenReturn(List.of(record2, record1)); // Ordered by date desc

        List<CollectionRecordDTO> result = recordService.getRecordsByEstablishmentAndDateRange(
                establishment.getId(), start, end);

        assertEquals(2, result.size());
        assertEquals(record2.getId(), result.get(0).getId()); // Most recent first
        assertEquals(record1.getId(), result.get(1).getId());
        assertEquals(BigDecimal.valueOf(150), result.get(0).getVolumeCollectedLiters());
        assertEquals(BigDecimal.valueOf(100), result.get(1).getVolumeCollectedLiters());
        assertEquals(collector.getName(), result.get(0).getCollectorName());
        verify(recordRepository).findByEstablishmentAndDateRange(establishment, start, end);
    }

    /**
     * US07 - Histórico vazio quando não há coletas no período
     * Dado: Estabelecimento autenticado sem coletas no período
     * Quando: Consultar histórico
     * Então: Retorna lista vazia
     */
    @Test
    void getRecordsByEstablishmentAndDateRange_EmptyWhenNoRecords() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        when(userRepository.findById(establishment.getId())).thenReturn(Optional.of(establishment));
        when(recordRepository.findByEstablishmentAndDateRange(establishment, start, end))
                .thenReturn(List.of());

        List<CollectionRecordDTO> result = recordService.getRecordsByEstablishmentAndDateRange(
                establishment.getId(), start, end);

        assertTrue(result.isEmpty());
    }

    /**
     * US07 - Impede acesso de usuário não estabelecimento
     * Dado: Coletor autenticado tentando acessar histórico
     * Quando: Chamar endpoint de histórico
     * Então: Lança exceção INVALID_ESTABLISHMENT_ROLE
     */
    @Test
    void getRecordsByEstablishmentAndDateRange_InvalidRole_ThrowsException() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        when(userRepository.findById(collector.getId())).thenReturn(Optional.of(collector));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.getRecordsByEstablishmentAndDateRange(collector.getId(), start, end));

        assertEquals("INVALID_ESTABLISHMENT_ROLE", exception.getErrorCode());
        verify(recordRepository, never()).findByEstablishmentAndDateRange(any(), any(), any());
    }

    /**
     * US07 - Estabelecimento não encontrado
     * Dado: ID de estabelecimento inexistente
     * Quando: Consultar histórico
     * Então: Lança ResourceNotFoundException
     */
    @Test
    void getRecordsByEstablishmentAndDateRange_NotFound_ThrowsException() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        UUID nonExistentId = UUID.randomUUID();
        when(userRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        assertThrows(ResourceNotFoundException.class,
                () -> recordService.getRecordsByEstablishmentAndDateRange(nonExistentId, start, end));
    }

    // ===== TESTS FOR US07 - FILTRO POR PERÍODO E TOTAL ACUMULADO =====

    /**
     * US07 - Filtro por período e total acumulado
     * Dado: Estabelecimento visualizando seu histórico
     * Quando: Selecionar um período para consulta
     * Então: Sistema exibe coletas concluídas dentro do período e total acumulado de litros
     */
    @Test
    void getTotalVolumeByEstablishmentAndPeriod_ReturnsAccumulatedVolume() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        BigDecimal expectedTotal = BigDecimal.valueOf(250); // 100 + 150

        when(userRepository.findById(establishment.getId())).thenReturn(Optional.of(establishment));
        when(recordRepository.getTotalVolumeByEstablishmentAndPeriod(establishment, start, end))
                .thenReturn(expectedTotal);

        BigDecimal result = recordService.getTotalVolumeByEstablishmentAndPeriod(
                establishment.getId(), start, end);

        assertEquals(expectedTotal, result);
        verify(recordRepository).getTotalVolumeByEstablishmentAndPeriod(establishment, start, end);
    }

    /**
     * US07 - Total zero quando não há coletas no período
     * Dado: Estabelecimento sem coletas no período selecionado
     * Quando: Consultar total acumulado
     * Então: Retorna zero
     */
    @Test
    void getTotalVolumeByEstablishmentAndPeriod_ZeroWhenNoRecords() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();

        when(userRepository.findById(establishment.getId())).thenReturn(Optional.of(establishment));
        when(recordRepository.getTotalVolumeByEstablishmentAndPeriod(establishment, start, end))
                .thenReturn(BigDecimal.ZERO);

        BigDecimal result = recordService.getTotalVolumeByEstablishmentAndPeriod(
                establishment.getId(), start, end);

        assertEquals(BigDecimal.ZERO, result);
    }

    /**
     * US07 - Impede acesso de coletor ao total acumulado
     * Dado: Coletor autenticado
     * Quando: Tentar consultar volume total de estabelecimento
     * Então: Lança exceção INVALID_ESTABLISHMENT_ROLE
     */
    @Test
    void getTotalVolumeByEstablishmentAndPeriod_InvalidRole_ThrowsException() {
        LocalDateTime start = LocalDateTime.now().minusDays(10);
        LocalDateTime end = LocalDateTime.now();
        when(userRepository.findById(collector.getId())).thenReturn(Optional.of(collector));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.getTotalVolumeByEstablishmentAndPeriod(collector.getId(), start, end));

        assertEquals("INVALID_ESTABLISHMENT_ROLE", exception.getErrorCode());
        verify(recordRepository, never()).getTotalVolumeByEstablishmentAndPeriod(any(), any(), any());
    }

    // ===== TESTS FOR US07 - GERAÇÃO DE COMPROVANTE (already covered in CollectionRecordServiceTest) =====
    // generateCertificate is tested in CollectionRecordServiceTest.verifyRecord_GeneratesCertificateCode

    private User user(User.UserRole role, String email) {
        return User.builder()
                .id(UUID.randomUUID())
                .name(role.name())
                .email(email)
                .role(role)
                .isActive(true)
                .build();
    }
}