package com.oilcollection.security;

import com.oilcollection.controller.CollectionPointController;
import com.oilcollection.controller.CollectionRecordController;
import com.oilcollection.controller.CollectionScheduleController;
import com.oilcollection.controller.CollectorCoverageController;
import com.oilcollection.controller.ExchangeItemController;
import com.oilcollection.controller.IncidentController;
import com.oilcollection.controller.SystemConfigController;
import com.oilcollection.controller.UserController;
import com.oilcollection.dto.CollectionScheduleDTO;
import com.oilcollection.dto.ProfileUpdateDTO;
import com.oilcollection.dto.UserDTO;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.service.CollectionPointService;
import com.oilcollection.service.CollectionRecordService;
import com.oilcollection.service.CollectionScheduleService;
import com.oilcollection.service.CollectorCoverageService;
import com.oilcollection.service.ExchangeItemService;
import com.oilcollection.service.IncidentService;
import com.oilcollection.service.SystemConfigService;
import com.oilcollection.service.UserService;
import org.junit.jupiter.api.Test;
import org.mockito.Answers;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.test.context.support.WithSecurityContext;
import org.springframework.security.test.context.support.WithSecurityContextFactory;
import org.springframework.data.jpa.mapping.JpaMetamodelMappingContext;
import org.springframework.test.web.servlet.MockMvc;

