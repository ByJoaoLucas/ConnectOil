package com.oilcollection.service;

import com.oilcollection.dto.CollectionPointDTO;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CollectionPointServiceNearbyTest {
    @Mock private CollectionPointRepository pointRepository;
    @Mock private UserRepository userRepository;
    @Mock private AuditLogService auditLogService;
    @Mock private CollectionProximityService proximityService;

    @InjectMocks
    private CollectionPointService pointService;

    @Test
    void includesPointsAtFiftyKilometersExcludesPointsOutsideAndSortsByDistance() {
        User collector = User.builder()
                .id(UUID.randomUUID())
                .role(User.UserRole.COLLECTOR)
                .build();
        CollectionPoint nearer = point("Near", 1);
        CollectionPoint atLimit = point("At limit", 2);
        CollectionPoint outside = point("Outside", 3);

        when(userRepository.findById(collector.getId())).thenReturn(Optional.of(collector));
        when(pointRepository.findByStatusAndEstablishmentIsNotNull(CollectionPoint.PointStatus.ACTIVE))
                .thenReturn(List.of(atLimit, outside, nearer));
        when(proximityService.distanceFromCollector(collector, nearer)).thenReturn(2.5);
        when(proximityService.distanceFromCollector(collector, atLimit)).thenReturn(50.0);
        when(proximityService.distanceFromCollector(collector, outside)).thenReturn(50.1);

        List<CollectionPointDTO> results = pointService.getNearbyActivePoints(collector);

        assertEquals(List.of("Near", "At limit"), results.stream().map(CollectionPointDTO::getName).toList());
        assertEquals(2.5, results.get(0).getDistanceKm());
        assertEquals(50.0, results.get(1).getDistanceKm());
    }

    private static CollectionPoint point(String name, int establishmentNumber) {
        User establishment = User.builder()
                .id(UUID.randomUUID())
                .name("Establishment " + establishmentNumber)
                .build();
        return CollectionPoint.builder()
                .id(UUID.randomUUID())
                .name(name)
                .address("Street " + establishmentNumber)
                .city("João Pessoa")
                .state("PB")
                .establishment(establishment)
                .status(CollectionPoint.PointStatus.ACTIVE)
                .currentVolumeLiters(0)
                .build();
    }
}
