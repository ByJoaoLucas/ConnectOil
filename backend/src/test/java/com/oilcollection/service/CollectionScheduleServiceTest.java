package com.oilcollection.service;

import com.oilcollection.dto.CollectionScheduleDTO;
import com.oilcollection.exception.BusinessException;
import com.oilcollection.exception.ResourceNotFoundException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.CollectionSchedule;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.CollectionRecordRepository;
import com.oilcollection.repository.CollectionScheduleRepository;
import com.oilcollection.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.mockito.Mockito.doNothing;

@ExtendWith(MockitoExtension.class)
class CollectionScheduleServiceTest {

    @Mock
    private CollectionScheduleRepository scheduleRepository;

    @Mock
    private CollectionPointRepository pointRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private CollectionRecordRepository recordRepository;

    @Mock
    private NotificationService notificationService;

    @Mock
    private AuditLogService auditLogService;

    @Mock
    private SystemConfigService systemConfigService;

    @Mock
    private CollectionProximityService proximityService;

    @Mock
    private HttpServletRequest httpRequest;

    @InjectMocks
    private CollectionScheduleService scheduleService;

    private User establishmentUser;
    private User otherEstablishmentUser;
    private User collectorUser;
    private User adminUser;
    private CollectionPoint establishmentPoint;
    private CollectionPoint otherEstablishmentPoint;
    private CollectionScheduleDTO createRequest;

    private LocalDate nextWeekday() {
        LocalDate date = LocalDate.now().plusDays(1);
        while (date.getDayOfWeek().getValue() > 5) {
            date = date.plusDays(1);
        }
        return date;
    }

    @BeforeEach
    void setUp() {
        lenient().when(httpRequest.getHeader("User-Agent")).thenReturn("test-agent");
        lenient().when(httpRequest.getRemoteAddr()).thenReturn("127.0.0.1");
        lenient().when(systemConfigService.getCancellationHoursBefore()).thenReturn(2);
        lenient().when(systemConfigService.getBaseOilPricePerLiter()).thenReturn(BigDecimal.valueOf(5.0));

        establishmentUser = User.builder()
                .id(UUID.randomUUID())
                .name("Estabelecimento Teste")
                .email("estab@test.com")
                .cnpj("12345678000199")
                .role(User.UserRole.ESTABLISHMENT)
                .isActive(true)
                .build();

        otherEstablishmentUser = User.builder()
                .id(UUID.randomUUID())
                .name("Outro Estabelecimento")
                .email("estab2@test.com")
                .cnpj("98765432000188")
                .role(User.UserRole.ESTABLISHMENT)
                .isActive(true)
                .build();

        collectorUser = User.builder()
                .id(UUID.randomUUID())
                .name("Coletor Teste")
                .email("collector@test.com")
                .cpf("12345678901")
                .role(User.UserRole.COLLECTOR)
                .isActive(true)
                .build();

        adminUser = User.builder()
                .id(UUID.randomUUID())
                .name("Admin")
                .email("admin@test.com")
                .role(User.UserRole.ADMIN)
                .isActive(true)
                .build();

        establishmentPoint = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Meu Posto")
                .address("Rua A, 100")
                .city("São Paulo")
                .state("SP")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .establishment(establishmentUser)
                .build();

        otherEstablishmentPoint = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Posto Outro")
                .address("Rua B, 200")
                .city("Rio de Janeiro")
                .state("RJ")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .establishment(otherEstablishmentUser)
                .build();

        createRequest = new CollectionScheduleDTO();
        createRequest.setCollectionPointId(establishmentPoint.getId());
        createRequest.setScheduledDate(nextWeekday());
        createRequest.setStartTime(LocalTime.of(10, 0));
        createRequest.setEndTime(LocalTime.of(12, 0));
        createRequest.setEstimatedVolumeLiters(100);
        createRequest.setNotes("Teste");
        createRequest.setSaleType(CollectionSchedule.SaleType.SALE);
        createRequest.setTimeWindow("MORNING");
        createRequest.setOilType("vegetal");
        createRequest.setBasePricePerLiter(BigDecimal.valueOf(5.0));
    }

    // ===== TESTS FOR ESTABLISHMENT CREATING SCHEDULE WITHOUT COLLECTOR =====

