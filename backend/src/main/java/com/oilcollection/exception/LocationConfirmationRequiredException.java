package com.oilcollection.exception;

import com.oilcollection.service.GeocodingResult;
import lombok.Getter;

import java.math.BigDecimal;

@Getter
public class LocationConfirmationRequiredException extends RuntimeException {
    private final BigDecimal latitude;
    private final BigDecimal longitude;
    private final String granularity;
    private final String formattedAddress;

    public LocationConfirmationRequiredException(GeocodingResult result) {
        super("Confirme no mapa a localização-base sugerida para continuar o cadastro.");
        this.latitude = result.coordinate().latitude();
        this.longitude = result.coordinate().longitude();
        this.granularity = result.granularity();
        this.formattedAddress = result.formattedAddress();
    }
}
