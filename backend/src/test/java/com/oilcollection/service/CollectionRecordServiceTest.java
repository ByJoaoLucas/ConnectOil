package com.oilcollection.service;

import com.oilcollection.dto.CollectionRecordDTO;
import com.oilcollection.exception.BusinessException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.CollectionRecord;
import com.oilcollection.model.CollectionSchedule;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.CollectionRecordRepository;
import com.oilcollection.repository.CollectionScheduleRepository;
import com.oilcollection.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CollectionRecordServiceTest {

    @Mock private CollectionRecordRepository recordRepository;
    @Mock private CollectionPointRepository pointRepository;
    @Mock private CollectionScheduleRepository scheduleRepository;
    @Mock private UserRepository userRepository;
    @Mock private NotificationService notificationService;
    @Mock private AuditLogService auditLogService;
    @Mock private SystemConfigService systemConfigService;
    @Mock private CollectionProximityService proximityService;

    @InjectMocks
    private CollectionRecordService recordService;

    private User establishment;
    private User otherEstablishment;
    private User collector;
    private User admin;
    private CollectionPoint point;
    private CollectionSchedule schedule;

    @BeforeEach
    void setUp() {
        establishment = user(User.UserRole.ESTABLISHMENT, "establishment@test.com");
        otherEstablishment = user(User.UserRole.ESTABLISHMENT, "other@test.com");
        collector = user(User.UserRole.COLLECTOR, "collector@test.com");
        admin = user(User.UserRole.ADMIN, "admin@test.com");
        point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Ponto")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .capacityLiters(1000)
                .currentVolumeLiters(300)
                .establishment(establishment)
                .build();
        schedule = CollectionSchedule.builder()
                .id(UUID.randomUUID())
                .collectionPoint(point)
                .collector(collector)
                .estimatedVolumeLiters(100)
                .status(CollectionSchedule.ScheduleStatus.IN_PROGRESS)
                .build();
    }

    /**
     * US05 - Coletor registra volume real
     * Dado: Coletor autenticado em agendamento IN_PROGRESS
     * Quando: Registrar volume real da coleta
     * Então: Sistema armazena o volume real, gera código de confirmação e notifica estabelecimento
     */
    @Test
    void createRecord_StoresActualVolumeAndLeavesSchedulePendingConfirmation() {
        CollectionRecordDTO request = new CollectionRecordDTO();
        request.setCollectionPointId(point.getId());
        request.setCollectorId(collector.getId());
        request.setScheduleId(schedule.getId());
        request.setCollectionDate(LocalDateTime.now());
        request.setVolumeCollectedLiters(BigDecimal.valueOf(130));
        when(pointRepository.findById(point.getId())).thenReturn(Optional.of(point));
        when(userRepository.findById(collector.getId())).thenReturn(Optional.of(collector));
        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(false);
        when(recordRepository.save(any())).thenAnswer(invocation -> {
            CollectionRecord record = invocation.getArgument(0);
            record.setId(UUID.randomUUID());
            return record;
        });
        when(systemConfigService.getDiscrepancyThresholdPercentage()).thenReturn(20);

        CollectionRecordDTO result = recordService.createRecord(request, collector, "127.0.0.1", "test");

        assertEquals(BigDecimal.valueOf(130), result.getActualVolumeLiters());
        assertEquals(Boolean.FALSE, result.getEstablishmentConfirmed());
        assertFalse(result.isScheduleCompleted());
        assertTrue(result.getDiscrepancyFlag());
        assertNotNull(result.getConfirmationCode());
        assertEquals(CollectionSchedule.ScheduleStatus.IN_PROGRESS, schedule.getStatus());
        assertEquals(170, point.getCurrentVolumeLiters());
        verify(notificationService).notifyCollectionPendingConfirmation(establishment.getId(), result.getId());
        verify(notificationService).notifyDiscrepancy(collector.getId(), result.getId(), result.getDiscrepancyDetails());
        verify(notificationService).notifyDiscrepancy(establishment.getId(), result.getId(), result.getDiscrepancyDetails());
        verify(proximityService).ensureWithinRange(collector, point);
    }

    /**
     * US05 - Impede coletor de registrar coleta de outro coletor
     * Dado: Coletor autenticado em agendamento de outro coletor
     * Quando: Tentar registrar volume real
     * Então: Sistema lança UNAUTHORIZED_ACTION
     */
    @Test
    void createRecord_CollectorCannotRegisterAnotherCollectorsSchedule() {
        User anotherCollector = user(User.UserRole.COLLECTOR, "another@test.com");
        CollectionRecordDTO request = new CollectionRecordDTO();
        request.setCollectionPointId(point.getId());
        request.setCollectorId(anotherCollector.getId());
        request.setScheduleId(schedule.getId());
        when(pointRepository.findById(point.getId())).thenReturn(Optional.of(point));
        when(userRepository.findById(anotherCollector.getId())).thenReturn(Optional.of(anotherCollector));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.createRecord(request, collector, "127.0.0.1", "test"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
        verify(recordRepository, never()).save(any());
    }

    /**
     * US05 - Impede segundo registro para mesmo agendamento
     * Dado: Agendamento já possui registro de coleta
     * Quando: Coletor tentar criar outro registro
     * Então: Sistema lança RECORD_ALREADY_EXISTS
     */
    @Test
    void createRecord_RejectsSecondRecordForSchedule() {
        CollectionRecordDTO request = new CollectionRecordDTO();
        request.setCollectionPointId(point.getId());
        request.setCollectorId(collector.getId());
        request.setScheduleId(schedule.getId());
        when(pointRepository.findById(point.getId())).thenReturn(Optional.of(point));
        when(userRepository.findById(collector.getId())).thenReturn(Optional.of(collector));
        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.createRecord(request, collector, "127.0.0.1", "test"));

        assertEquals("RECORD_ALREADY_EXISTS", exception.getErrorCode());
        verify(recordRepository, never()).save(any());
    }

    /**
     * US05 - Apenas estabelecimento dono pode confirmar
     * Dado: Registro com código de confirmação de outro estabelecimento
     * Quando: Estabelecimento diferente tentar confirmar
     * Então: Sistema lança UNAUTHORIZED_ACTION
     */
    @Test
    void confirmCollection_OnlyOwningEstablishmentCanConfirm() {
        CollectionRecord record = recordWithConfirmationCode();
        when(recordRepository.findById(record.getId())).thenReturn(Optional.of(record));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.confirmCollectionByEstablishment(
                        record.getId(), "ABCD1234", otherEstablishment, "127.0.0.1", "test"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
        assertEquals(CollectionSchedule.ScheduleStatus.IN_PROGRESS, schedule.getStatus());
        verify(recordRepository, never()).save(any());
    }

    /**
     * US05 - Rejeita código de confirmação inválido
     * Dado: Registro com código de confirmação válido
     * Quando: Estabelecimento informar código incorreto
     * Então: Sistema lança INVALID_CONFIRMATION_CODE
     */
    @Test
    void confirmCollection_RejectsInvalidCode() {
        CollectionRecord record = recordWithConfirmationCode();
        when(recordRepository.findById(record.getId())).thenReturn(Optional.of(record));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> recordService.confirmCollectionByEstablishment(
                        record.getId(), "WRONG123", establishment, "127.0.0.1", "test"));

        assertEquals("INVALID_CONFIRMATION_CODE", exception.getErrorCode());
        verify(recordRepository, never()).save(any());
    }

    /**
     * US05 - Confirmação válida completa agendamento
     * Dado: Registro aguardando confirmação com código correto
     * Quando: Estabelecimento confirmar com código válido
     * Então: Sistema marca como confirmado, completa agendamento e notifica coletor
     */
    @Test
    void confirmCollection_CompletesScheduleAfterValidConfirmation() {
        CollectionRecord record = recordWithConfirmationCode();
        when(recordRepository.findById(record.getId())).thenReturn(Optional.of(record));
        when(recordRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        CollectionRecordDTO result = recordService.confirmCollectionByEstablishment(
                record.getId(), "ABCD1234", establishment, "127.0.0.1", "test");

        assertTrue(result.getEstablishmentConfirmed());
        assertTrue(result.isScheduleCompleted());
        assertEquals(CollectionSchedule.ScheduleStatus.COMPLETED, schedule.getStatus());
        assertNotNull(schedule.getCompletedAt());
        verify(notificationService).notifyScheduleCompleted(collector.getId(), schedule.getId());
    }

    /**
     * US05 - Impede alteração/exclusão de coleta confirmada
     * Dado: Registro já confirmado pelo estabelecimento
     * Quando: Tentar atualizar ou excluir o registro
     * Então: Sistema lança RECORD_COMPLETED
     */
    @Test
    void updateAndDelete_RejectCompletedCollection() {
        CollectionRecord record = recordWithConfirmationCode();
        record.setEstablishmentConfirmed(true);
        when(recordRepository.findById(record.getId())).thenReturn(Optional.of(record));
        CollectionRecordDTO update = new CollectionRecordDTO();

        BusinessException updateException = assertThrows(BusinessException.class,
                () -> recordService.updateRecord(record.getId(), update, admin, "127.0.0.1", "test"));
        BusinessException deleteException = assertThrows(BusinessException.class,
                () -> recordService.deleteRecord(record.getId(), admin, "127.0.0.1", "test"));

        assertEquals("RECORD_COMPLETED", updateException.getErrorCode());
        assertEquals("RECORD_COMPLETED", deleteException.getErrorCode());
        verify(recordRepository, never()).save(any());
        verify(recordRepository, never()).delete(any());
    }

    private CollectionRecord recordWithConfirmationCode() {
        return CollectionRecord.builder()
                .id(UUID.randomUUID())
                .collectionPoint(point)
                .collector(collector)
                .schedule(schedule)
                .collectionDate(LocalDateTime.now())
                .volumeCollectedLiters(BigDecimal.valueOf(100))
                .actualVolumeLiters(BigDecimal.valueOf(100))
                .confirmationCode("ABCD1234")
                .establishmentConfirmed(false)
                .verifiedByManager(false)
                .discrepancyFlag(false)
                .build();
    }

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
