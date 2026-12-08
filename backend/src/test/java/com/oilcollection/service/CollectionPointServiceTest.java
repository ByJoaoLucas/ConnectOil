package com.oilcollection.service;

import com.oilcollection.dto.CollectionPointDTO;
import com.oilcollection.exception.BusinessException;
import com.oilcollection.exception.LocationConfirmationRequiredException;
import com.oilcollection.exception.ResourceNotFoundException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CollectionPointServiceTest {

    @Mock
    private CollectionPointRepository pointRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditLogService auditLogService;

    @Mock
    private GoogleMapsGeocodingService geocodingService;

    @Mock
    private HttpServletRequest httpRequest;

    @InjectMocks
    private CollectionPointService pointService;

    private User testEstablishment;
    private User testCollector;
    private CollectionPoint testPoint;
    private CollectionPointDTO createRequest;

    @BeforeEach
    void setUp() {
        lenient().when(httpRequest.getHeader("User-Agent")).thenReturn("test-agent");
        lenient().when(httpRequest.getRemoteAddr()).thenReturn("127.0.0.1");

        UUID establishmentId = UUID.randomUUID();
        UUID collectorId = UUID.randomUUID();
        UUID pointId = UUID.randomUUID();

        testEstablishment = User.builder()
                .id(establishmentId)
                .name("Test Establishment")
                .email("est@test.com")
                .password("encoded")
                .cnpj("12345678000199")
                .role(User.UserRole.ESTABLISHMENT)
                .isActive(true)
                .build();

        testCollector = User.builder()
                .id(collectorId)
                .name("Test Collector")
                .email("col@test.com")
                .password("encoded")
                .cpf("12345678901")
                .role(User.UserRole.COLLECTOR)
                .isActive(true)
                .build();

        testPoint = CollectionPoint.builder()
                .id(pointId)
                .name("Posto Central")
                .address("Rua Central, 100")
                .city("São Paulo")
                .state("SP")
                .status(CollectionPoint.PointStatus.ACTIVE)
                .capacityLiters(1000)
                .currentVolumeLiters(0)
                .establishment(testEstablishment)
                .collector(testCollector)
                .alertAlmostFull(false)
                .build();

        createRequest = new CollectionPointDTO();
        createRequest.setName("Novo Ponto");
        createRequest.setAddress("Rua Nova, 200");
        createRequest.setCity("São Paulo");
        createRequest.setState("SP");
        createRequest.setCapacityLiters(500);
        createRequest.setCurrentVolumeLiters(0);
    }

    @Test
    void createPoint_RequiresConfirmationForApproximateLocationThenSavesConfirmedCoordinates() {
        GeocodingResult approximate = new GeocodingResult(
                new GeoCoordinate(BigDecimal.valueOf(-7.1), BigDecimal.valueOf(-34.8)),
                "APPROXIMATE", "Rua Nova, São Paulo", false
        );
        when(geocodingService.geocodeWithPrecision(
                "Rua Nova, 200", null, "São Paulo", "SP", null, "Brasil"
        )).thenReturn(approximate);

        assertThrows(LocationConfirmationRequiredException.class,
                () -> pointService.createPoint(createRequest, testEstablishment, "127.0.0.1", "test-agent"));
        verify(pointRepository, never()).save(any(CollectionPoint.class));

        BigDecimal confirmedLatitude = BigDecimal.valueOf(-7.12);
        BigDecimal confirmedLongitude = BigDecimal.valueOf(-34.82);
        createRequest.setLatitude(confirmedLatitude);
        createRequest.setLongitude(confirmedLongitude);
        createRequest.setLocationConfirmed(true);
        when(pointRepository.save(any(CollectionPoint.class))).thenAnswer(invocation -> {
            CollectionPoint point = invocation.getArgument(0);
            point.setId(UUID.randomUUID());
            return point;
        });

        CollectionPointDTO result = pointService.createPoint(
                createRequest, testEstablishment, "127.0.0.1", "test-agent"
        );

        assertEquals(confirmedLatitude, result.getLatitude());
        assertEquals(confirmedLongitude, result.getLongitude());
        verify(pointRepository).save(argThat(CollectionPoint::isLocationVerified));
    }

    @Test
    void updatePoint_RequiresConfirmationForApproximateLocationThenSavesConfirmedCoordinates() {
        testPoint.setLocationVerified(false);
        GeocodingResult approximate = new GeocodingResult(
                new GeoCoordinate(BigDecimal.valueOf(-7.1), BigDecimal.valueOf(-34.8)),
                "APPROXIMATE", "Rua Nova, São Paulo", false
        );
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(geocodingService.geocodeWithPrecision(
                "Rua Nova, 200", null, "São Paulo", "SP", null, "Brasil"
        )).thenReturn(approximate);

        assertThrows(LocationConfirmationRequiredException.class,
                () -> pointService.updatePoint(
                        testPoint.getId(), createRequest, testEstablishment, "127.0.0.1", "test-agent"
                ));
        verify(pointRepository, never()).save(any(CollectionPoint.class));

        BigDecimal confirmedLatitude = BigDecimal.valueOf(-7.12);
        BigDecimal confirmedLongitude = BigDecimal.valueOf(-34.82);
        createRequest.setLatitude(confirmedLatitude);
        createRequest.setLongitude(confirmedLongitude);
        createRequest.setLocationConfirmed(true);
        when(pointRepository.save(any(CollectionPoint.class))).thenAnswer(invocation -> invocation.getArgument(0));

        CollectionPointDTO result = pointService.updatePoint(
                testPoint.getId(), createRequest, testEstablishment, "127.0.0.1", "test-agent"
        );

        assertEquals(confirmedLatitude, result.getLatitude());
        assertEquals(confirmedLongitude, result.getLongitude());
        assertTrue(testPoint.isLocationVerified());
    }

    // ===== UPDATE VOLUME TESTS =====

    @Test
    void updateVolume_SetsFullStatus_WhenVolumeReaches90Percent() {
        // Dado: ponto com capacidade 1000L, volume atual 0
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: atualizar volume para 900L (90%)
        CollectionPointDTO result = pointService.updateVolume(testPoint.getId(), 900, testEstablishment, "127.0.0.1", "test-agent");

        // Então: status deve ser FULL
        assertEquals(CollectionPoint.PointStatus.FULL, result.getStatus());
        assertEquals(900, result.getCurrentVolumeLiters());
    }

    @Test
    void updateVolume_ReactivatesFromFull_WhenVolumeDropsBelow90Percent() {
        // Dado: ponto com status FULL e volume 950L
        testPoint.setStatus(CollectionPoint.PointStatus.FULL);
        testPoint.setCurrentVolumeLiters(950);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: reduzir volume para 800L (80%)
        CollectionPointDTO result = pointService.updateVolume(testPoint.getId(), 800, testEstablishment, "127.0.0.1", "test-agent");

        // Então: status deve voltar para ACTIVE
        assertEquals(CollectionPoint.PointStatus.ACTIVE, result.getStatus());
        assertEquals(800, result.getCurrentVolumeLiters());
    }

    @Test
    void updateVolume_ThrowsException_WhenVolumeExceedsCapacity() {
        // Dado: ponto com capacidade 1000L
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: tentar definir volume 1100L
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.updateVolume(testPoint.getId(), 1100, testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar VOLUME_EXCEEDS_CAPACITY
        assertEquals("VOLUME_EXCEEDS_CAPACITY", exception.getErrorCode());
    }

    @Test
    void updateVolume_ThrowsException_WhenNegativeVolume() {
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.updateVolume(testPoint.getId(), -100, testEstablishment, "127.0.0.1", "test-agent"));

        assertEquals("INVALID_VOLUME", exception.getErrorCode());
    }

    @Test
    void addVolume_AddsToCurrentVolume() {
        // Dado: ponto com volume atual 200L
        testPoint.setCurrentVolumeLiters(200);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: adicionar 300L
        CollectionPointDTO result = pointService.addVolume(testPoint.getId(), 300, testEstablishment, "127.0.0.1", "test-agent");

        // Então: volume deve ser 500L
        assertEquals(500, result.getCurrentVolumeLiters());
    }

    @Test
    void removeVolume_SubtractsFromCurrentVolume() {
        // Dado: ponto com volume atual 500L
        testPoint.setCurrentVolumeLiters(500);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: remover 200L
        CollectionPointDTO result = pointService.removeVolume(testPoint.getId(), 200, testEstablishment, "127.0.0.1", "test-agent");

        // Então: volume deve ser 300L
        assertEquals(300, result.getCurrentVolumeLiters());
    }

    @Test
    void removeVolume_DoesNotGoBelowZero() {
        // Dado: ponto com volume atual 100L
        testPoint.setCurrentVolumeLiters(100);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: remover 200L (mais que o atual)
        CollectionPointDTO result = pointService.removeVolume(testPoint.getId(), 200, testEstablishment, "127.0.0.1", "test-agent");

        // Então: volume deve ser 0 (não negativo)
        assertEquals(0, result.getCurrentVolumeLiters());
    }

    // ===== ALMOST FULL ALERT TESTS (US11) =====
    // Nota: O alerta "quase cheio" é disparado no CollectionScheduleService.checkAndTriggerAlmostFullAlert()
    // quando um agendamento é concluído, não no updateVolume do CollectionPointService.
    // O updateVolume apenas atualiza o status para FULL quando >= 90%.

    @Test
    void updateVolume_DoesNotTriggerAlert_WhenNoCapacityDefined() {
        // Dado: ponto sem capacidade definida
        testPoint.setCapacityLiters(null);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any())).thenAnswer(invocation -> invocation.getArgument(0));

        // Quando: atualizar volume para 500L
        CollectionPointDTO result = pointService.updateVolume(testPoint.getId(), 500, testEstablishment, "127.0.0.1", "test-agent");

        // Então: status não deve ser FULL (sem capacidade para comparar)
        assertNotEquals(CollectionPoint.PointStatus.FULL, result.getStatus());
        assertEquals(500, result.getCurrentVolumeLiters());
    }

    @Test
    void updateVolume_DoesNotTriggerAlert_WhenCapacityIsZero() {
        // Dado: ponto com capacidade 0 - updateVolume deve lançar exceção pois volume > 0 excede capacidade
        testPoint.setCapacityLiters(0);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: atualizar volume para 100L (excede capacidade 0)
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.updateVolume(testPoint.getId(), 100, testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar VOLUME_EXCEEDS_CAPACITY
        assertEquals("VOLUME_EXCEEDS_CAPACITY", exception.getErrorCode());
    }

    // ===== OWNERSHIP VALIDATION TESTS =====

    @Test
    void updateVolume_EstablishmentCanOnlyUpdateOwnPoints() {
        // Dado: ponto de outro estabelecimento
        User otherEstablishment = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.ESTABLISHMENT)
                .build();
        testPoint.setEstablishment(otherEstablishment);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: estabelecimento tentar atualizar volume
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.updateVolume(testPoint.getId(), 100, testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar POINT_NOT_OWNED
        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    @Test
    void addVolume_EstablishmentCanOnlyAddToOwnPoints() {
        User otherEstablishment = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.ESTABLISHMENT)
                .build();
        testPoint.setEstablishment(otherEstablishment);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.addVolume(testPoint.getId(), 100, testEstablishment, "127.0.0.1", "test-agent"));

        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    @Test
    void removeVolume_EstablishmentCanOnlyRemoveFromOwnPoints() {
        User otherEstablishment = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.ESTABLISHMENT)
                .build();
        testPoint.setEstablishment(otherEstablishment);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.removeVolume(testPoint.getId(), 100, testEstablishment, "127.0.0.1", "test-agent"));

        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    // ===== INACTIVATE/ACTIVATE POINT TESTS =====

    @Test
    void inactivatePoint_EstablishmentOwnPoint_Success() {
        // Dado: ponto ACTIVE do estabelecimento
        testPoint.setStatus(CollectionPoint.PointStatus.ACTIVE);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any(CollectionPoint.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(auditLogService.logUpdate(any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(null);

        // Quando: inativar ponto
        CollectionPointDTO result = pointService.inactivatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent");

        // Então: status deve ser INACTIVE
        assertEquals(CollectionPoint.PointStatus.INACTIVE, result.getStatus());
        verify(pointRepository).save(argThat(p -> p.getStatus() == CollectionPoint.PointStatus.INACTIVE));
        verify(auditLogService).logUpdate(eq("CollectionPoint"), eq(testPoint.getId().toString()), any(), any(), eq("127.0.0.1"), eq("test-agent"), eq("inactivate"), eq(testEstablishment.getId().toString()), isNull());
    }

    @Test
    void inactivatePoint_EstablishmentOtherPoint_ThrowsException() {
        // Dado: ponto de outro estabelecimento
        User otherEstablishment = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.ESTABLISHMENT)
                .build();
        testPoint.setEstablishment(otherEstablishment);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: estabelecimento tentar inativar
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.inactivatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar POINT_NOT_OWNED
        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    @Test
    void inactivatePoint_AlreadyInactive_ThrowsException() {
        // Dado: ponto já INACTIVE
        testPoint.setStatus(CollectionPoint.PointStatus.INACTIVE);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: tentar inativar novamente
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.inactivatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar POINT_ALREADY_INACTIVE
        assertEquals("POINT_ALREADY_INACTIVE", exception.getErrorCode());
    }

    @Test
    void activatePoint_EstablishmentOwnPoint_Success() {
        // Dado: ponto INACTIVE do estabelecimento
        testPoint.setStatus(CollectionPoint.PointStatus.INACTIVE);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any(CollectionPoint.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(auditLogService.logUpdate(any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(null);

        // Quando: reativar ponto
        CollectionPointDTO result = pointService.activatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent");

        // Então: status deve ser ACTIVE
        assertEquals(CollectionPoint.PointStatus.ACTIVE, result.getStatus());
        verify(pointRepository).save(argThat(p -> p.getStatus() == CollectionPoint.PointStatus.ACTIVE));
        verify(auditLogService).logUpdate(eq("CollectionPoint"), eq(testPoint.getId().toString()), any(), any(), eq("127.0.0.1"), eq("test-agent"), eq("activate"), eq(testEstablishment.getId().toString()), isNull());
    }

    @Test
    void activatePoint_EstablishmentOtherPoint_ThrowsException() {
        // Dado: ponto de outro estabelecimento
        User otherEstablishment = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.ESTABLISHMENT)
                .build();
        testPoint.setEstablishment(otherEstablishment);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: estabelecimento tentar reativar
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.activatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar POINT_NOT_OWNED
        assertEquals("POINT_NOT_OWNED", exception.getErrorCode());
    }

    @Test
    void activatePoint_NotInactive_ThrowsException() {
        // Dado: ponto ACTIVE (não INACTIVE)
        testPoint.setStatus(CollectionPoint.PointStatus.ACTIVE);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));

        // Quando: tentar reativar ponto já ativo
        BusinessException exception = assertThrows(BusinessException.class,
                () -> pointService.activatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar POINT_NOT_INACTIVE
        assertEquals("POINT_NOT_INACTIVE", exception.getErrorCode());
    }

    @Test
    void inactivatePoint_NotFound_ThrowsException() {
        // Dado: ponto não existe
        UUID nonExistentId = UUID.randomUUID();
        when(pointRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        // Quando: tentar inativar
        ResourceNotFoundException exception = assertThrows(ResourceNotFoundException.class,
                () -> pointService.inactivatePoint(nonExistentId, testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar ResourceNotFoundException
        assertTrue(exception.getMessage().contains("Ponto de coleta não encontrado"));
    }

    @Test
    void activatePoint_NotFound_ThrowsException() {
        // Dado: ponto não existe
        UUID nonExistentId = UUID.randomUUID();
        when(pointRepository.findById(nonExistentId)).thenReturn(Optional.empty());

        // Quando: tentar reativar
        ResourceNotFoundException exception = assertThrows(ResourceNotFoundException.class,
                () -> pointService.activatePoint(nonExistentId, testEstablishment, "127.0.0.1", "test-agent"));

        // Então: deve lançar ResourceNotFoundException
        assertTrue(exception.getMessage().contains("Ponto de coleta não encontrado"));
    }

    @Test
    void inactivatePoint_PreservesVolumeAndCapacity() {
        // Dado: ponto com volume e capacidade
        testPoint.setCurrentVolumeLiters(500);
        testPoint.setCapacityLiters(1000);
        testPoint.setStatus(CollectionPoint.PointStatus.ACTIVE);
        when(pointRepository.findById(testPoint.getId())).thenReturn(Optional.of(testPoint));
        when(pointRepository.save(any(CollectionPoint.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(auditLogService.logUpdate(any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(null);

        // Quando: inativar ponto
        CollectionPointDTO result = pointService.inactivatePoint(testPoint.getId(), testEstablishment, "127.0.0.1", "test-agent");

        // Então: volume e capacidade devem ser preservados
        assertEquals(CollectionPoint.PointStatus.INACTIVE, result.getStatus());
        assertEquals(500, result.getCurrentVolumeLiters());
        assertEquals(1000, result.getCapacityLiters());
    }
}