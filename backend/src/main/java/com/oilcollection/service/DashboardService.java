package com.oilcollection.service;

import com.oilcollection.dto.CollectorDashboardStatsDTO;
import com.oilcollection.dto.CollectionRecordDTO;
import com.oilcollection.dto.CollectionScheduleDTO;
import com.oilcollection.dto.DashboardStatsDTO;
import com.oilcollection.dto.EstablishmentDashboardStatsDTO;
import com.oilcollection.model.CollectionPoint;
import com.oilcollection.model.CollectionRecord;
import com.oilcollection.model.CollectionSchedule;
import com.oilcollection.model.User;
import com.oilcollection.repository.CollectionPointRepository;
import com.oilcollection.repository.CollectionRecordRepository;
import com.oilcollection.repository.CollectionScheduleRepository;
import com.oilcollection.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class DashboardService {

    private final CollectionPointRepository pointRepository;
    private final CollectionScheduleRepository scheduleRepository;
    private final CollectionRecordRepository recordRepository;
    private final UserRepository userRepository;
    private final CollectionProximityService proximityService;

    private static final String LOG_PREFIX = "[DashboardService]";

    @Transactional(readOnly = true)
    public DashboardStatsDTO getDashboardStats(User currentUser) {
        log.debug("{} Buscando estatísticas do dashboard para usuário: {} (role: {})", LOG_PREFIX, currentUser.getEmail(), currentUser.getRole());
        DashboardStatsDTO stats = switch (currentUser.getRole()) {
            case ADMIN -> getAdminDashboardStats();
            case ESTABLISHMENT -> getEstablishmentDashboardStats(currentUser);
            case COLLECTOR -> getCollectorDashboardStats(currentUser);
            default -> getDefaultDashboardStats();
        };
        log.info("{} Estatísticas do dashboard geradas para usuário: {} (role: {})", LOG_PREFIX, currentUser.getEmail(), currentUser.getRole());
        return stats;
    }

    private DashboardStatsDTO getAdminDashboardStats() {
        log.debug("{} Gerando estatísticas de dashboard para ADMIN", LOG_PREFIX);
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay = today.atTime(23, 59, 59);
        LocalDateTime startOfMonth = today.withDayOfMonth(1).atStartOfDay();

        // Collection Points
        long totalPoints = pointRepository.count();
        long activePoints = pointRepository.countByStatus(CollectionPoint.PointStatus.ACTIVE);
        long fullPoints = pointRepository.countByStatus(CollectionPoint.PointStatus.FULL);
        long pendingApprovalPoints = pointRepository.countByStatus(CollectionPoint.PointStatus.PENDING_APPROVAL);

        // Schedules
        long totalSchedules = scheduleRepository.count();
        long pendingSchedules = scheduleRepository.countByStatus(CollectionSchedule.ScheduleStatus.PENDING);
        long confirmedSchedules = scheduleRepository.countByStatus(CollectionSchedule.ScheduleStatus.CONFIRMED);
        long todaySchedules = scheduleRepository.countByScheduledDate(today);
        long overdueSchedules = scheduleRepository.countOverdueSchedules(today, CollectionSchedule.ScheduleStatus.PENDING);

        // Records
        long totalRecords = recordRepository.count();
        long pendingVerification = recordRepository.countByVerifiedByManagerFalse();
        long monthRecords = recordRepository.countByCollectionDateAfter(startOfMonth);
        BigDecimal totalVolume = recordRepository.getTotalVolumeAllTime();
        BigDecimal monthVolume = recordRepository.getTotalVolumeByPeriod(startOfMonth, LocalDateTime.now());

        // Collectors
        long totalCollectors = userRepository.countByRole(User.UserRole.COLLECTOR);
        long activeCollectors = userRepository.countByRoleAndIsActive(User.UserRole.COLLECTOR, true);

        // Establishments
        long totalEstablishments = userRepository.countByRole(User.UserRole.ESTABLISHMENT);
        long activeEstablishments = userRepository.countByRoleAndIsActive(User.UserRole.ESTABLISHMENT, true);

        // Other user groups
        long totalClients = userRepository.countByRole(User.UserRole.CLIENT);
        long activeClients = userRepository.countByRoleAndIsActive(User.UserRole.CLIENT, true);

        log.debug("{} Dashboard ADMIN - Pontos: total={}, ativos={}, cheios={}, pendentes={}", LOG_PREFIX, totalPoints, activePoints, fullPoints, pendingApprovalPoints);
        log.debug("{} Dashboard ADMIN - Agendamentos: total={}, pendentes={}, confirmados={}, hoje={}, atrasados={}", LOG_PREFIX, totalSchedules, pendingSchedules, confirmedSchedules, todaySchedules, overdueSchedules);
        log.debug("{} Dashboard ADMIN - Registros: total={}, pendentesVerificacao={}, mes={}, volumeTotal={}, volumeMes={}", LOG_PREFIX, totalRecords, pendingVerification, monthRecords, totalVolume, monthVolume);
        log.debug("{} Dashboard ADMIN - Usuários: coletoresTotal={}, coletoresAtivos={}, estabelecimentosTotal={}, estabelecimentosAtivos={}", LOG_PREFIX, totalCollectors, activeCollectors, totalEstablishments, activeEstablishments);

        return DashboardStatsDTO.builder()
                // Points
                .totalPoints(totalPoints)
                .activePoints(activePoints)
                .fullPoints(fullPoints)
                .pendingApprovalPoints(pendingApprovalPoints)
                // Schedules
                .totalSchedules(totalSchedules)
                .pendingSchedules(pendingSchedules)
                .confirmedSchedules(confirmedSchedules)
                .todaySchedules(todaySchedules)
                .overdueSchedules(overdueSchedules)
                // Records
                .totalRecords(totalRecords)
                .pendingVerification(pendingVerification)
                .monthRecords(monthRecords)
                .totalVolume(totalVolume)
                .monthVolume(monthVolume)
                // Users
                .totalCollectors(totalCollectors)
                .activeCollectors(activeCollectors)
                .totalEstablishments(totalEstablishments)
                .activeEstablishments(activeEstablishments)
                .totalClients(totalClients)
                .activeClients(activeClients)
                .build();
    }

    private DashboardStatsDTO getEstablishmentDashboardStats(User establishmentUser) {
        log.debug("{} Gerando estatísticas de dashboard para ESTABELECIMENTO: {}", LOG_PREFIX, establishmentUser.getEmail());
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay = today.atTime(23, 59, 59);
        LocalDateTime startOfMonth = today.withDayOfMonth(1).atStartOfDay();

        // Get collection points for this establishment (by establishment relationship)
        List<CollectionPoint> establishmentPoints = pointRepository.findByEstablishment(establishmentUser);

        // Collection Points
        long totalPoints = establishmentPoints.size();
        long activePoints = establishmentPoints.stream()
                .filter(p -> p.getStatus() == CollectionPoint.PointStatus.ACTIVE)
                .count();
        long fullPoints = establishmentPoints.stream()
                .filter(p -> p.getStatus() == CollectionPoint.PointStatus.FULL)
                .count();

        // Schedules for these points
        List<CollectionSchedule> pointSchedules = scheduleRepository.findByCollectionPointIn(establishmentPoints);
        long totalSchedules = pointSchedules.size();
        long pendingSchedules = pointSchedules.stream()
                .filter(s -> s.getStatus() == CollectionSchedule.ScheduleStatus.PENDING ||
                           s.getStatus() == CollectionSchedule.ScheduleStatus.CONFIRMED)
                .count();
        long todaySchedules = pointSchedules.stream()
                .filter(s -> s.getScheduledDate().equals(today))
                .count();

        // Records for these points
        List<CollectionRecord> pointRecords = recordRepository.findByCollectionPointIn(establishmentPoints);
        long totalRecords = pointRecords.size();
        long monthRecords = pointRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth))
                .count();
        BigDecimal totalVolume = pointRecords.stream()
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal monthVolume = pointRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth))
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long pendingVerification = pointRecords.stream()
                .filter(r -> !r.getVerifiedByManager())
                .count();

        log.debug("{} Dashboard ESTABELECIMENTO - Pontos: total={}, ativos={}, cheios={}", LOG_PREFIX, totalPoints, activePoints, fullPoints);
        log.debug("{} Dashboard ESTABELECIMENTO - Agendamentos: total={}, pendentes={}, hoje={}", LOG_PREFIX, totalSchedules, pendingSchedules, todaySchedules);
        log.debug("{} Dashboard ESTABELECIMENTO - Registros: total={}, pendentesVerificacao={}, mes={}, volumeTotal={}, volumeMes={}", LOG_PREFIX, totalRecords, pendingVerification, monthRecords, totalVolume, monthVolume);

        return DashboardStatsDTO.builder()
                // Points
                .totalPoints(totalPoints)
                .activePoints(activePoints)
                .fullPoints(fullPoints)
                .pendingApprovalPoints(0L)
                // Schedules
                .totalSchedules(totalSchedules)
                .pendingSchedules(pendingSchedules)
                .confirmedSchedules(0L)
                .todaySchedules(todaySchedules)
                .overdueSchedules(0L)
                // Records
                .totalRecords(totalRecords)
                .pendingVerification(pendingVerification)
                .monthRecords(monthRecords)
                .totalVolume(totalVolume)
                .monthVolume(monthVolume)
                // Users
                .totalCollectors(0L)
                .activeCollectors(0L)
                .totalEstablishments(0L)
                .activeEstablishments(0L)
                .totalClients(0L)
                .activeClients(0L)
                .build();
    }

    private DashboardStatsDTO getCollectorDashboardStats(User collectorUser) {
        log.debug("{} Gerando estatísticas de dashboard para COLETOR: {}", LOG_PREFIX, collectorUser.getEmail());
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay = today.atTime(23, 59, 59);
        LocalDateTime startOfMonth = today.withDayOfMonth(1).atStartOfDay();

        // Schedules for this collector
        List<CollectionSchedule> collectorSchedules = scheduleRepository.findByCollector(collectorUser);
        long totalSchedules = collectorSchedules.size();
        long pendingSchedules = collectorSchedules.stream()
                .filter(s -> s.getStatus() == CollectionSchedule.ScheduleStatus.PENDING ||
                           s.getStatus() == CollectionSchedule.ScheduleStatus.CONFIRMED ||
                           s.getStatus() == CollectionSchedule.ScheduleStatus.ASSIGNED)
                .count();
        long todaySchedules = collectorSchedules.stream()
                .filter(s -> s.getScheduledDate().equals(today))
                .count();
        long inProgressSchedules = collectorSchedules.stream()
                .filter(s -> s.getStatus() == CollectionSchedule.ScheduleStatus.IN_PROGRESS ||
                           s.getStatus() == CollectionSchedule.ScheduleStatus.EN_ROUTE)
                .count();
        long completedSchedules = collectorSchedules.stream()
                .filter(s -> s.getStatus() == CollectionSchedule.ScheduleStatus.COMPLETED)
                .count();

        // Records for this collector
        List<CollectionRecord> collectorRecords = recordRepository.findByCollector(collectorUser);
        long totalRecords = collectorRecords.size();
        long monthRecords = collectorRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth))
                .count();
        BigDecimal totalVolume = collectorRecords.stream()
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal monthVolume = collectorRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth))
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long pendingVerification = collectorRecords.stream()
                .filter(r -> !r.getVerifiedByManager())
                .count();

        // Assigned points
        List<CollectionPoint> assignedPoints = pointRepository.findByCollector(collectorUser);
        long totalPoints = assignedPoints.size();
        long activePoints = assignedPoints.stream()
                .filter(p -> p.getStatus() == CollectionPoint.PointStatus.ACTIVE)
                .count();
        long fullPoints = assignedPoints.stream()
                .filter(p -> p.getStatus() == CollectionPoint.PointStatus.FULL)
                .count();

        // Average quality
        double avgQuality = collectorRecords.stream()
                .filter(r -> r.getQualityRating() != null)
                .mapToInt(CollectionRecord::getQualityRating)
                .average()
                .orElse(0.0);

        log.debug("{} Dashboard COLETOR - Agendamentos: total={}, pendentes={}, hoje={}, emProgresso={}, concluidos={}", LOG_PREFIX, totalSchedules, pendingSchedules, todaySchedules, inProgressSchedules, completedSchedules);
        log.debug("{} Dashboard COLETOR - Registros: total={}, pendentesVerificacao={}, mes={}, volumeTotal={}, volumeMes={}", LOG_PREFIX, totalRecords, pendingVerification, monthRecords, totalVolume, monthVolume);
        log.debug("{} Dashboard COLETOR - Pontos: total={}, ativos={}, cheios={}, qualidadeMedia={}", LOG_PREFIX, totalPoints, activePoints, fullPoints, avgQuality);

        return DashboardStatsDTO.builder()
                // Points
                .totalPoints(totalPoints)
                .activePoints(activePoints)
                .fullPoints(fullPoints)
                .pendingApprovalPoints(0L)
                // Schedules
                .totalSchedules(totalSchedules)
                .pendingSchedules(pendingSchedules)
                .confirmedSchedules(0L)
                .todaySchedules(todaySchedules)
                .overdueSchedules(0L)
                // Records
                .totalRecords(totalRecords)
                .pendingVerification(pendingVerification)
                .monthRecords(monthRecords)
                .totalVolume(totalVolume)
                .monthVolume(monthVolume)
                // Users
                .totalCollectors(0L)
                .activeCollectors(0L)
                .totalEstablishments(0L)
                .activeEstablishments(0L)
                .totalClients(0L)
                .activeClients(0L)
                // Collector specific
                .inProgressSchedules(inProgressSchedules)
                .completedSchedules(completedSchedules)
                .avgQuality(avgQuality)
                .build();
    }

    /**
     * Get detailed collector dashboard stats with month/year filters.
     * Includes total/monthly collections, total/monthly volume, available collections,
     * and 5 most recent completed collections.
     */
    @Transactional(readOnly = true)
    public CollectorDashboardStatsDTO getCollectorDashboardStats(User collectorUser, int month, int year) {
        log.debug("{} Gerando estatísticas detalhadas do dashboard para COLETOR: {} (mês: {}, ano: {})",
                LOG_PREFIX, collectorUser.getEmail(), month, year);

        // Date boundaries for the filter
        LocalDateTime startOfMonth = LocalDate.of(year, month, 1).atStartOfDay();
        LocalDateTime endOfMonth = startOfMonth.plusMonths(1).minusNanos(1);

        // Records for this collector (all completed collections)
        List<CollectionRecord> collectorRecords = recordRepository.findByCollector(collectorUser);

        // Filter completed records (schedule status COMPLETED or establishmentConfirmed = true)
        List<CollectionRecord> completedRecords = collectorRecords.stream()
                .filter(r -> (r.getSchedule() != null
                        && r.getSchedule().getStatus() == CollectionSchedule.ScheduleStatus.COMPLETED)
                        || Boolean.TRUE.equals(r.getEstablishmentConfirmed()))
                .toList();

        // Total collections (all time)
        long totalCollections = completedRecords.size();

        // Monthly collections
        long monthlyCollections = completedRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth.minusNanos(1))
                        && r.getCollectionDate().isBefore(endOfMonth.plusNanos(1)))
                .count();

        // Total volume (all time)
        BigDecimal totalVolume = completedRecords.stream()
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Monthly volume
        BigDecimal monthlyVolume = completedRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth.minusNanos(1))
                        && r.getCollectionDate().isBefore(endOfMonth.plusNanos(1)))
                .map(CollectionRecord::getVolumeCollectedLiters)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        // Available collections: PENDING schedules without collectorId
        List<CollectionSchedule> availableSchedules = scheduleRepository.findAvailableSchedules(CollectionSchedule.ScheduleStatus.PENDING);
        long availableCollections = availableSchedules.size();

        // 5 most recent completed collections (by collectionDate desc)
        List<CollectionRecordDTO> recentCompletedCollections = completedRecords.stream()
                .sorted((r1, r2) -> r2.getCollectionDate().compareTo(r1.getCollectionDate()))
                .limit(5)
                .map(CollectionRecordDTO::fromEntity)
                .toList();

        log.debug("{} Dashboard COLETOR detalhado - totalCollections={}, monthlyCollections={}, totalVolume={}, monthlyVolume={}, availableCollections={}, recentCompleted={}",
                LOG_PREFIX, totalCollections, monthlyCollections, totalVolume, monthlyVolume, availableCollections, recentCompletedCollections.size());

        return CollectorDashboardStatsDTO.builder()
                .totalCollections(totalCollections)
                .monthlyCollections(monthlyCollections)
                .totalVolume(totalVolume)
                .monthlyVolume(monthlyVolume)
                .availableCollections(availableCollections)
                .recentCompletedCollections(recentCompletedCollections)
                .build();
    }

    /**
     * Get detailed establishment dashboard stats with month/year filters.
     * Includes total/monthly confirmed collections, total/monthly volume,
     * and 5 most recent completed collections confirmed by the establishment.
     * Only counts records where establishmentConfirmed=true OR scheduleCompleted=true
     * for collection points belonging to this establishment.
     */
    @Transactional(readOnly = true)
    public EstablishmentDashboardStatsDTO getEstablishmentDashboardStats(User establishmentUser, int month, int year) {
        log.debug("{} Gerando estatísticas detalhadas do dashboard para ESTABELECIMENTO: {} (mês: {}, ano: {})",
                LOG_PREFIX, establishmentUser.getEmail(), month, year);

        // Date boundaries for the filter
        LocalDateTime startOfMonth = LocalDate.of(year, month, 1).atStartOfDay();
        LocalDateTime endOfMonth = startOfMonth.plusMonths(1).minusNanos(1);

        // Get collection points for this establishment
        List<CollectionPoint> establishmentPoints = pointRepository.findByContactEmail(establishmentUser.getEmail());

        // Completed status for filtering
        CollectionSchedule.ScheduleStatus completedStatus = CollectionSchedule.ScheduleStatus.COMPLETED;

        // Get all confirmed records for this establishment (establishmentConfirmed=true OR schedule.status=COMPLETED)
        List<CollectionRecord> confirmedRecords = recordRepository.findByEstablishmentAndConfirmed(establishmentUser, completedStatus);

        // Total collections (all time)
        long totalCollections = confirmedRecords.size();

        // Monthly collections
        long monthlyCollections = confirmedRecords.stream()
                .filter(r -> r.getCollectionDate().isAfter(startOfMonth.minusNanos(1))
                        && r.getCollectionDate().isBefore(endOfMonth.plusNanos(1)))
                .count();

        // Total volume (all time) - using repository query for efficiency
        BigDecimal totalVolume = recordRepository.sumVolumeByEstablishmentAndConfirmed(establishmentUser, completedStatus);

        // Monthly volume - using repository query for efficiency
        BigDecimal monthlyVolume = recordRepository.sumVolumeByEstablishmentAndConfirmedAndDateRange(
                establishmentUser, completedStatus, startOfMonth, endOfMonth);

        // 5 most recent completed collections (by collectionDate desc)
        List<CollectionRecordDTO> recentCompletedCollections = confirmedRecords.stream()
                .sorted((r1, r2) -> r2.getCollectionDate().compareTo(r1.getCollectionDate()))
                .limit(5)
                .map(CollectionRecordDTO::fromEntity)
                .toList();

        log.debug("{} Dashboard ESTABELECIMENTO detalhado - totalCollections={}, monthlyCollections={}, totalVolume={}, monthlyVolume={}, recentCompleted={}",
                LOG_PREFIX, totalCollections, monthlyCollections, totalVolume, monthlyVolume, recentCompletedCollections.size());

        return EstablishmentDashboardStatsDTO.builder()
                .totalCollections(totalCollections)
                .monthlyCollections(monthlyCollections)
                .totalVolume(totalVolume)
                .monthlyVolume(monthlyVolume)
                .recentCompletedCollections(recentCompletedCollections)
                .build();
    }

    private DashboardStatsDTO getDefaultDashboardStats() {
        log.debug("{} Gerando estatísticas de dashboard padrão (role não reconhecida)", LOG_PREFIX);
        return DashboardStatsDTO.builder()
                .totalPoints(0L)
                .activePoints(0L)
                .fullPoints(0L)
                .pendingApprovalPoints(0L)
                .totalSchedules(0L)
                .pendingSchedules(0L)
                .confirmedSchedules(0L)
                .todaySchedules(0L)
                .overdueSchedules(0L)
                .totalRecords(0L)
                .pendingVerification(0L)
                .monthRecords(0L)
                .totalVolume(BigDecimal.ZERO)
                .monthVolume(BigDecimal.ZERO)
                .totalCollectors(0L)
                .activeCollectors(0L)
                .totalEstablishments(0L)
                .activeEstablishments(0L)
                .totalClients(0L)
                .activeClients(0L)
                .inProgressSchedules(0L)
                .completedSchedules(0L)
                .avgQuality(0.0)
                .build();
    }
}