package com.oilcollection.dto;

import com.oilcollection.model.User;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import lombok.Data;

import java.math.BigDecimal;

@Data
public class UserDTO {
    private java.util.UUID id;

    @NotBlank(message = "Name is required")
    @Size(min = 2, max = 100, message = "Name must be between 2 and 100 characters")
    private String name;

    @NotBlank(message = "Email is required")
    @Email(message = "Invalid email format")
    private String email;

    @Size(min = 8, message = "Password must be at least 8 characters")
    private String password;

    @Pattern(regexp = "^\\d{11}$", message = "CPF must contain exactly 11 digits")
    private String cpf;

    @Pattern(regexp = "^[A-Z0-9]{12}[0-9]{2}$", message = "CNPJ must contain 12 alphanumeric characters followed by 2 digits")
    private String cnpj;

    @Pattern(regexp = "^\\+?[1-9]\\d{1,14}$", message = "Invalid phone number format")
    private String phoneNumber;

    private String establishmentName;

    private String establishmentAddress;

    private String establishmentCity;

    private String establishmentState;

    private String establishmentZipCode;

    private String baseLocationAddress;

    private String baseLocationCity;

    private String baseLocationState;

    private String baseLocationZipCode;

    private BigDecimal baseLocationLatitude;

    private BigDecimal baseLocationLongitude;

    @DecimalMin(value = "-90.0")
    @DecimalMax(value = "90.0")
    private BigDecimal confirmedBaseLocationLatitude;

    @DecimalMin(value = "-180.0")
    @DecimalMax(value = "180.0")
    private BigDecimal confirmedBaseLocationLongitude;

    private Boolean baseLocationConfirmed = false;

    private User.UserRole role = User.UserRole.COLLECTOR;

    private Boolean isActive = true;

    public static UserDTO fromEntity(User user) {
        UserDTO dto = new UserDTO();
        dto.setId(user.getId());
        dto.setName(user.getName());
        dto.setEmail(user.getEmail());
        dto.setCpf(user.getCpf());
        dto.setCnpj(user.getCnpj());
        dto.setPhoneNumber(user.getPhoneNumber());
        dto.setEstablishmentName(user.getEstablishmentName());
        dto.setEstablishmentAddress(user.getEstablishmentAddress());
        dto.setEstablishmentCity(user.getEstablishmentCity());
        dto.setEstablishmentState(user.getEstablishmentState());
        dto.setEstablishmentZipCode(user.getEstablishmentZipCode());
        dto.setBaseLocationAddress(user.getBaseLocationAddress());
        dto.setBaseLocationCity(user.getBaseLocationCity());
        dto.setBaseLocationState(user.getBaseLocationState());
        dto.setBaseLocationZipCode(user.getBaseLocationZipCode());
        dto.setBaseLocationLatitude(user.getBaseLocationLatitude());
        dto.setBaseLocationLongitude(user.getBaseLocationLongitude());
        dto.setRole(user.getRole());
        dto.setIsActive(user.getIsActive());
        return dto;
    }
}