package com.oilcollection.dto;

import com.oilcollection.model.CollectionRecord;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CollectorDashboardStatsDTO {

    // Collection metrics
    private Long totalCollections;        // Total de coletas concluídas (all time)
    private Long monthlyCollections;      // Coletas no mês/ano filtrado
    private BigDecimal totalVolume;       // Volume total (all time)
    private BigDecimal monthlyVolume;     // Volume no mês/ano filtrado

    // Available collections
    private Long availableCollections;    // Coletas disponíveis (PENDING sem collectorId no raio)

    // Recent completed collections (last 5)
    private List<CollectionRecordDTO> recentCompletedCollections;
}
