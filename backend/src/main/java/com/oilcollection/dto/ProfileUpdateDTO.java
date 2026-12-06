package com.oilcollection.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class ProfileUpdateDTO {
    @NotBlank
    @Size(min = 2, max = 100)
    private String name;

    @NotBlank
    @Email
    private String email;

    private String phoneNumber;

    @Size(max = 255)
    private String baseLocationAddress;

    @Size(max = 100)
    private String baseLocationCity;

    @Size(min = 2, max = 2)
    private String baseLocationState;

    @Size(max = 10)
    private String baseLocationZipCode;

    @DecimalMin("-90.0")
    @DecimalMax("90.0")
    private BigDecimal confirmedBaseLocationLatitude;

    @DecimalMin("-180.0")
    @DecimalMax("180.0")
    private BigDecimal confirmedBaseLocationLongitude;

    private Boolean baseLocationConfirmed = false;
}