import java.lang.annotation.Retention;
import java.lang.annotation.Target;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static java.lang.annotation.ElementType.METHOD;
import static java.lang.annotation.RetentionPolicy.RUNTIME;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {
        CollectionPointController.class,
        CollectionScheduleController.class,
        CollectionRecordController.class,
        IncidentController.class,
        ExchangeItemController.class,
        SystemConfigController.class,
        CollectorCoverageController.class,
        UserController.class
})
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class EndpointAuthorizationTest {

    private static final UUID TEST_USER_ID = UUID.fromString("6b76fbad-4cea-4fc6-9aa3-f58446c2a853");

    @Retention(RUNTIME)
    @Target(METHOD)
    @WithSecurityContext(factory = MockOilUserSecurityContextFactory.class)
    public @interface WithMockOilUser {
        User.UserRole role();
    }

    public static class MockOilUserSecurityContextFactory
            implements WithSecurityContextFactory<WithMockOilUser> {
        @Override
        public SecurityContext createSecurityContext(WithMockOilUser annotation) {
            User user = mockUser(annotation.role());
            SecurityContext context = SecurityContextHolder.createEmptyContext();
            context.setAuthentication(new UsernamePasswordAuthenticationToken(
                    user, null, List.of(new SimpleGrantedAuthority("ROLE_" + annotation.role().name()))));
            return context;
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private JpaMetamodelMappingContext jpaMetamodelMappingContext;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @MockBean
    private UserDetailsService userDetailsService;

    @MockBean
    private CollectionPointRepository collectionPointRepository;

    @MockBean
    private CollectionPointService collectionPointService;

    @MockBean
    private CollectionScheduleService collectionScheduleService;

    @MockBean
    private CollectionRecordService collectionRecordService;

    @MockBean
    private IncidentService incidentService;

    @MockBean
    private ExchangeItemService exchangeItemService;

    @MockBean
    private SystemConfigService systemConfigService;

    @MockBean
    private CollectorCoverageService collectorCoverageService;

    @MockBean
    private UserService userService;

    private static User mockUser(User.UserRole role) {
        return mock(User.class, invocation -> switch (invocation.getMethod().getName()) {
            case "getId" -> TEST_USER_ID;
            case "getRole" -> role;
            case "getUsername" -> "test@example.com";
            case "getAuthorities" -> List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
            default -> Answers.RETURNS_DEFAULTS.answer(invocation);
        });
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanCreateCollectionPoint() throws Exception {
        String body = """
                {
                  "name": "Ponto Teste",
                  "address": "Rua Teste, 123",
                  "neighborhood": "Centro",
                  "city": "São Paulo",
                  "state": "SP",
                  "zipCode": "01000-000",
                  "capacityLiters": 1000,
                  "contactName": "Contato Teste",
                  "contactPhone": "11999999999",
                  "operatingHours": "{}",
                  "acceptedOilTypes": "[]"
                }
                """;

        mockMvc.perform(post("/api/collection-points")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanUpdateOwnCollectionPoint() throws Exception {
        String body = """
                {
                  "name": "Ponto Atualizado",
                  "address": "Rua Teste, 123",
                  "neighborhood": "Centro",
                  "city": "São Paulo",
                  "state": "SP",
                  "zipCode": "01000-000",
                  "capacityLiters": 1000,
                  "contactName": "Contato Teste",
                  "contactPhone": "11999999999",
                  "operatingHours": "{}",
                  "acceptedOilTypes": "[]"
                }
                """;

        mockMvc.perform(put("/api/collection-points/{id}", UUID.randomUUID())
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetMyPoints() throws Exception {
        mockMvc.perform(get("/api/collection-points/my-points"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanCreateSchedule() throws Exception {
        String body = """
                {
                  "collectionPointId": "%s",
                  "scheduledDate": "%s",
                  "startTime": "10:00:00",
                  "estimatedVolumeLiters": 100,
                  "saleType": "SALE"
                }
                """.formatted(UUID.randomUUID(), LocalDate.now().plusDays(1));

        mockMvc.perform(post("/api/schedules")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ADMIN)
    void adminCanCreateScheduleWithCollectorId() throws Exception {
        UUID pointId = UUID.randomUUID();
        UUID collectorId = UUID.randomUUID();
        String body = """
                {
                  "collectionPointId": "%s",
                  "collectorId": "%s",
                  "scheduledDate": "%s",
                  "startTime": "10:00:00",
                  "estimatedVolumeLiters": 100,
                  "saleType": "SALE"
                }
                """.formatted(pointId, collectorId, LocalDate.now().plusDays(1));

        when(collectionScheduleService.createSchedule(any(), any(), anyString(), anyString()))
                .thenReturn(mock(CollectionScheduleDTO.class));

        mockMvc.perform(post("/api/schedules")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ADMIN)
    void adminCannotCreateCollectionRecord() throws Exception {
        String body = """
                {
                  "collectionPointId": "%s",
                  "collectorId": "%s",
                  "collectionDate": "2025-12-31T10:00:00",
                  "volumeCollectedLiters": 100
                }
                """.formatted(UUID.randomUUID(), UUID.randomUUID());

        mockMvc.perform(post("/api/records")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanCancelScheduleWithTwoHours() throws Exception {
        String body = "reason=Emergência";
        mockMvc.perform(put("/api/schedules/{id}/cancel", UUID.randomUUID())
                        .param("reason", "Emergência"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetMySchedules() throws Exception {
        mockMvc.perform(get("/api/schedules/my-schedules"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetMySchedulesList() throws Exception {
        mockMvc.perform(get("/api/schedules/my-schedules/list"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanConfirmCollection() throws Exception {
        mockMvc.perform(put("/api/records/{id}/confirm", UUID.randomUUID())
                        .param("confirmationCode", "123456"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetCollectionCertificate() throws Exception {
        mockMvc.perform(get("/api/records/{id}/certificate", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanCreateIncident() throws Exception {
        String body = """
                {
                  "collectionPointId":"%s",
                  "reporterId":"%s",
                  "incidentType":"SPILL",
                  "severity":"HIGH"
                }
                """.formatted(UUID.randomUUID(), UUID.randomUUID());

        mockMvc.perform(post("/api/incidents")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());
    }

    // US03 - Establishment can access schedule GET endpoints (filtered by ownership)
    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetAllSchedules() throws Exception {
        mockMvc.perform(get("/api/schedules"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetAllSchedulesList() throws Exception {
        mockMvc.perform(get("/api/schedules/list"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetScheduleById() throws Exception {
        CollectionScheduleDTO schedule = mock(CollectionScheduleDTO.class, invocation ->
                "getCollectionPointEstablishmentId".equals(invocation.getMethod().getName())
                        ? TEST_USER_ID
                        : null);
        when(collectionScheduleService.getScheduleById(any()))
                .thenReturn(schedule);

        mockMvc.perform(get("/api/schedules/{id}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetSchedulesByPoint() throws Exception {
        User establishment = mockUser(User.UserRole.ESTABLISHMENT);
        CollectionPoint point = mock(CollectionPoint.class, invocation ->
                "getEstablishment".equals(invocation.getMethod().getName())
                        ? establishment
                        : null);
        when(collectionPointRepository.findById(any()))
                .thenReturn(Optional.of(point));

        mockMvc.perform(get("/api/schedules/point/{pointId}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ADMIN)
    void adminCanGetRecordsByPoint() throws Exception {
        mockMvc.perform(get("/api/records/point/{pointId}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetRecordsForOwnPoint() throws Exception {
        User establishment = mockUser(User.UserRole.ESTABLISHMENT);
        CollectionPoint point = mock(CollectionPoint.class, invocation ->
                "getEstablishment".equals(invocation.getMethod().getName())
                        ? establishment
                        : null);
        when(collectionPointRepository.findById(any()))
                .thenReturn(Optional.of(point));

        mockMvc.perform(get("/api/records/point/{pointId}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCannotGetRecordsForAnotherEstablishmentsPoint() throws Exception {
        User anotherEstablishment = mockUser(User.UserRole.ESTABLISHMENT);
        when(anotherEstablishment.getId()).thenReturn(UUID.randomUUID());
        CollectionPoint point = mock(CollectionPoint.class, invocation ->
                "getEstablishment".equals(invocation.getMethod().getName())
                        ? anotherEstablishment
                        : null);
        when(collectionPointRepository.findById(any()))
                .thenReturn(Optional.of(point));

        mockMvc.perform(get("/api/records/point/{pointId}", UUID.randomUUID()))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.ESTABLISHMENT)
    void establishmentCanGetSchedulesByDate() throws Exception {
        mockMvc.perform(get("/api/schedules/date/{date}", "2025-12-31"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCanGetExchangeItemsBySchedule() throws Exception {
        mockMvc.perform(get("/api/exchange-items/schedule/{scheduleId}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCanGetBaseOilPrice() throws Exception {
        when(systemConfigService.getBaseOilPricePerLiter()).thenReturn(BigDecimal.valueOf(5));

        mockMvc.perform(get("/api/system-config/price/base-oil"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCanGetCollectorCoverage() throws Exception {
        mockMvc.perform(get("/api/collector-coverage/{id}", UUID.randomUUID()))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCanCancelScheduleAnytime() throws Exception {
        mockMvc.perform(put("/api/schedules/{id}/cancel", UUID.randomUUID())
                        .param("reason", "Imprevisto"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCanUpdateOwnProfile() throws Exception {
        when(userService.updateOwnProfile(
                any(ProfileUpdateDTO.class), any(User.class), any(), any()
        )).thenReturn(new UserDTO());

        String body = """
                {
                  "name": "Coletor Teste",
                  "email": "collector@example.com",
                  "baseLocationAddress": "Rua Teste, 123",
                  "baseLocationCity": "João Pessoa",
                  "baseLocationState": "PB"
                }
                """;

        mockMvc.perform(put("/api/users/me")
                        .contentType("application/json")
                        .content(body))
                .andExpect(status().isOk());

        verify(userService).updateOwnProfile(
                any(ProfileUpdateDTO.class), any(User.class), any(), any()
        );
    }

    @Test
    @WithMockOilUser(role = User.UserRole.COLLECTOR)
    void collectorCannotAccessAdminUserList() throws Exception {
        mockMvc.perform(get("/api/users/list"))
                .andExpect(status().isForbidden());
    }
}
