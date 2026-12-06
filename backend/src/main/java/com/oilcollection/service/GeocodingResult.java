package com.oilcollection.service;

public record GeocodingResult(
        GeoCoordinate coordinate,
        String granularity,
        String formattedAddress,
        boolean precise
) {
}
