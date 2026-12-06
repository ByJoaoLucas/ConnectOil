package com.oilcollection.service;

import com.oilcollection.exception.BusinessException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CollectionProximityServiceTest {
    @Mock private GoogleMapsGeocodingService geocodingService;
    @Mock private UserRepository userRepository;
    @Mock private CollectionPointRepository pointRepository;

    @InjectMocks
    private CollectionProximityService proximityService;

    @Test
    void acceptsPointExactlyAtFiftyKilometers() {
        double longitude = Math.toDegrees(CollectionProximityService.MAX_DISTANCE_KM / 6371.0088);
        GeoCoordinate origin = new GeoCoordinate(BigDecimal.ZERO, BigDecimal.ZERO);
        GeoCoordinate destination = new GeoCoordinate(BigDecimal.ZERO, BigDecimal.valueOf(longitude));

        assertEquals(50.0, CollectionProximityService.distanceKm(origin, destination), 0.000001);
        User collector = User.builder()
                .role(User.UserRole.COLLECTOR)
                .baseLocationLatitude(origin.latitude())
                .baseLocationLongitude(origin.longitude())
                .build();
        CollectionPoint point = CollectionPoint.builder()
                .latitude(destination.latitude())
                .longitude(destination.longitude())
                .locationVerified(true)
                .build();
        assertEquals(50.0, proximityService.ensureWithinRange(collector, point), 0.000001);
    }

    @Test
    void rejectsPointOutsideFiftyKilometers() {
        User collector = User.builder()
                .id(java.util.UUID.randomUUID())
                .role(User.UserRole.COLLECTOR)
                .baseLocationLatitude(BigDecimal.ZERO)
                .baseLocationLongitude(BigDecimal.ZERO)
                .build();
        CollectionPoint point = CollectionPoint.builder()
                .latitude(BigDecimal.ZERO)
                .longitude(BigDecimal.valueOf(1))
                .locationVerified(true)
                .build();

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> proximityService.ensureWithinRange(collector, point)
        );

        assertEquals("COLLECTION_POINT_OUTSIDE_RADIUS", exception.getErrorCode());
    }

    @Test
    void geocodesAndPersistsMissingCoordinatesBeforeCheckingRange() {
        User collector = User.builder()
                .id(java.util.UUID.randomUUID())
                .role(User.UserRole.COLLECTOR)
                .baseLocationAddress("Rua Base, 1")
                .baseLocationCity("João Pessoa")
                .baseLocationState("PB")
                .build();
        CollectionPoint point = CollectionPoint.builder()
                .address("Rua do Ponto, 2")
                .city("João Pessoa")
                .state("PB")
                .latitude(BigDecimal.valueOf(20))
                .longitude(BigDecimal.valueOf(20))
                .build();
        GeoCoordinate origin = new GeoCoordinate(BigDecimal.valueOf(-7.1), BigDecimal.valueOf(-34.8));
        GeoCoordinate destination = new GeoCoordinate(BigDecimal.valueOf(-7.2), BigDecimal.valueOf(-34.8));
        when(geocodingService.geocode("Rua Base, 1", "João Pessoa", "PB", null, "Brasil")).thenReturn(origin);
        when(geocodingService.geocode("Rua do Ponto, 2", null, "João Pessoa", "PB", null, "Brasil"))
                .thenReturn(destination);

        proximityService.ensureWithinRange(collector, point);

        assertEquals(origin.latitude(), collector.getBaseLocationLatitude());
        assertEquals(destination.latitude(), point.getLatitude());
        assertTrue(point.isLocationVerified());
        verify(userRepository).save(collector);
        verify(pointRepository).save(point);
    }

    @Test
    void blocksCollectorWithoutBaseAddress() {
        User collector = User.builder().role(User.UserRole.COLLECTOR).build();
        CollectionPoint point = CollectionPoint.builder()
                .latitude(BigDecimal.ZERO)
                .longitude(BigDecimal.ZERO)
                .build();

        BusinessException exception = assertThrows(
                BusinessException.class,
                () -> proximityService.ensureWithinRange(collector, point)
        );

        assertEquals("COLLECTOR_LOCATION_REQUIRED", exception.getErrorCode());
    }
}
