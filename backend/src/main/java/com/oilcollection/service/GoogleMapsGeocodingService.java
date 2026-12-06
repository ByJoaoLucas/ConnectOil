package com.oilcollection.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.oilcollection.exception.BusinessException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.client.RestTemplateBuilder;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Duration;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@Slf4j
public class GoogleMapsGeocodingService {
    private final RestTemplate restTemplate;
    private final String apiKey;

    public GoogleMapsGeocodingService(
            RestTemplateBuilder restTemplateBuilder,
            @Value("${app.google-maps.api-key:}") String apiKey) {
        this.restTemplate = restTemplateBuilder
                .setConnectTimeout(Duration.ofSeconds(3))
                .setReadTimeout(Duration.ofSeconds(5))
                .build();
        this.apiKey = apiKey;
    }

    public GeoCoordinate geocode(String... addressParts) {
        GeocodingResult result = geocodeWithPrecision(addressParts);
        if (!result.precise()) {
            throw new BusinessException(
                    "O endereço não pôde ser localizado com precisão suficiente. Informe um endereço mais completo.",
                    "LOCATION_NOT_PRECISE"
            );
        }
        return result.coordinate();
    }

    public GeocodingResult geocodeWithPrecision(String... addressParts) {
        String address = Stream.of(addressParts)
                .filter(part -> part != null && !part.isBlank())
                .map(String::trim)
                .collect(Collectors.joining(", "));
        if (address.isBlank()) {
            throw new BusinessException("Informe um endereço completo para validar a localização", "LOCATION_REQUIRED");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new BusinessException("A geocodificação está indisponível. Configure a chave da API do Google Maps.", "GOOGLE_MAPS_NOT_CONFIGURED");
        }

        var uri = UriComponentsBuilder
                .fromUriString("https://geocode.googleapis.com/v4/geocode/address/{address}")
                .encode()
                .buildAndExpand(address)
                .toUri();

        final JsonNode response;
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.set("X-Goog-Api-Key", apiKey);
            ResponseEntity<JsonNode> result = restTemplate.exchange(
                    uri, HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class
            );
            response = result.getBody();
        } catch (RestClientException exception) {
            log.warn("Falha ao consultar o serviço de geocodificação do Google Maps");
            throw new BusinessException("Não foi possível validar o endereço agora. Tente novamente.", exception);
        }

        JsonNode results = response == null ? null : response.path("results");
        if (results == null || !results.isArray() || results.isEmpty()) {
            throw new BusinessException(
                    "O endereço informado não foi encontrado. Confira e corrija os dados.",
                    "ADDRESS_NOT_FOUND"
            );
        }

        JsonNode firstResult = results.path(0);
        JsonNode location = firstResult.path("location");
        if (!location.path("latitude").isNumber() || !location.path("longitude").isNumber()) {
            throw new BusinessException("O Google Maps não retornou coordenadas válidas para o endereço.", "GEOCODING_FAILED");
        }
        String granularity = firstResult.path("granularity").asText();
        return new GeocodingResult(
                new GeoCoordinate(
                        location.path("latitude").decimalValue(),
                        location.path("longitude").decimalValue()
                ),
                granularity,
                firstResult.path("formattedAddress").asText(""),
                "ROOFTOP".equals(granularity) || "RANGE_INTERPOLATED".equals(granularity)
        );
    }
}