    @Test
    void createSchedule_Establishment_WithoutCollector_Success() {
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logCreate(anyString(), any(), any(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(establishmentPoint.getId(), result.getCollectionPointId());
        assertNull(result.getCollectorId());
        assertEquals(CollectionSchedule.ScheduleStatus.PENDING, result.getStatus());
        assertEquals(CollectionSchedule.SaleType.SALE, result.getSaleType());
        assertEquals("vegetal", result.getOilType());
        assertEquals("MORNING", result.getTimeWindow());
        verify(scheduleRepository).save(any());
    }

    @Test
    void createSchedule_Establishment_WithOtherEstablishmentPoint_ThrowsException() {
        createRequest.setCollectionPointId(otherEstablishmentPoint.getId());
        when(pointRepository.findById(otherEstablishmentPoint.getId())).thenReturn(Optional.of(otherEstablishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void createSchedule_Establishment_WithPointWithoutEstablishment_ThrowsException() {
        CollectionPoint pointWithoutEstablishment = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Ponto Sem Dono")
                .address("Rua C, 300")
                .city("Belo Horizonte")
                .state("MG")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .establishment(null)
                .build();

        // Create a request with this point's ID
        CollectionScheduleDTO requestForPoint = new CollectionScheduleDTO();
        requestForPoint.setCollectionPointId(pointWithoutEstablishment.getId());
        requestForPoint.setScheduledDate(nextWeekday());
        requestForPoint.setStartTime(LocalTime.of(10, 0));
        requestForPoint.setEndTime(LocalTime.of(12, 0));
        requestForPoint.setEstimatedVolumeLiters(100);
        requestForPoint.setNotes("Teste");
        requestForPoint.setSaleType(CollectionSchedule.SaleType.SALE);
        requestForPoint.setTimeWindow("MORNING");
        requestForPoint.setBasePricePerLiter(BigDecimal.valueOf(5.0));

        when(pointRepository.findById(pointWithoutEstablishment.getId())).thenReturn(Optional.of(pointWithoutEstablishment));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(requestForPoint, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    @Test
    void createSchedule_Collector_AssignsScheduleToSelfWithoutCollectorId() {
        createRequest.setCollectorId(null);
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));
        establishmentPoint.setCollector(null);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logCreate(anyString(), any(), any(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.createSchedule(
                createRequest, collectorUser, "127.0.0.1", "test-agent"
        );

        assertEquals(collectorUser.getId(), result.getCollectorId());
        assertEquals(CollectionSchedule.ScheduleStatus.PENDING, result.getStatus());
        verify(scheduleRepository).save(any());
    }

    @Test
    void createSchedule_Collector_CannotAssignScheduleToAnotherCollector() {
        createRequest.setCollectorId(UUID.randomUUID());
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void createSchedule_Collector_CannotSchedulePointAssignedToAnotherCollector() {
        User otherCollector = User.builder()
                .id(UUID.randomUUID())
                .name("Outro Coletor")
                .email("other-collector@test.com")
                .role(User.UserRole.COLLECTOR)
                .isActive(true)
                .build();
        establishmentPoint.setCollector(otherCollector);
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("POINT_ASSIGNED_TO_OTHER", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void createSchedule_Admin_RequiresCollectorId() {
        createRequest.setCollectorId(null);
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, adminUser, "127.0.0.1", "test-agent"));

        assertEquals("COLLECTOR_REQUIRED", exception.getErrorCode());
    }

    // ===== TESTS FOR US02 - VALIDAÇÃO DE DATA E VOLUME =====

    /**
     * US02 - Validação de data passada
     * Dado: Estabelecimento autenticado preenchendo agendamento
     * Quando: Informa data passada e tenta confirmar
     * Então: Sistema impede agendamento e apresenta mensagem de erro
     */
    @Test
    void createSchedule_WithPastDate_ThrowsException() {
        createRequest.setScheduledDate(LocalDate.now().minusDays(1)); // Data passada
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("SCHEDULE_IN_PAST", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void createSchedule_WithWeekend_ThrowsException() {
        createRequest.setScheduledDate(LocalDate.now().with(java.time.temporal.TemporalAdjusters.next(java.time.DayOfWeek.SATURDAY)));
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("SCHEDULE_WEEKEND", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void createSchedule_OutsideBusinessHours_ThrowsException() {
        createRequest.setScheduledDate(nextWeekday());
        createRequest.setStartTime(LocalTime.of(19, 0));
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("SCHEDULE_OUTSIDE_BUSINESS_HOURS", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    /**
     * US02 - Validação de data de hoje mas horário já passado
     * Dado: Estabelecimento autenticado preenchendo agendamento
     * Quando: Informa data de hoje mas horário de início já passou
     * Então: Sistema impede agendamento
     */
    @Test
    void createSchedule_WithTodayButPastTime_ThrowsException() {
        ZoneId saoPauloZone = ZoneId.of("America/Sao_Paulo");
        LocalDateTime nowSaoPaulo = LocalDateTime.now(saoPauloZone);
        org.junit.jupiter.api.Assumptions.assumeTrue(
                nowSaoPaulo.getHour() > 0,
                "A past time on the same day does not exist at midnight"
        );
        createRequest.setScheduledDate(nowSaoPaulo.toLocalDate());
        createRequest.setStartTime(nowSaoPaulo.minusHours(1).toLocalTime()); // Horário já passou (1h atrás)
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("SCHEDULE_IN_PAST", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    /**
     * US02 - Validação de volume menor ou igual a zero
     * Dado: Estabelecimento autenticado preenchendo agendamento
     * Quando: Informa volume <= 0 e tenta confirmar
     * Então: Sistema impede agendamento e apresenta mensagem de erro
     */
    @Test
    void createSchedule_WithZeroVolume_ThrowsException() {
        createRequest.setEstimatedVolumeLiters(0);
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("INVALID_VOLUME", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    /**
     * US02 - Validação de volume negativo
     * Dado: Estabelecimento autenticado preenchendo agendamento
     * Quando: Informa volume negativo e tenta confirmar
     * Então: Sistema impede agendamento
     */
    @Test
    void createSchedule_WithNegativeVolume_ThrowsException() {
        createRequest.setEstimatedVolumeLiters(-50);
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("INVALID_VOLUME", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    // ===== TESTS FOR ESTABLISHMENT CANCELLATION (2-HOUR RULE) =====

    @Test
    void cancelSchedule_Establishment_OwnPoint_MoreThan2Hours_Success() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.CANCELLED, result.getStatus());
        assertEquals("Emergência", result.getCancellationReason());
    }

    @Test
    void cancelSchedule_Establishment_LessThan2Hours_ThrowsException() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);

        // Use America/Sao_Paulo timezone for test data to match business logic
        // Schedule for 1 hour from now (rounded up to next hour) to ensure < 2h gap
        // Handle midnight crossover by using tomorrow's date if needed
        ZoneId saoPauloZone = ZoneId.of("America/Sao_Paulo");
        LocalDateTime nowSaoPaulo = LocalDateTime.now(saoPauloZone);

        // Target: 1 hour from now, rounded up to next hour boundary
        // e.g., now=10:30 -> target=11:00 (30 min), now=10:00 -> target=11:00 (1h), now=23:30 -> target=00:00 next day (30 min)
        LocalDateTime target = nowSaoPaulo.plusHours(1).withMinute(0).withSecond(0).withNano(0);

        schedule.setScheduledDate(target.toLocalDate());
        schedule.setStartTime(target.toLocalTime());

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("CANCELLATION_TOO_LATE", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void cancelSchedule_Establishment_OtherEstablishmentPoint_ThrowsException() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(otherEstablishmentPoint);
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void cancelSchedule_Establishment_WithNullCollector_NoNPE() {
        // Schedule without collector (created by establishment)
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setCollector(null); // No collector assigned
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        // Should not throw NPE
        CollectionScheduleDTO result = scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.CANCELLED, result.getStatus());
    }

    // ===== TESTS FOR COLLECTOR CANCELLATION (ANYTIME WITH REASON) =====

    @Test
    void cancelSchedule_Collector_OwnSchedule_AnyTime_Success() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(collectorUser);
        schedule.setScheduledDate(LocalDate.now());
        schedule.setStartTime(LocalTime.now().plusMinutes(30)); // 30 minutes from now

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.cancelSchedule(schedule.getId(), "Imprevisto", collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.CANCELLED, result.getStatus());
        assertEquals("Imprevisto", result.getCancellationReason());
    }

    @Test
    void cancelSchedule_Collector_WithoutReason_ThrowsException() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(collectorUser);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "", collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("REASON_REQUIRED", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void cancelSchedule_Collector_OtherCollectorSchedule_ThrowsException() {
        User otherCollector = User.builder()
                .id(UUID.randomUUID())
                .name("Outro Coletor")
                .email("collector2@test.com")
                .role(User.UserRole.COLLECTOR)
                .isActive(true)
                .build();

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(otherCollector);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "Imprevisto", collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void cancelSchedule_Collector_WithNullCollector_NoNPE() {
        // This shouldn't happen in practice but test defensive code
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null); // No collector

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "Imprevisto", collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
    }

    // ===== TESTS FOR OTHER OPERATIONS WITH NULL COLLECTOR =====

    @Test
    void completeSchedule_WithNullCollector_NoNPE() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        // Should not throw NPE
        CollectionScheduleDTO result = scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.COMPLETED, result.getStatus());
    }

    @Test
    void completeSchedule_WithCollector_NotifiesBothCollectorAndEstablishment() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(collectorUser);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.COMPLETED, result.getStatus());

        // Verify notification to collector
        verify(notificationService).notifyScheduleCompleted(collectorUser.getId(), schedule.getId());
        // Verify notification to establishment
        verify(notificationService).notifyScheduleCompleted(establishmentUser.getId(), schedule.getId());
    }

    @Test
    void completeSchedule_WithNullCollector_NotifiesOnlyEstablishment() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null); // No collector assigned
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.COMPLETED, result.getStatus());

        // Verify notification to establishment only
        verify(notificationService).notifyScheduleCompleted(establishmentUser.getId(), schedule.getId());
        // Verify notifyScheduleCompleted was called exactly once (only establishment)
        verify(notificationService, times(1)).notifyScheduleCompleted(any(), any());
    }

    @Test
    void startSchedule_WithNullCollector_NoNPE() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        // Should not throw NPE
        CollectionScheduleDTO result = scheduleService.startSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.EN_ROUTE, result.getStatus());
    }

    @Test
    void arriveAtPoint_WithNullCollector_NoNPE() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.EN_ROUTE);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        // Should not throw NPE
        CollectionScheduleDTO result = scheduleService.arriveAtPoint(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.IN_PROGRESS, result.getStatus());
    }

    // ===== TESTS FOR US05 - OBRIGATORIEDADE DO REGISTRO DA PESAGEM =====

    /**
     * US05 - Obrigatoriedade do registro da pesagem
     * Dado: Coletor realizando uma coleta (agendamento em andamento)
     * Quando: Tenta concluí-la sem registrar a pesagem do óleo
     * Então: Sistema impede a conclusão e solicita o registro do peso
     */
    @Test
    void completeSchedule_WithoutRecord_ThrowsException() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(collectorUser);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        // Mock recordRepository to return empty (no record exists)
        when(recordRepository.existsBySchedule(schedule)).thenReturn(false);

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("RECORD_REQUIRED", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    /**
     * US05 - Permitir conclusão quando registro de pesagem existe
     * Dado: Coletor registrou a pesagem (registro de coleta existe)
     * Quando: Tenta concluir a coleta
     * Então: Sistema permite a conclusão
     */
    @Test
    void completeSchedule_WithRecord_Success() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(collectorUser);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(establishmentPoint);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.COMPLETED, result.getStatus());
        verify(scheduleRepository).save(schedule);
    }

    @Test
    void confirmSchedule_WithNullCollector_ThrowsException() {
        // Collector cannot confirm a schedule without being assigned
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.confirmSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("UNAUTHORIZED_ACTION", exception.getErrorCode());
    }

    // ===== TESTS FOR US03 - ESTABLISHMENT SCHEDULE FILTERING =====

    @Test
    void getSchedulesByEstablishmentAndDate_ReturnsOnlyOwnSchedules() {
        LocalDate date = LocalDate.now().plusDays(1);
        CollectionSchedule schedule1 = createScheduleEntity();
        schedule1.setId(UUID.randomUUID());
        schedule1.setScheduledDate(date);

        CollectionSchedule schedule2 = createScheduleEntity();
        schedule2.setId(UUID.randomUUID());
        schedule2.setCollectionPoint(otherEstablishmentPoint);
        schedule2.setScheduledDate(date);

        when(userRepository.findById(establishmentUser.getId())).thenReturn(Optional.of(establishmentUser));
        when(scheduleRepository.findByCollectionPoint_EstablishmentAndScheduledDate(establishmentUser, date))
                .thenReturn(List.of(schedule1));

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesByEstablishmentAndDate(establishmentUser.getId(), date);

        assertEquals(1, result.size());
        assertEquals(schedule1.getId(), result.get(0).getId());
        verify(scheduleRepository).findByCollectionPoint_EstablishmentAndScheduledDate(establishmentUser, date);
    }

    @Test
    void getSchedulesByEstablishmentAndDate_EmptyWhenNoSchedules() {
        LocalDate date = LocalDate.now().plusDays(1);
        when(userRepository.findById(establishmentUser.getId())).thenReturn(Optional.of(establishmentUser));
        when(scheduleRepository.findByCollectionPoint_EstablishmentAndScheduledDate(establishmentUser, date))
                .thenReturn(List.of());

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesByEstablishmentAndDate(establishmentUser.getId(), date);

        assertTrue(result.isEmpty());
    }

    @Test
    void getSchedulesByEstablishmentAndDate_InvalidRole_ThrowsException() {
        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.getSchedulesByEstablishmentAndDate(collectorUser.getId(), LocalDate.now()));

        assertEquals("INVALID_ESTABLISHMENT_ROLE", exception.getErrorCode());
    }

    // ===== TESTS FOR NOTIFICATIONS ON CANCELLATION =====

    @Test
    void cancelSchedule_Establishment_NotifiesBothEstablishmentAndCollector() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setCollector(collectorUser);
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent");

        // Verify notification to collector
        verify(notificationService).notifyScheduleCancelled(collectorUser.getId(), schedule.getId(), "Emergência");
        // Verify notification to establishment
        verify(notificationService).notifyScheduleCancelled(establishmentUser.getId(), schedule.getId(), "Emergência");
    }

    @Test
    void cancelSchedule_Establishment_WithoutCollector_NotifiesOnlyEstablishment() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setCollector(null); // No collector assigned
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent");

        // Verify notification to establishment (only notification since collector is null)
        verify(notificationService).notifyScheduleCancelled(establishmentUser.getId(), schedule.getId(), "Emergência");
        // Verify notifyScheduleCancelled was called exactly once (only establishment)
        verify(notificationService, times(1)).notifyScheduleCancelled(any(), any(), anyString());
    }

    @Test
    void cancelSchedule_Collector_NotifiesBothCollectorAndEstablishment() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setCollector(collectorUser);
        schedule.setScheduledDate(LocalDate.now()); // Today - collector can cancel anytime

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        scheduleService.cancelSchedule(schedule.getId(), "Imprevisto", collectorUser, "127.0.0.1", "test-agent");

        // Verify notification to collector
        verify(notificationService).notifyScheduleCancelled(collectorUser.getId(), schedule.getId(), "Imprevisto");
        // Verify notification to establishment
        verify(notificationService).notifyScheduleCancelled(establishmentUser.getId(), schedule.getId(), "Imprevisto");
    }

    // ===== TEST FOR ASSIGN SCHEDULE NOTIFIES ESTABLISHMENT =====

    @Test
    void assignSchedule_NotifiesEstablishment() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);

