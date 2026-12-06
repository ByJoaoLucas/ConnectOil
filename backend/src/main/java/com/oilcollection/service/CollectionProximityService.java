package com.oilcollection.service;

import com.oilcollection.exception.BusinessException;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class CollectionProximityService {
    public static final double MAX_DISTANCE_KM = 50.0;
    private static final double EARTH_RADIUS_KM = 6371.0088;

    private final GoogleMapsGeocodingService geocodingService;
    private final UserRepository userRepository;
    private final CollectionPointRepository pointRepository;

    public double ensureWithinRange(User collector, CollectionPoint point) {
        double distanceKm = distanceFromCollector(collector, point);
        if (distanceKm > MAX_DISTANCE_KM + 1.0e-9) {
            throw new BusinessException(
                    "Este estabelecimento está fora do raio permitido de 50 km da sua localização-base.",
                    "COLLECTION_POINT_OUTSIDE_RADIUS"
            );
        }
        return distanceKm;
    }

    public double distanceFromCollector(User collector, CollectionPoint point) {
        GeoCoordinate origin = resolveOrigin(collector);
        GeoCoordinate destination = resolveDestination(point);
        return distanceKm(origin, destination);
    }

    public static double distanceKm(GeoCoordinate origin, GeoCoordinate destination) {
        double originLatitude = Math.toRadians(origin.latitude().doubleValue());
        double destinationLatitude = Math.toRadians(destination.latitude().doubleValue());
        double latitudeDelta = destinationLatitude - originLatitude;
        double longitudeDelta = Math.toRadians(
                destination.longitude().doubleValue() - origin.longitude().doubleValue()
        );

        double haversine = Math.pow(Math.sin(latitudeDelta / 2), 2)
                + Math.cos(originLatitude) * Math.cos(destinationLatitude)
                * Math.pow(Math.sin(longitudeDelta / 2), 2);
        return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1.0, haversine)));
    }

    private GeoCoordinate resolveOrigin(User collector) {
        if (collector.getBaseLocationLatitude() != null && collector.getBaseLocationLongitude() != null) {
            return new GeoCoordinate(collector.getBaseLocationLatitude(), collector.getBaseLocationLongitude());
        }
        if (collector.getBaseLocationAddress() == null || collector.getBaseLocationAddress().isBlank()) {
            throw new BusinessException(
                    "Cadastre sua localização-base no perfil antes de aceitar ou realizar coletas.",
                    "COLLECTOR_LOCATION_REQUIRED"
            );
        }

        GeoCoordinate coordinate = geocodingService.geocode(
                collector.getBaseLocationAddress(),
                collector.getBaseLocationCity(),
                collector.getBaseLocationState(),
                collector.getBaseLocationZipCode(),
                "Brasil"
        );
        collector.setBaseLocationLatitude(coordinate.latitude());
        collector.setBaseLocationLongitude(coordinate.longitude());
        userRepository.save(collector);
        return coordinate;
    }

    private GeoCoordinate resolveDestination(CollectionPoint point) {
        BigDecimal latitude = point.getLatitude();
        BigDecimal longitude = point.getLongitude();
        if (point.isLocationVerified() && latitude != null && longitude != null) {
            return new GeoCoordinate(latitude, longitude);
        }

        GeoCoordinate coordinate = geocodingService.geocode(
                point.getAddress(),
                point.getNeighborhood(),
                point.getCity(),
                point.getState(),
                point.getZipCode(),
                "Brasil"
        );
        point.setLatitude(coordinate.latitude());
        point.setLongitude(coordinate.longitude());
        point.setLocationVerified(true);
        pointRepository.save(point);
        return coordinate;
    }
}
