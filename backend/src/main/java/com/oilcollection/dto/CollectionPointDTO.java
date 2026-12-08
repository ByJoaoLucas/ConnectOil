package com.oilcollection.dto;

import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import jakarta.validation.constraints.*;
import lombok.Data;

import java.math.BigDecimal;
import java.util.UUID;
import java.util.List;

@Data
public class CollectionPointDTO {
    private UUID id;

    @NotBlank(message = "Name is required")
    @Size(max = 150, message = "Name must not exceed 150 characters")
    private String name;

    @Size(max = 1000, message = "Description must not exceed 1000 characters")
    private String description;

    @NotBlank(message = "Address is required")
    @Size(max = 255, message = "Address must not exceed 255 characters")
    private String address;

    @NotBlank(message = "Neighborhood is required")
    @Size(max = 100, message = "Neighborhood must not exceed 100 characters")
    private String neighborhood;

    @NotBlank(message = "City is required")
    @Size(max = 100, message = "City must not exceed 100 characters")
    private String city;

    @NotBlank(message = "State is required")
    @Size(min = 2, max = 2, message = "State must be 2 characters")
    private String state;

    @NotBlank(message = "CEP is required")
    @Pattern(regexp = "^\\d{5}-?\\d{3}$", message = "Invalid ZIP code format")
    private String zipCode;

    @DecimalMin(value = "-90.0", message = "Latitude must be between -90 and 90")
    @DecimalMax(value = "90.0", message = "Latitude must be between -90 and 90")
    private BigDecimal latitude;

    @DecimalMin(value = "-180.0", message = "Longitude must be between -180 and 180")
    @DecimalMax(value = "180.0", message = "Longitude must be between -180 and 180")
    private BigDecimal longitude;

    private Boolean locationConfirmed = false;

    private CollectionPoint.PointStatus status = CollectionPoint.PointStatus.ACTIVE;

    @NotNull(message = "Capacity is required")
    @Min(value = 1, message = "Capacity must be at least 1 liter")
    @Max(value = 100000, message = "Capacity must not exceed 100,000 liters")
    private Integer capacityLiters;

    private Integer currentVolumeLiters = 0;

    // Dynamic volume fields
    private Integer pendingVolumeLiters = 0;
    private Integer totalVolumeLiters = 0;

    @NotBlank(message = "Contact name is required")
    @Size(max = 100, message = "Contact name must not exceed 100 characters")
    private String contactName;

    @NotBlank(message = "Contact phone is required")
    @Pattern(regexp = "^\\+?[1-9]\\d{1,14}$", message = "Invalid phone number format")
    private String contactPhone;

    @Email(message = "Invalid email format")
    private String contactEmail;

    @NotNull(message = "Operating hours is required")
    private String operatingHours;

    @NotNull(message = "Accepted oil types is required")
    private String acceptedOilTypes;

    private UUID collectorId;

    private String collectorName;

    // US02 - Establishment owner of the point
    private UUID establishmentId;

    private String establishmentName;

    private Double distanceKm;

    // US11 - Almost full alert fields
    private Boolean alertAlmostFull;

    private java.time.LocalDateTime alertTriggeredAt;

    /**
     * Validates that operatingHours JSON contains at least one enabled day
     */
    public boolean isOperatingHoursValid() {
        if (operatingHours == null || operatingHours.trim().isEmpty()) {
            return false;
        }
        try {
            var parsed = new com.fasterxml.jackson.databind.ObjectMapper().readTree(operatingHours);
            if (parsed.isObject()) {
                return parsed.fieldNames().hasNext();
            }
        } catch (Exception e) {
            return false;
        }
        return false;
    }

    /**
     * Validates that acceptedOilTypes JSON contains at least one oil type
     */
    public boolean isAcceptedOilTypesValid() {
        if (acceptedOilTypes == null || acceptedOilTypes.trim().isEmpty()) {
            return false;
        }
        try {
            var parsed = new com.fasterxml.jackson.databind.ObjectMapper().readTree(acceptedOilTypes);
            if (parsed.isArray()) {
                return parsed.size() > 0;
            }
        } catch (Exception e) {
            return false;
        }
        return false;
    }

    public static CollectionPointDTO fromEntity(CollectionPoint point) {
        CollectionPointDTO dto = new CollectionPointDTO();
        dto.setId(point.getId());
        dto.setName(point.getName());
        dto.setDescription(point.getDescription());
        dto.setAddress(point.getAddress());
        dto.setNeighborhood(point.getNeighborhood());
        dto.setCity(point.getCity());
        dto.setState(point.getState());
        dto.setZipCode(point.getZipCode());
        dto.setLatitude(point.getLatitude());
        dto.setLongitude(point.getLongitude());
        dto.setStatus(point.getStatus());
        dto.setCapacityLiters(point.getCapacityLiters());
        dto.setCurrentVolumeLiters(point.getCurrentVolumeLiters());
        dto.setContactName(point.getContactName());
        dto.setContactPhone(point.getContactPhone());
        dto.setContactEmail(point.getContactEmail());
        dto.setOperatingHours(point.getOperatingHours());
        dto.setAcceptedOilTypes(point.getAcceptedOilTypes());
        if (point.getCollector() != null) {
            dto.setCollectorId(point.getCollector().getId());
            dto.setCollectorName(point.getCollector().getName());
        }
        if (point.getEstablishment() != null) {
            dto.setEstablishmentId(point.getEstablishment().getId());
            dto.setEstablishmentName(point.getEstablishment().getName());
        }
        // US11 - Almost full alert fields
        dto.setAlertAlmostFull(point.getAlertAlmostFull());
        dto.setAlertTriggeredAt(point.getAlertTriggeredAt());
        return dto;
    }

    /**
     * Creates DTO from entity with dynamic volume calculation
     */
    public static CollectionPointDTO fromEntityWithVolumes(CollectionPoint point, Integer pendingVolumeLiters) {
        CollectionPointDTO dto = fromEntity(point);
        dto.setPendingVolumeLiters(pendingVolumeLiters);
        dto.setTotalVolumeLiters(point.getCurrentVolumeLiters() + pendingVolumeLiters);
        return dto;
    }

    public Double getFillPercentage() {
        if (capacityLiters == null || capacityLiters == 0) return 0.0;
        // Use totalVolumeLiters (completed + pending) for dynamic capacity bar
        return (totalVolumeLiters.doubleValue() / capacityLiters.doubleValue()) * 100;
    }

    public Double getCurrentFillPercentage() {
        if (capacityLiters == null || capacityLiters == 0) return 0.0;
        return (currentVolumeLiters.doubleValue() / capacityLiters.doubleValue()) * 100;
    }

    public Double getPendingFillPercentage() {
        if (capacityLiters == null || capacityLiters == 0) return 0.0;
        return (pendingVolumeLiters.doubleValue() / capacityLiters.doubleValue()) * 100;
    }
}