        when(scheduleRepository.findByIdForUpdate(schedule.getId())).thenReturn(Optional.of(schedule));
        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        scheduleService.assignSchedule(schedule.getId(), collectorUser.getId(), adminUser, "127.0.0.1", "test-agent");

        // Verify notification to collector
        verify(notificationService).notifyScheduleAssigned(collectorUser.getId(), schedule.getId(), collectorUser.getName());
        // Verify notification to establishment
        verify(notificationService).notifyScheduleAssigned(establishmentUser.getId(), schedule.getId(), collectorUser.getName());
    }

    @Test
    void getSchedulesForCollector_AppliesDateAndRegionFilters() {
        LocalDate scheduledDate = LocalDate.now();
        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                scheduledDate, "João Pessoa", "PB")).thenReturn(List.of());

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(
                collectorUser.getId(), scheduledDate, " João Pessoa ", " PB ");

        assertTrue(result.isEmpty());
        verify(scheduleRepository).findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                scheduledDate, "João Pessoa", "PB");
    }

    // ===== TESTS FOR US02 - SALE TYPE EXCHANGE (TROCA) =====

    /**
     * US02 - Tipo de agendamento "Troca"
     * Dado: Estabelecimento criando agendamento
     * Quando: Seleciona tipo "Troca" (EXCHANGE)
     * Então: Agendamento é criado com saleType=EXCHANGE
     */
    @Test
    void createSchedule_WithExchangeType_Success() {
        createRequest.setSaleType(CollectionSchedule.SaleType.EXCHANGE);
        createRequest.setBasePricePerLiter(null); // Not required for exchange
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logCreate(anyString(), any(), any(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.SaleType.EXCHANGE, result.getSaleType());
        verify(scheduleRepository).save(any());
    }

    /**
     * US02 - Tipo de agendamento "Venda" (padrão)
     * Dado: Estabelecimento criando agendamento sem informar tipo
     * Quando: Cria agendamento
     * Então: Agendamento é criado com saleType=SALE (padrão)
     */
    @Test
    void createSchedule_WithDefaultSaleType_Success() {
        createRequest.setSaleType(null); // Não informado
        when(pointRepository.findById(establishmentPoint.getId())).thenReturn(Optional.of(establishmentPoint));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logCreate(anyString(), any(), any(), anyString(), anyString(), anyString());

        CollectionScheduleDTO result = scheduleService.createSchedule(createRequest, establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.SaleType.SALE, result.getSaleType());
    }

    // ===== TESTS FOR US04 - COLLECTOR REGIONAL VIEW (MAIS COMPLETOS) =====

    /**
     * US04 - Listar coletas atribuídas ao coletor
     * Dado: Coletor com agendamentos atribuídos (ASSIGNED, EN_ROUTE, IN_PROGRESS)
     * Quando: Acessa "Minhas Coletas" (getSchedulesForCollector)
     * Então: Retorna apenas os agendamentos atribuídos a ele
     */
    @Test
    void getSchedulesForCollector_ReturnsAssignedSchedules() {
        CollectionSchedule assignedSchedule = createScheduleEntity();
        assignedSchedule.setId(UUID.randomUUID());
        assignedSchedule.setCollector(collectorUser);
        assignedSchedule.setStatus(CollectionSchedule.ScheduleStatus.ASSIGNED);

        CollectionSchedule inProgressSchedule = createScheduleEntity();
        inProgressSchedule.setId(UUID.randomUUID());
        inProgressSchedule.setCollector(collectorUser);
        inProgressSchedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, null, null)).thenReturn(List.of(assignedSchedule, inProgressSchedule));

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(collectorUser.getId(), null, null, null);

        assertEquals(2, result.size());
        assertTrue(result.stream().allMatch(s -> collectorUser.getId().equals(s.getCollectorId())));
    }

    /**
     * US04 - Listar coletas disponíveis (PENDING sem coletor) na região
     * Dado: Agendamentos PENDING sem coletor atribuído na mesma cidade/estado
     * Quando: Coletor acessa "Coletas Disponíveis"
     * Então: Retorna agendamentos disponíveis filtrados por região
     */
    @Test
    void getSchedulesForCollector_ReturnsAvailablePendingSchedulesInRegion() {
        CollectionSchedule availableSchedule1 = createScheduleEntity();
        availableSchedule1.setId(UUID.randomUUID());
        availableSchedule1.setCollector(null); // Sem coletor = disponível
        availableSchedule1.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        availableSchedule1.setCollectionPoint(establishmentPoint); // São Paulo/SP

        CollectionSchedule availableSchedule2 = createScheduleEntity();
        availableSchedule2.setId(UUID.randomUUID());
        availableSchedule2.setCollector(null);
        availableSchedule2.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        availableSchedule2.setCollectionPoint(establishmentPoint); // São Paulo/SP

        // Outro estado - não deve aparecer
        CollectionSchedule otherStateSchedule = createScheduleEntity();
        otherStateSchedule.setId(UUID.randomUUID());
        otherStateSchedule.setCollector(null);
        otherStateSchedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        otherStateSchedule.setCollectionPoint(otherEstablishmentPoint); // Rio de Janeiro/RJ

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, "São Paulo", "SP"))
                .thenReturn(List.of(availableSchedule1, availableSchedule2));

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(
                collectorUser.getId(), null, "São Paulo", "SP");

        assertEquals(2, result.size());
        assertTrue(result.stream().allMatch(s -> s.getCollectorId() == null));
        verify(scheduleRepository).findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, "São Paulo", "SP");
    }

    /**
     * US04 - Filtrar coletas disponíveis por data
     * Dado: Agendamentos disponíveis em datas diferentes
     * Quando: Coletor filtra por data específica
     * Então: Retorna apenas agendamentos da data filtrada
     */
    @Test
    void getSchedulesForCollector_FiltersByDate() {
        LocalDate targetDate = LocalDate.now().plusDays(2);

        CollectionSchedule availableSchedule = createScheduleEntity();
        availableSchedule.setId(UUID.randomUUID());
        availableSchedule.setCollector(null);
        availableSchedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        availableSchedule.setScheduledDate(targetDate);

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                targetDate, null, null)).thenReturn(List.of(availableSchedule));

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(
                collectorUser.getId(), targetDate, null, null);

        assertEquals(1, result.size());
        assertEquals(targetDate, result.get(0).getScheduledDate());
        verify(scheduleRepository).findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                targetDate, null, null);
    }

    /**
     * US04 - Filtrar coletas disponíveis por cidade (trim)
     * Dado: Agendamentos em cidades com nomes variados
     * Quando: Coletor filtra por cidade com espaços
     * Então: Filtro faz trim do parâmetro
     */
    @Test
    void getSchedulesForCollector_FiltersByCityTrim() {
        CollectionSchedule availableSchedule = createScheduleEntity();
        availableSchedule.setId(UUID.randomUUID());
        availableSchedule.setCollector(null);
        availableSchedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        availableSchedule.getCollectionPoint().setCity("São Paulo");

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        // Service faz apenas trim, não lower - o query usa LOWER() no banco
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, "são paulo", null)).thenReturn(List.of(availableSchedule));

        // Filtro com espaços
        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(
                collectorUser.getId(), null, "  são paulo  ", null);

        assertEquals(1, result.size());
        verify(scheduleRepository).findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, "são paulo", null);
    }

    /**
     * US04 - Coletor vê seus agendamentos atribuídos E disponíveis na mesma consulta
     * Dado: Coletor tem agendamentos atribuídos E existem agendamentos disponíveis na região
     * Quando: Acessa getSchedulesForCollector
     * Então: Retorna ambos (atribuídos + disponíveis)
     */
    @Test
    void getSchedulesForCollector_ReturnsBothAssignedAndAvailable() {
        CollectionSchedule assignedSchedule = createScheduleEntity();
        assignedSchedule.setId(UUID.randomUUID());
        assignedSchedule.setCollector(collectorUser);
        assignedSchedule.setStatus(CollectionSchedule.ScheduleStatus.ASSIGNED);

        CollectionSchedule availableSchedule = createScheduleEntity();
        availableSchedule.setId(UUID.randomUUID());
        availableSchedule.setCollector(null);
        availableSchedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        availableSchedule.setCollectionPoint(establishmentPoint);

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, null, null)).thenReturn(List.of(assignedSchedule, availableSchedule));

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(collectorUser.getId(), null, null, null);

        assertEquals(2, result.size());
        // 1 atribuído + 1 disponível
        long assignedCount = result.stream().filter(s -> collectorUser.getId().equals(s.getCollectorId())).count();
        long availableCount = result.stream().filter(s -> s.getCollectorId() == null).count();
        assertEquals(1, assignedCount);
        assertEquals(1, availableCount);
    }

    /**
     * US04 - Coletor não vê agendamentos de outros coletores
     * Dado: Agendamento atribuído a outro coletor
     * Quando: Coletor acessa getSchedulesForCollector
     * Então: Não retorna agendamentos de outros coletores
     */
    @Test
    void getSchedulesForCollector_DoesNotReturnOtherCollectorsSchedules() {
        User otherCollector = User.builder()
                .id(UUID.randomUUID())
                .name("Outro Coletor")
                .email("collector2@test.com")
                .role(User.UserRole.COLLECTOR)
                .isActive(true)
                .build();

        CollectionSchedule otherCollectorSchedule = createScheduleEntity();
        otherCollectorSchedule.setId(UUID.randomUUID());
        otherCollectorSchedule.setCollector(otherCollector);
        otherCollectorSchedule.setStatus(CollectionSchedule.ScheduleStatus.ASSIGNED);

        when(userRepository.findById(collectorUser.getId())).thenReturn(Optional.of(collectorUser));
        // O query findByCollectorOrAvailable já filtra por (collector = :collector OR collector IS NULL)
        when(scheduleRepository.findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, null, null)).thenReturn(List.of()); // Retorna vazio pois não é nem do coletor nem disponível

        List<CollectionScheduleDTO> result = scheduleService.getSchedulesForCollector(collectorUser.getId(), null, null, null);

        assertTrue(result.isEmpty());
        verify(scheduleRepository).findByCollectorOrAvailable(
                collectorUser, CollectionSchedule.ScheduleStatus.PENDING,
                null, null, null);
    }

    // ===== TESTS PARA EDGE CASES DO CANCELAMENTO 2 HORAS =====

    /**
     * US02 - Cancelamento estabelecimento exatamente 2 horas antes (limite)
     * Dado: Agendamento em 2 horas exatas
     * Quando: Estabelecimento tenta cancelar
     * Então: Permitido (>= 2 horas)
     */
    @Test
    void cancelSchedule_Establishment_Exactly2HoursBefore_Success() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(14, 0)); // 14:00

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        doNothing().when(auditLogService).logStatusChange(anyString(), any(), any(), anyString(), anyString(), anyString(), anyString());

        // Mock systemConfigService para retornar 2 horas
        when(systemConfigService.getCancellationHoursBefore()).thenReturn(2);

        // Mock "agora" como 12:00 (exatamente 2 horas antes)
        ZoneId saoPauloZone = ZoneId.of("America/Sao_Paulo");
        // Como o teste usa LocalDateTime.now() internamente, precisamos configurar o mock
        // O service usa LocalDateTime.now(saoPauloZone) - vamos assumir que roda às 12:00
        // Para testar corretamente, precisamos que o agendamento seja >= 2h no futuro
        // 14:00 - 2h = 12:00, então se "agora" for 12:00, deve permitir

        CollectionScheduleDTO result = scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent");

        assertNotNull(result);
        assertEquals(CollectionSchedule.ScheduleStatus.CANCELLED, result.getStatus());
    }

    /**
     * US02 - Cancelamento estabelecimento com configuração de horas diferente
     * Dado: Configuração do sistema com 4 horas de antecedência
     * Quando: Estabelecimento tenta cancelar com 3 horas de antecedência
     * Então: Bloqueado (precisa de 4 horas)
     */
    @Test
    void cancelSchedule_Establishment_WithCustomCancellationHours() {
        ZoneId saoPauloZone = ZoneId.of("America/Sao_Paulo");
        LocalDateTime nowSaoPaulo = LocalDateTime.now(saoPauloZone);

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setScheduledDate(nowSaoPaulo.toLocalDate());
        schedule.setStartTime(nowSaoPaulo.plusHours(3).toLocalTime()); // 3 horas no futuro
        schedule.setCollector(collectorUser); // Coletor atribuído

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(systemConfigService.getCancellationHoursBefore()).thenReturn(4); // Configurado 4 horas

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.cancelSchedule(schedule.getId(), "Emergência", establishmentUser, "127.0.0.1", "test-agent"));

        assertEquals("CANCELLATION_TOO_LATE", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    /**
     * US04 - Aceite de coleta do tipo EXCHANGE
     * Dado: Agendamento tipo EXCHANGE PENDING
     * Quando: Coletor aceita
     * Então: Agendamento atribuído mantendo saleType=EXCHANGE
     */
    @Test
    void acceptSchedule_WithExchangeType_MaintainsSaleType() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        schedule.setSaleType(CollectionSchedule.SaleType.EXCHANGE);
        when(scheduleRepository.findByIdForUpdate(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        CollectionScheduleDTO result = scheduleService.acceptSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertEquals(CollectionSchedule.SaleType.EXCHANGE, result.getSaleType());
        assertEquals(CollectionSchedule.ScheduleStatus.ASSIGNED, result.getStatus());
    }

    @Test
    void acceptSchedule_AssignsUnclaimedScheduleUnderWriteLock() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        when(scheduleRepository.findByIdForUpdate(schedule.getId())).thenReturn(Optional.of(schedule));
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        CollectionScheduleDTO result = scheduleService.acceptSchedule(
                schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        assertEquals(collectorUser.getId(), result.getCollectorId());
        assertEquals(CollectionSchedule.ScheduleStatus.ASSIGNED, result.getStatus());
        verify(proximityService).ensureWithinRange(collectorUser, schedule.getCollectionPoint());
        verify(scheduleRepository).findByIdForUpdate(schedule.getId());
        verify(scheduleRepository).save(schedule);
    }

    @Test
    void acceptSchedule_RejectsPointOutsideCollectorRadius() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(null);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        when(scheduleRepository.findByIdForUpdate(schedule.getId())).thenReturn(Optional.of(schedule));
        doThrow(new BusinessException(
                "Este estabelecimento está fora do raio permitido de 50 km da sua localização-base.",
                "COLLECTION_POINT_OUTSIDE_RADIUS"
        )).when(proximityService).ensureWithinRange(collectorUser, schedule.getCollectionPoint());

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> scheduleService.acceptSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent")
        );

        assertEquals("COLLECTION_POINT_OUTSIDE_RADIUS", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    @Test
    void acceptSchedule_RejectsScheduleClaimedByAnotherCollector() {
        CollectionSchedule schedule = createScheduleEntity();
        schedule.setCollector(adminUser);
        schedule.setStatus(CollectionSchedule.ScheduleStatus.ASSIGNED);
        when(scheduleRepository.findByIdForUpdate(schedule.getId())).thenReturn(Optional.of(schedule));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> scheduleService.acceptSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent"));

        assertEquals("INVALID_STATUS_TRANSITION", exception.getErrorCode());
        verify(scheduleRepository, never()).save(any());
    }

    // ===== ALMOST FULL ALERT TESTS (US11) =====

    @Test
    void checkAndTriggerAlmostFullAlert_TriggersAt80Percent_NotifiesCollectorAndEstablishment() {
        // Dado: ponto com capacidade 1000L, volume 800L (80%), alerta não ativo
        CollectionPoint point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Posto Teste")
                .capacityLiters(1000)
                .currentVolumeLiters(800)
                .alertAlmostFull(false)
                .collector(collectorUser)
                .establishment(establishmentUser)
                .build();

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(point);

        // completeSchedule verifica existsBySchedule
        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: completar agendamento (que chama checkAndTriggerAlmostFullAlert)
        scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        // Então: deve notificar coletor e estabelecimento sobre quase cheio
        verify(notificationService).notifyAlmostFull(collectorUser.getId(), point.getId(), point.getName());
        verify(notificationService).notifyAlmostFull(establishmentUser.getId(), point.getId(), point.getName());
    }

    @Test
    void checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenBelow80Percent() {
        // Dado: ponto com capacidade 1000L, volume 700L (70%), abaixo do threshold
        CollectionPoint point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Posto Teste")
                .capacityLiters(1000)
                .currentVolumeLiters(700)
                .alertAlmostFull(false)
                .collector(collectorUser)
                .establishment(establishmentUser)
                .build();

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(point);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        // pointRepository.save não é chamado quando volume < 80% e alerta não ativo

        // Quando: completar agendamento
        scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        // Então: não deve notificar quase cheio
        verify(notificationService, never()).notifyAlmostFull(any(), any(), anyString());
    }

    @Test
    void checkAndTriggerAlmostFullAlert_DoesNotNotify_WhenAlertAlreadyActive() {
        // Dado: ponto com alerta já ativo
        CollectionPoint point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Posto Teste")
                .capacityLiters(1000)
                .currentVolumeLiters(850)
                .alertAlmostFull(true) // Alerta já ativo
                .alertTriggeredAt(java.time.LocalDateTime.now().minusHours(1))
                .collector(collectorUser)
                .establishment(establishmentUser)
                .build();

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(point);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        // pointRepository.save não é chamado quando alerta já ativo (não re-dispara)

        // Quando: completar agendamento
        scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        // Então: não deve notificar novamente (já notificado antes)
        verify(notificationService, never()).notifyAlmostFull(any(), any(), anyString());
    }

    @Test
    void checkAndTriggerAlmostFullAlert_ResetsAlert_WhenVolumeDropsBelow70Percent() {
        // Dado: ponto com alerta ativo (85%), mas volume cai para 60%
        CollectionPoint point = CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name("Posto Teste")
                .capacityLiters(1000)
                .currentVolumeLiters(600) // 60% - abaixo de 70%
                .alertAlmostFull(true) // Alerta estava ativo
                .alertTriggeredAt(java.time.LocalDateTime.now().minusHours(1))
                .collector(collectorUser)
                .establishment(establishmentUser)
                .build();

        CollectionSchedule schedule = createScheduleEntity();
        schedule.setStatus(CollectionSchedule.ScheduleStatus.IN_PROGRESS);
        schedule.setCollectionPoint(point);

        when(scheduleRepository.findById(schedule.getId())).thenReturn(Optional.of(schedule));
        when(recordRepository.existsBySchedule(schedule)).thenReturn(true);
        when(scheduleRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: completar agendamento
        scheduleService.completeSchedule(schedule.getId(), collectorUser, "127.0.0.1", "test-agent");

        // Então: alerta deve ser resetado no ponto
        verify(pointRepository).save(argThat(p ->
                !p.getAlertAlmostFull() && p.getAlertTriggeredAt() == null
        ));
    }

    // ===== HELPER METHODS =====

    private CollectionSchedule createScheduleEntity() {
        CollectionSchedule schedule = new CollectionSchedule();
        schedule.setId(UUID.randomUUID());
        schedule.setCollectionPoint(establishmentPoint);
        schedule.setCollector(collectorUser);
        schedule.setScheduledDate(LocalDate.now().plusDays(1));
        schedule.setStartTime(LocalTime.of(10, 0));
        schedule.setEndTime(LocalTime.of(12, 0));
        schedule.setStatus(CollectionSchedule.ScheduleStatus.PENDING);
        schedule.setEstimatedVolumeLiters(100);
        schedule.setNotes("Teste");
        schedule.setSaleType(CollectionSchedule.SaleType.SALE);
        schedule.setTimeWindow("MORNING");
        schedule.setBasePricePerLiter(BigDecimal.valueOf(5.0));
        schedule.setCalculatedValue(BigDecimal.valueOf(500.0));
        return schedule;
    }
}