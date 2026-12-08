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
public class EstablishmentDashboardStatsDTO {

    // Collection metrics
    private Long totalCollections;        // Total de coletas concluídas/confirmadas pelo estabelecimento (all time)
    private Long monthlyCollections;      // Coletas no mês/ano filtrado
    private BigDecimal totalVolume;       // Volume total (all time)
    private BigDecimal monthlyVolume;     // Volume no mês/ano filtrado

    // Recent completed collections (last 5)
    private List<CollectionRecordDTO> recentCompletedCollections;
}