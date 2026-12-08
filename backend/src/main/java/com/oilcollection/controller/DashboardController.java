package com.oilcollection.controller;

import com.oilcollection.dto.CollectorDashboardStatsDTO;
import com.oilcollection.dto.DashboardStatsDTO;
import com.oilcollection.dto.EstablishmentDashboardStatsDTO;
import com.oilcollection.model.User;
import com.oilcollection.service.DashboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@Tag(name = "Dashboard", description = "Dashboard statistics endpoints")
public class DashboardController {

    private final DashboardService dashboardService;

    @GetMapping("/stats")
    @PreAuthorize("hasAnyRole('ADMIN', 'COLLECTOR', 'ESTABLISHMENT')")
    @Operation(summary = "Get dashboard statistics for current user role")
    public ResponseEntity<DashboardStatsDTO> getDashboardStats(@AuthenticationPrincipal User currentUser) {
        DashboardStatsDTO stats = dashboardService.getDashboardStats(currentUser);
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/collector/stats")
    @PreAuthorize("hasRole('COLLECTOR')")
    @Operation(summary = "Get detailed collector dashboard statistics with month/year filters")
    public ResponseEntity<CollectorDashboardStatsDTO> getCollectorStats(
            @AuthenticationPrincipal User currentUser,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        int m = month != null ? month : LocalDate.now().getMonthValue();
        int y = year != null ? year : LocalDate.now().getYear();
        CollectorDashboardStatsDTO stats = dashboardService.getCollectorDashboardStats(currentUser, m, y);
        return ResponseEntity.ok(stats);
    }

    @GetMapping("/establishment/stats")
    @PreAuthorize("hasRole('ESTABLISHMENT')")
    @Operation(summary = "Get detailed establishment dashboard statistics with month/year filters")
    public ResponseEntity<EstablishmentDashboardStatsDTO> getEstablishmentStats(
            @AuthenticationPrincipal User currentUser,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year) {
        int m = month != null ? month : LocalDate.now().getMonthValue();
        int y = year != null ? year : LocalDate.now().getYear();
        EstablishmentDashboardStatsDTO stats = dashboardService.getEstablishmentDashboardStats(currentUser, m, y);
        return ResponseEntity.ok(stats);
    }
}