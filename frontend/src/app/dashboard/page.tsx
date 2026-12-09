'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { dashboardApi, schedulesApi, recordsApi } from '@/lib/api';
import { DashboardStatsDTO, CollectionSchedule, CollectionRecord, CollectorDashboardStatsDTO, EstablishmentDashboardStatsDTO, SCHEDULE_STATUS_LABELS, SCHEDULE_STATUS_COLORS, ScheduleStatus } from '@/types';
import toast from 'react-hot-toast';
import {
  MapPin,
  Calendar,
  Package,
  Clock,
  CheckCircle,
  Users,
  Building2,
  Truck,
  Play,
  CheckCheck,
  RefreshCw,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { format, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import AcceptCollectionModal from '@/components/AcceptCollectionModal';

// Helper para parsear data YYYY-MM-DD como data local (evita bug de fuso UTC)
function parseLocalDate(dateString: string): Date {
  return parse(dateString, 'yyyy-MM-dd', new Date());
}

interface StatsCardProps {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  trend?: string;
  secondary?: string;
}

function StatsCard({ title, value, icon, color, bgColor, trend, secondary }: StatsCardProps) {
  return (
    <div className="card">
      <div className="card-body p-4 sm:p-6">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-base font-medium text-gray-600">{title}</p>
            <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">{value}</p>
            {trend && <p className="text-sm text-green-600 mt-1">{trend}</p>}
            {secondary && <p className="text-sm text-gray-500 mt-1">{secondary}</p>}
          </div>
          <div className={`shrink-0 rounded-xl p-2 sm:p-3 ${bgColor}`}>
            <div className={`${color}`}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RecentSchedules({
  schedules,
  userRole,
  hasBaseLocation,
}: {
  schedules: CollectionSchedule[];
  userRole: string;
  hasBaseLocation: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [acceptingSchedule, setAcceptingSchedule] = useState<CollectionSchedule | null>(null);

  const getStatusConfig = (schedule: CollectionSchedule) => {
    const { status } = schedule;
    // Use centralized labels from types
    const label = SCHEDULE_STATUS_LABELS[status];
    const colorClass = SCHEDULE_STATUS_COLORS[status].replace('bg-', 'badge-').replace(' text-', '-');

    const actionMap: Record<ScheduleStatus, string | null> = {
      PENDING: schedule.collectorId ? 'Confirmar' : 'Aceitar',
      CONFIRMED: 'Iniciar',
      ASSIGNED: 'Iniciar',
      EN_ROUTE: 'Chegar',
      IN_PROGRESS: 'Concluir',
      COMPLETED: null,
      CANCELLED: null,
      RESCHEDULED: null,
    };

    return { label, className: `badge ${colorClass}`, action: actionMap[status] };
  };

  const getActionIcon = (action: string | null) => {
    switch (action) {
      case 'Aceitar': return <CheckCheck className="w-4 h-4" />;
      case 'Confirmar': return <CheckCircle className="w-4 h-4" />;
      case 'Iniciar': return <Play className="w-4 h-4" />;
      case 'Chegar': return <Truck className="w-4 h-4" />;
      case 'Concluir': return <CheckCircle className="w-4 h-4" />;
      default: return null;
    }
  };

  const invalidateScheduleQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    queryClient.invalidateQueries({ queryKey: ['schedules'] });
    queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
    queryClient.invalidateQueries({ queryKey: ['records'] });
    queryClient.invalidateQueries({ queryKey: ['collectorDashboardStats'] });
  };
  const confirmMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.confirm(id),
    onSuccess: () => {
      invalidateScheduleQueries();
      toast.success('Agendamento confirmado!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao confirmar agendamento');
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.accept(id),
    onSuccess: () => {
      setAcceptingSchedule(null);
      invalidateScheduleQueries();
      toast.success('Coleta aceita!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao aceitar coleta');
    },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.start(id),
    onSuccess: () => {
      invalidateScheduleQueries();
      toast.success('Deslocamento iniciado!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao iniciar deslocamento');
    },
  });

  const arriveMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.arrive(id),
    onSuccess: () => {
      invalidateScheduleQueries();
      toast.success('Chegada registrada. Registre o volume coletado para finalizar.');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao registrar chegada');
    },
  });

  const handleScheduleAction = async (schedule: CollectionSchedule, action: string) => {
    if (!hasBaseLocation) {
      toast.error('Cadastre sua localização-base no perfil antes de realizar coletas.');
      router.push('/profile');
      return;
    }

    try {
      switch (action) {
        case 'Aceitar':
          setAcceptingSchedule(schedule);
          break;
        case 'Confirmar': await confirmMutation.mutateAsync(schedule.id); break;
        case 'Iniciar': await startMutation.mutateAsync(schedule.id); break;
        case 'Chegar': await arriveMutation.mutateAsync(schedule.id); break;
        case 'Concluir': router.push(`/collector/complete/${schedule.id}`); break;
      }
    } catch {
      // Mutation error callbacks show the API message to the user.
    }
  };

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-gray-900">
          {userRole === 'COLLECTOR' ? 'Agendamentos disponíveis e atribuídos' : 'Próximos Agendamentos'}
        </h3>
      </div>
      <div className="card-body p-4">
        <div className="space-y-3">
          {schedules.length === 0 ? (
            <p className="py-6 text-center text-base text-gray-600">Nenhum agendamento encontrado</p>
          ) : schedules.slice(0, 5).map((schedule) => {
            const statusConfig = getStatusConfig(schedule);
            const showAction = userRole === 'COLLECTOR' && statusConfig.action
              && ['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status);
            const actionPending = confirmMutation.isPending || acceptMutation.isPending
              || startMutation.isPending || arriveMutation.isPending;
            return (
              <article key={schedule.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-base font-semibold text-gray-900">{schedule.collectionPointName}</p>
                  <span className={`badge shrink-0 ${statusConfig.className}`}>{statusConfig.label}</span>
                </div>
                <dl className="mt-3 grid min-w-0 grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-sm text-gray-600">Data</dt>
                    <dd className="mt-0.5 break-words font-medium text-gray-900">
                      {format(parseLocalDate(schedule.scheduledDate), 'dd/MM/yyyy', { locale: ptBR })}
                      {schedule.isToday && <span className="ml-2 badge-info">Hoje</span>}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-sm text-gray-600">Horário</dt>
                    <dd className="mt-0.5 break-words font-medium text-gray-900">
                      {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}
                    </dd>
                  </div>
                </dl>
                {showAction && (
                  <button
                    onClick={() => handleScheduleAction(schedule, statusConfig.action!)}
                    className="btn btn-primary mt-4 min-h-11 w-full"
                    disabled={!hasBaseLocation || actionPending}
                    title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                  >
                    {getActionIcon(statusConfig.action)} {statusConfig.action}
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </div>
      <AcceptCollectionModal
        schedule={acceptingSchedule}
        isLoading={acceptMutation.isPending}
        onClose={() => setAcceptingSchedule(null)}
        onConfirm={() => acceptingSchedule && acceptMutation.mutate(acceptingSchedule.id)}
      />
    </div>
  );
}

function RecentRecords({ records, userRole }: { records: CollectionRecord[]; userRole: string }) {
  // Filter only completed records (scheduleCompleted || establishmentConfirmed) and limit to 5
  const completedRecords = records
    .filter((r) => r.scheduleCompleted === true || r.establishmentConfirmed === true)
    .sort((a, b) => {
      // For ESTABLISHMENT, sort by establishment confirmation date (establishmentConfirmedAt)
      // For others, sort by collection date
      if (userRole === 'ESTABLISHMENT') {
        const dateA = a.establishmentConfirmedAt ? new Date(a.establishmentConfirmedAt).getTime() : 0;
        const dateB = b.establishmentConfirmedAt ? new Date(b.establishmentConfirmedAt).getTime() : 0;
        return dateB - dateA;
      }
      return new Date(b.collectionDate).getTime() - new Date(a.collectionDate).getTime();
    })
    .slice(0, 5);

  const formatAddress = (record: CollectionRecord) => {
    const parts = [
      record.collectionPointAddress,
      record.collectionPointNeighborhood,
      record.collectionPointCity,
      record.collectionPointState,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Endereço não disponível';
  };

  const formatCurrency = (value: number | undefined) => {
    if (value === undefined || value === null) return 'R$ 0,00';
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  // For ESTABLISHMENT, we need to calculate received value
  // Using volumeCollectedLiters * 1 (base price per liter) as per plan
  const getReceivedValue = (record: CollectionRecord) => {
    // Try to use a calculated value from schedule if available, otherwise use volume * 1
    // The plan specifies "volume coletado * 1" for received value
    return record.volumeCollectedLiters * 1;
  };

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-gray-900">
          {userRole === 'COLLECTOR' ? 'Minhas Últimas Coletas' : 'Últimas Coletas'}
        </h3>
      </div>
      <div className="card-body p-4">
        <div className="space-y-3">
          {completedRecords.length === 0 ? (
            <p className="py-6 text-center text-base text-gray-600">Nenhuma coleta concluída encontrada</p>
          ) : completedRecords.map((record) => (
            <article key={record.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
              <p className="break-words text-base font-semibold text-gray-900">{record.collectionPointName}</p>
              <p className="mt-1 text-sm text-gray-600">{formatAddress(record)}</p>
              <dl className="mt-3 grid min-w-0 grid-cols-2 gap-3 text-sm">
                {userRole !== 'ESTABLISHMENT' && (
                  <div className="col-span-2">
                    <dt className="text-sm text-gray-600">Coletor</dt>
                    <dd className="break-words font-medium text-gray-900">{record.collectorName}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-sm text-gray-600">Volume</dt>
                  <dd className="font-medium text-gray-900">{record.volumeCollectedLiters.toLocaleString('pt-BR')} L</dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Tipo de Óleo</dt>
                  <dd className="break-words font-medium text-gray-900 capitalize">{record.oilType || 'Não informado'}</dd>
                </div>
                {userRole === 'ESTABLISHMENT' && (
                  <div>
                    <dt className="text-sm text-gray-600">Valor Recebido</dt>
                    <dd className="font-medium text-gray-900">{formatCurrency(getReceivedValue(record) * 2.5)}</dd>
                  </div>
                )}
                <div className="col-span-2">
                  <dt className="text-sm text-gray-600">Data e Hora</dt>
                  <dd className="break-words font-medium text-gray-900">
                    {format(new Date(record.collectionDate), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}


// UnassignedSchedulesCard - Agendamentos sem Coletor Atribuído para ESTABLISHMENT (5 por página)
function UnassignedSchedulesCard({
  schedules,
  userRole,
}: {
  schedules: CollectionSchedule[];
  userRole: string;
}) {
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Backend already filters for PENDING schedules without collector
  const totalPages = Math.ceil(schedules.length / itemsPerPage);
  const paginatedSchedules = schedules.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const formatAddress = (schedule: CollectionSchedule) => {
    const parts = [
      schedule.collectionPointAddress,
      schedule.collectionPointNeighborhood,
      schedule.collectionPointCity,
      schedule.collectionPointState,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Endereço não disponível';
  };

  const formatCurrency = (value: number | undefined) => {
    if (value === undefined || value === null) return 'R$ 0,00';
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  if (schedules.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-gray-900">Agendamentos sem Coletor Atribuído</h3>
        </div>
        <div className="card-body p-4">
          <p className="py-6 text-center text-base text-gray-600">Nenhum agendamento sem coletor encontrado</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-gray-900">Agendamentos sem Coletor Atribuído</h3>
      </div>
      <div className="card-body p-4">
        <div className="space-y-3">
          {paginatedSchedules.map((schedule) => (
            <article key={schedule.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
              <p className="break-words text-base font-semibold text-gray-900">{schedule.collectionPointName}</p>
              <p className="mt-1 text-sm text-gray-600">{formatAddress(schedule)}</p>
              <dl className="mt-3 grid min-w-0 grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-sm text-gray-600">Data</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {format(parseLocalDate(schedule.scheduledDate), 'dd/MM/yyyy', { locale: ptBR })}
                    {schedule.isToday && <span className="ml-2 badge-info">Hoje</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Horário</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Volume Estimado</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Tipo de Óleo</dt>
                  <dd className="break-words font-medium text-gray-900 capitalize">{schedule.oilType || 'Não informado'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-sm text-gray-600">Valor Estimado</dt>
                  <dd className="font-medium text-gray-900">
                    {schedule.estimatedVolumeLiters != null ? formatCurrency(schedule.estimatedVolumeLiters * 2.5) : 'Não calculado'}
                  </dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="btn-outline text-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-gray-600">
              Página {currentPage} de {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="btn-outline text-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// AvailableCollectionsCard - Coletas disponíveis com paginação (5 por página)
function AvailableCollectionsCard({
  schedules,
  userRole,
  hasBaseLocation,
}: {
  schedules: CollectionSchedule[];
  userRole: string;
  hasBaseLocation: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [currentPage, setCurrentPage] = useState(1);
  const [acceptingSchedule, setAcceptingSchedule] = useState<CollectionSchedule | null>(null);
  const itemsPerPage = 5;

  // Filter available schedules: PENDING without collectorId
  const availableSchedules = schedules.filter(
    (s) => s.status === 'PENDING' && !s.collectorId
  );

  const totalPages = Math.ceil(availableSchedules.length / itemsPerPage);
  const paginatedSchedules = availableSchedules.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const acceptMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.accept(id),
    onSuccess: () => {
      setAcceptingSchedule(null);
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['collectorDashboardStats'] });
      toast.success('Coleta aceita!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao aceitar coleta');
    },
  });

  const handleAccept = (schedule: CollectionSchedule) => {
    if (!hasBaseLocation) {
      toast.error('Cadastre sua localização-base no perfil antes de realizar coletas.');
      router.push('/profile');
      return;
    }
    setAcceptingSchedule(schedule);
  };

  const handleViewRoute = (schedule: CollectionSchedule) => {
    const lat = schedule.collectionPointLatitude;
    const lng = schedule.collectionPointLongitude;
    if (lat != null && lng != null) {
      const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      toast.error('Coordenadas do ponto de coleta não disponíveis');
    }
  };

  const formatAddress = (schedule: CollectionSchedule) => {
    const parts = [
      schedule.collectionPointAddress,
      schedule.collectionPointNeighborhood,
      schedule.collectionPointCity,
      schedule.collectionPointState,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : 'Endereço não disponível';
  };

  if (availableSchedules.length === 0) {
    return (
      <div className="card">
        <div className="card-header">
          <h3 className="text-lg font-semibold text-gray-900">Coletas Disponíveis</h3>
        </div>
        <div className="card-body p-4">
          <p className="py-6 text-center text-base text-gray-600">Nenhuma coleta disponível no momento</p>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-gray-900">Coletas Disponíveis</h3>
      </div>
      <div className="card-body p-4">
        <div className="space-y-3">
          {paginatedSchedules.map((schedule) => (
            <article key={schedule.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
              <div className="flex min-w-0 items-start justify-between gap-2">
                <p className="min-w-0 break-words text-base font-semibold text-gray-900">{schedule.collectionPointName}</p>
                <span className="badge badge-gray">Disponível</span>
              </div>
              <p className="mt-1 text-sm text-gray-600">{formatAddress(schedule)}</p>
              <dl className="mt-3 grid min-w-0 grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-sm text-gray-600">Data</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {format(parseLocalDate(schedule.scheduledDate), 'dd/MM/yyyy', { locale: ptBR })}
                    {schedule.isToday && <span className="ml-2 badge-info">Hoje</span>}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Horário</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Volume Estimado</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'}
                  </dd>
                </div>
                <div>
                  <dt className="text-sm text-gray-600">Distância</dt>
                  <dd className="mt-0.5 break-words font-medium text-gray-900">
                    {schedule.distanceKm != null ? `${schedule.distanceKm.toFixed(1)} km` : 'Não disponível'}
                  </dd>
                </div>
              </dl>
              <div className="mt-4 flex justify-end gap-2">
                <button
                  onClick={() => handleViewRoute(schedule)}
                  disabled={schedule.collectionPointLatitude == null || schedule.collectionPointLongitude == null}
                  className="btn-outline min-h-10"
                  title={schedule.collectionPointLatitude == null || schedule.collectionPointLongitude == null ? 'Coordenadas não disponíveis' : undefined}
                >
                  <MapPin className="w-4 h-4 mr-2" />
                  Visualizar Rota
                </button>
                <button
                  onClick={() => handleAccept(schedule)}
                  disabled={acceptMutation.isPending || !hasBaseLocation}
                  className="btn btn-success min-h-10"
                >
                  <CheckCheck className="w-4 h-4 mr-2" />
                  {acceptMutation.isPending ? 'Aceitando...' : 'Aceitar Coleta'}
                </button>
              </div>
            </article>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="btn-outline text-sm"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm text-gray-600">
              Página {currentPage} de {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="btn-outline text-sm"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
      <AcceptCollectionModal
        schedule={acceptingSchedule}
        isLoading={acceptMutation.isPending}
        onClose={() => setAcceptingSchedule(null)}
        onConfirm={() => acceptingSchedule && acceptMutation.mutate(acceptingSchedule.id)}
      />
    </div>
  );
}

function AdminStatsGrid({ stats }: { stats: DashboardStatsDTO }) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-gray-900">Visão Geral do Sistema</h2>

      {/* 4 Main cards with secondary text */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatsCard
          title="Pontos"
          value={stats.totalPoints}
          secondary={`Ativos: ${stats.activePoints} | Cheios: ${stats.fullPoints}`}
          icon={<MapPin className="w-6 h-6" />}
          color="text-primary-600"
          bgColor="bg-primary-100"
        />
        <StatsCard
          title="Coletores"
          value={stats.totalCollectors}
          secondary={`Ativos: ${stats.activeCollectors}`}
          icon={<Users className="w-6 h-6" />}
          color="text-indigo-600"
          bgColor="bg-indigo-100"
        />
        <StatsCard
          title="Estabelecimentos"
          value={stats.totalEstablishments}
          secondary={`Ativos: ${stats.activeEstablishments}`}
          icon={<Building2 className="w-6 h-6" />}
          color="text-purple-600"
          bgColor="bg-purple-100"
        />
        <StatsCard
          title="Volume"
          value={`${(stats.totalVolume || 0).toLocaleString('pt-BR')} L`}
          secondary={`Este mês: ${(stats.monthVolume || 0).toLocaleString('pt-BR')} L`}
          icon={<Package className="w-6 h-6" />}
          color="text-green-600"
          bgColor="bg-green-100"
        />
      </div>
    </div>
  );
}

interface EstablishmentStatsGridProps {
  stats: DashboardStatsDTO;
  establishmentStats?: EstablishmentDashboardStatsDTO;
  // Independent filter for "Total de Coletas por Mês"
  monthlyCollectionsMonth: number;
  monthlyCollectionsYear: number;
  onMonthlyCollectionsMonthChange: (month: number) => void;
  onMonthlyCollectionsYearChange: (year: number) => void;
  monthlyCollectionsStats?: EstablishmentDashboardStatsDTO;
  // Independent filter for "Volume Coletado por Mês"
  monthlyVolumeMonth: number;
  monthlyVolumeYear: number;
  onMonthlyVolumeMonthChange: (month: number) => void;
  onMonthlyVolumeYearChange: (year: number) => void;
  monthlyVolumeStats?: EstablishmentDashboardStatsDTO;
}

function EstablishmentStatsGrid({
  stats,
  establishmentStats,
  monthlyCollectionsMonth,
  monthlyCollectionsYear,
  onMonthlyCollectionsMonthChange,
  onMonthlyCollectionsYearChange,
  monthlyCollectionsStats,
  monthlyVolumeMonth,
  monthlyVolumeYear,
  onMonthlyVolumeMonthChange,
  onMonthlyVolumeYearChange,
  monthlyVolumeStats,
}: EstablishmentStatsGridProps) {
  return (
    <section aria-label="Resumo do estabelecimento" className="space-y-4">
      {establishmentStats && (
        <>
          {/* Stats Cards - 5 cards in grid */}
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {/* Card 1: Pontos de Coleta Ativos (merged - apenas ativos do estabelecimento) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Pontos de Coleta Ativos</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">{stats.activePoints}</p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-primary-100">
                    <div className="text-primary-600"><MapPin className="w-6 h-6" /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Total de Coletas (overall total - establishmentConfirmed=true) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Total de Coletas</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">{establishmentStats.totalCollections}</p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-purple-100">
                    <div className="text-purple-600"><CheckCircle className="w-6 h-6" /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Total de Coletas por Mês (with independent filter) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Coletas por Mês</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {monthlyCollectionsStats?.monthlyCollections ?? 0}
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-purple-100">
                    <div className="text-purple-600"><CheckCircle className="w-6 h-6" /></div>
                  </div>
                </div>
                <MonthlyFilter
                  selectedMonth={monthlyCollectionsMonth}
                  selectedYear={monthlyCollectionsYear}
                  onMonthChange={onMonthlyCollectionsMonthChange}
                  onYearChange={onMonthlyCollectionsYearChange}
                  showLabel={false}
                />
              </div>
            </div>

            {/* Card 4: Volume Total Coletado (overall total - establishmentConfirmed=true) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Volume Total Coletado</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {establishmentStats.totalVolume?.toLocaleString('pt-BR') ?? '0'} L
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-green-100">
                    <div className="text-green-600"><Package className="w-6 h-6" /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 5: Volume Coletado por Mês (renomeado de "Volume Este Mês", with independent filter) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Volume por Mês</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {monthlyVolumeStats?.monthlyVolume?.toLocaleString('pt-BR') ?? '0'} L
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-green-100">
                    <div className="text-green-600"><Package className="w-6 h-6" /></div>
                  </div>
                </div>
                <MonthlyFilter
                  selectedMonth={monthlyVolumeMonth}
                  selectedYear={monthlyVolumeYear}
                  onMonthChange={onMonthlyVolumeMonthChange}
                  onYearChange={onMonthlyVolumeYearChange}
                  showLabel={false}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

interface MonthlyFilterProps {
  selectedMonth: number;
  selectedYear: number;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
  label?: string;
  showLabel?: boolean;
}

function MonthlyFilter({ selectedMonth, selectedYear, onMonthChange, onYearChange, label, showLabel = true }: MonthlyFilterProps) {
  const monthLabels = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
  ];
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showLabel && label && <span className="text-sm font-medium text-gray-600">{label}:</span>}
      <select
        value={selectedMonth}
        onChange={(e) => onMonthChange(Number(e.target.value))}
        className="input input-sm w-auto"
        aria-label="Mês"
      >
        {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
          <option key={month} value={month}>
            {monthLabels[month - 1]}
          </option>
        ))}
      </select>
      <select
        value={selectedYear}
        onChange={(e) => onYearChange(Number(e.target.value))}
        className="input input-sm w-auto"
        aria-label="Ano"
      >
        {Array.from({ length: 5 }, (_, i) => currentYear - i).map((year) => (
          <option key={year} value={year}>
            {year}
          </option>
        ))}
      </select>
    </div>
  );
}

interface CollectorStatsGridProps {
  collectorStats?: CollectorDashboardStatsDTO;
  // Shared filter (for "Minhas Últimas Coletas")
  selectedMonth: number;
  selectedYear: number;
  onMonthChange: (month: number) => void;
  onYearChange: (year: number) => void;
  // Independent filter for "Coletas por Mês"
  monthlyCollectionsMonth: number;
  monthlyCollectionsYear: number;
  onMonthlyCollectionsMonthChange: (month: number) => void;
  onMonthlyCollectionsYearChange: (year: number) => void;
  monthlyCollectionsStats?: CollectorDashboardStatsDTO;
  // Independent filter for "Volume Coletado por Mês"
  monthlyVolumeMonth: number;
  monthlyVolumeYear: number;
  onMonthlyVolumeMonthChange: (month: number) => void;
  onMonthlyVolumeYearChange: (year: number) => void;
  monthlyVolumeStats?: CollectorDashboardStatsDTO;
}

function CollectorStatsGrid({
  collectorStats,
   selectedMonth,
   selectedYear,
   onMonthChange,
   onYearChange,
  monthlyCollectionsMonth,
  monthlyCollectionsYear,
  onMonthlyCollectionsMonthChange,
  onMonthlyCollectionsYearChange,
  monthlyCollectionsStats,
  monthlyVolumeMonth,
  monthlyVolumeYear,
  onMonthlyVolumeMonthChange,
  onMonthlyVolumeYearChange,
  monthlyVolumeStats,
}: CollectorStatsGridProps) {
  return (
    <section aria-label="Resumo do coletor" className="space-y-4">
      {collectorStats && (
        <>
          {/* Stats Cards - 4 cards in 2x2 grid */}
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Card 1: Total de Coletas (overall total) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Total de Coletas</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">{collectorStats.totalCollections}</p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-purple-100">
                    <div className="text-purple-600"><CheckCircle className="w-6 h-6" /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Coletas por Mês (with independent filter) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Coletas por Mês</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {monthlyCollectionsStats?.monthlyCollections ?? 0}
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-purple-100">
                    <div className="text-purple-600"><CheckCircle className="w-6 h-6" /></div>
                  </div>
                </div>
                <MonthlyFilter
                  selectedMonth={monthlyCollectionsMonth}
                  selectedYear={monthlyCollectionsYear}
                  onMonthChange={onMonthlyCollectionsMonthChange}
                  onYearChange={onMonthlyCollectionsYearChange}
                  showLabel={false}
                />
              </div>
            </div>

            {/* Card 3: Volume Coletado (overall total) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Volume Coletado</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {collectorStats.totalVolume?.toLocaleString('pt-BR') ?? '0'} L
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-green-100">
                    <div className="text-green-600"><Package className="w-6 h-6" /></div>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Volume Coletado por Mês (with independent filter) */}
            <div className="card">
              <div className="card-body p-4 sm:p-6">
                <div className="flex min-w-0 items-center justify-between gap-3 mb-4">
                  <div>
                    <p className="text-base font-medium text-gray-600">Volume por Mês</p>
                    <p className="mt-1 break-words text-2xl font-bold text-gray-900 sm:text-3xl">
                      {monthlyVolumeStats?.monthlyVolume?.toLocaleString('pt-BR') ?? '0'} L
                    </p>
                  </div>
                  <div className="shrink-0 rounded-xl p-2 sm:p-3 bg-green-100">
                    <div className="text-green-600"><Package className="w-6 h-6" /></div>
                  </div>
                </div>
                <MonthlyFilter
                  selectedMonth={monthlyVolumeMonth}
                  selectedYear={monthlyVolumeYear}
                  onMonthChange={onMonthlyVolumeMonthChange}
                  onYearChange={onMonthlyVolumeYearChange}
                  showLabel={false}
                />
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const hasBaseLocation = Boolean(user?.baseLocationAddress?.trim());
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  // Independent filter states for "Coletas por Mês" card
  const [monthlyCollectionsMonth, setMonthlyCollectionsMonth] = useState(() => new Date().getMonth() + 1);
  const [monthlyCollectionsYear, setMonthlyCollectionsYear] = useState(() => new Date().getFullYear());

  // Independent filter states for "Volume Coletado por Mês" card
  const [monthlyVolumeMonth, setMonthlyVolumeMonth] = useState(() => new Date().getMonth() + 1);
  const [monthlyVolumeYear, setMonthlyVolumeYear] = useState(() => new Date().getFullYear());

  // Independent filter states for Establishment "Total de Coletas por Mês" card
  const [estMonthlyCollectionsMonth, setEstMonthlyCollectionsMonth] = useState(() => new Date().getMonth() + 1);
  const [estMonthlyCollectionsYear, setEstMonthlyCollectionsYear] = useState(() => new Date().getFullYear());

  // Independent filter states for Establishment "Volume Coletado por Mês" card
  const [estMonthlyVolumeMonth, setEstMonthlyVolumeMonth] = useState(() => new Date().getMonth() + 1);
  const [estMonthlyVolumeYear, setEstMonthlyVolumeYear] = useState(() => new Date().getFullYear());

  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => dashboardApi.getStats(),
    enabled: !authLoading && Boolean(user),
    refetchInterval: user?.role === 'ESTABLISHMENT' ? 5000 : undefined,
  });

  const { data: schedulesData } = useQuery({
    queryKey: ['schedules', user?.role, user?.id],
    queryFn: () => {
      if (user?.role === 'COLLECTOR') return schedulesApi.getMySchedules();
      if (user?.role === 'ESTABLISHMENT') return schedulesApi.getEstablishmentSchedulesList();
      return schedulesApi.getAllList();
    },
    enabled: !authLoading && Boolean(user),
    refetchInterval: user?.role === 'ESTABLISHMENT' ? 5000 : undefined,
  });

  const { data: recordsData } = useQuery({
    queryKey: ['records'],
    queryFn: () => {
      return recordsApi.getAllList();
    },
    enabled: !authLoading && Boolean(user),
  });

  // Collector dashboard stats with shared month/year filters (for "Minhas Últimas Coletas")
  const { data: collectorStatsData } = useQuery({
    queryKey: ['collectorDashboardStats', selectedMonth, selectedYear],
    queryFn: () => dashboardApi.getCollectorStats(selectedMonth, selectedYear),
    enabled: !authLoading && user?.role === 'COLLECTOR',
  });

  // Independent query for "Coletas por Mês" card
  const { data: monthlyCollectionsData } = useQuery({
    queryKey: ['collectorMonthlyCollections', monthlyCollectionsMonth, monthlyCollectionsYear],
    queryFn: () => dashboardApi.getCollectorStats(monthlyCollectionsMonth, monthlyCollectionsYear),
    enabled: !authLoading && user?.role === 'COLLECTOR',
  });

  // Independent query for "Volume Coletado por Mês" card
  const { data: monthlyVolumeData } = useQuery({
    queryKey: ['collectorMonthlyVolume', monthlyVolumeMonth, monthlyVolumeYear],
    queryFn: () => dashboardApi.getCollectorStats(monthlyVolumeMonth, monthlyVolumeYear),
    enabled: !authLoading && user?.role === 'COLLECTOR',
  });

  // Establishment dashboard stats with independent filters
  const { data: establishmentStatsData } = useQuery({
    queryKey: ['establishmentDashboardStats'],
    queryFn: () => dashboardApi.getEstablishmentStats(),
    enabled: !authLoading && user?.role === 'ESTABLISHMENT',
  });

  // Independent query for Establishment "Total de Coletas por Mês" card
  const { data: estMonthlyCollectionsData } = useQuery({
    queryKey: ['establishmentMonthlyCollections', estMonthlyCollectionsMonth, estMonthlyCollectionsYear],
    queryFn: () => dashboardApi.getEstablishmentStats(estMonthlyCollectionsMonth, estMonthlyCollectionsYear),
    enabled: !authLoading && user?.role === 'ESTABLISHMENT',
  });

  // Independent query for Establishment "Volume Coletado por Mês" card
  const { data: estMonthlyVolumeData } = useQuery({
    queryKey: ['establishmentMonthlyVolume', estMonthlyVolumeMonth, estMonthlyVolumeYear],
    queryFn: () => dashboardApi.getEstablishmentStats(estMonthlyVolumeMonth, estMonthlyVolumeYear),
    enabled: !authLoading && user?.role === 'ESTABLISHMENT',
  });

  // New query for Establishment schedules without collector (PENDING only)
  const { data: establishmentSchedulesWithoutCollectorData } = useQuery({
    queryKey: ['establishmentSchedulesWithoutCollector'],
    queryFn: () => schedulesApi.getEstablishmentSchedulesWithoutCollector(),
    enabled: !authLoading && user?.role === 'ESTABLISHMENT',
  });

  const stats = statsData?.data as DashboardStatsDTO | undefined;
  const collectorStats = collectorStatsData?.data as CollectorDashboardStatsDTO | undefined;
  const monthlyCollectionsStats = monthlyCollectionsData?.data as CollectorDashboardStatsDTO | undefined;
  const monthlyVolumeStats = monthlyVolumeData?.data as CollectorDashboardStatsDTO | undefined;

  const establishmentStats = establishmentStatsData?.data as EstablishmentDashboardStatsDTO | undefined;
  const estMonthlyCollectionsStats = estMonthlyCollectionsData?.data as EstablishmentDashboardStatsDTO | undefined;
  const estMonthlyVolumeStats = estMonthlyVolumeData?.data as EstablishmentDashboardStatsDTO | undefined;

  // New query data for schedules without collector
  const establishmentSchedulesWithoutCollector = establishmentSchedulesWithoutCollectorData?.data || [];

  const allSchedules = schedulesData?.data || [];
  const allRecords = recordsData?.data || [];

  // Filter schedules and records based on user role
  let userSchedules = allSchedules;
  let userRecords = allRecords;

  if (user?.role === 'COLLECTOR') {
    // The collector endpoint includes both assigned schedules and available pending ones.
    userSchedules = allSchedules;
    userRecords = allRecords.filter((r: CollectionRecord) => r.collectorId === user.id);
    // Further filter records by selected month/year for "Minhas Últimas Coletas"
    userRecords = userRecords.filter((r: CollectionRecord) => {
      const recordDate = new Date(r.collectionDate);
      return recordDate.getMonth() + 1 === selectedMonth && recordDate.getFullYear() === selectedYear;
    });
  } else if (user?.role === 'ESTABLISHMENT') {
    // For establishment, use the recentCompletedCollections from establishmentStats
    // which are already filtered to only include records from their points with establishmentConfirmed=true
    userRecords = establishmentStats?.recentCompletedCollections || [];
  }

  if (statsLoading) {
    return (
      <div className="space-y-6">
        <div className="page-header min-w-0">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="page-title">Dashboard</h1>
              <p className="page-subtitle">Carregando estatísticas...</p>
            </div>
          </div>
        </div>
        {/* Show 5 cards for ESTABLISHMENT, 4 for others */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[...Array(user?.role === 'ESTABLISHMENT' ? 5 : 4)].map((_, i) => (
              <div key={i} className="card animate-pulse">
                <div className="card-body">
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2"></div>
                  <div className="h-8 bg-gray-200 rounded w-1/2"></div>
                </div>
              </div>
            ))}
          </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="page-header">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-subtitle break-words">
              {user?.role === 'ADMIN' ? 'Visão geral do sistema de coleta de óleo' :
               user?.role === 'ESTABLISHMENT' ? 'Estatísticas do seu estabelecimento' :
               'Seu painel de coletas e agendamentos'}
            </p>
          </div>
          <div className="hidden sm:block text-sm text-gray-500">
            {format(new Date(), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR })}
          </div>
        </div>
      </div>

      {stats && (
        <>
          {user?.role === 'ADMIN' && <AdminStatsGrid stats={stats} />}
          {user?.role === 'ESTABLISHMENT' && (
            <EstablishmentStatsGrid
              stats={stats}
              establishmentStats={establishmentStats}
              monthlyCollectionsMonth={estMonthlyCollectionsMonth}
              monthlyCollectionsYear={estMonthlyCollectionsYear}
              onMonthlyCollectionsMonthChange={setEstMonthlyCollectionsMonth}
              onMonthlyCollectionsYearChange={setEstMonthlyCollectionsYear}
              monthlyCollectionsStats={estMonthlyCollectionsStats}
              monthlyVolumeMonth={estMonthlyVolumeMonth}
              monthlyVolumeYear={estMonthlyVolumeYear}
              onMonthlyVolumeMonthChange={setEstMonthlyVolumeMonth}
              onMonthlyVolumeYearChange={setEstMonthlyVolumeYear}
              monthlyVolumeStats={estMonthlyVolumeStats}
            />
          )}
          {user?.role === 'COLLECTOR' && (
            <CollectorStatsGrid
              collectorStats={collectorStats}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onMonthChange={setSelectedMonth}
              onYearChange={setSelectedYear}
              monthlyCollectionsMonth={monthlyCollectionsMonth}
              monthlyCollectionsYear={monthlyCollectionsYear}
              onMonthlyCollectionsMonthChange={setMonthlyCollectionsMonth}
              onMonthlyCollectionsYearChange={setMonthlyCollectionsYear}
              monthlyCollectionsStats={monthlyCollectionsStats}
              monthlyVolumeMonth={monthlyVolumeMonth}
              monthlyVolumeYear={monthlyVolumeYear}
              onMonthlyVolumeMonthChange={setMonthlyVolumeMonth}
              onMonthlyVolumeYearChange={setMonthlyVolumeYear}
              monthlyVolumeStats={monthlyVolumeStats}
            />
          )}
        </>
      )}

      {user?.role === 'COLLECTOR' && !hasBaseLocation && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          <p>Cadastre sua localização-base para aceitar e realizar coletas dentro do raio permitido de 50 km.</p>
          <Link href="/profile" className="font-semibold underline">Cadastrar localização</Link>
        </div>
      )}

      {user?.role === 'COLLECTOR' && (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-1 xl:gap-6">
          <AvailableCollectionsCard
            schedules={userSchedules}
            userRole={user?.role || ''}
            hasBaseLocation={hasBaseLocation}
          />
          <RecentRecords records={userRecords} userRole={user?.role || ''} />
        </div>
      )}

      {user?.role === 'ESTABLISHMENT' && (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-6">
          <UnassignedSchedulesCard schedules={establishmentSchedulesWithoutCollector} userRole={user?.role || ''} />
          <RecentRecords records={userRecords} userRole={user?.role || ''} />
        </div>
      )}

      {user?.role === 'CLIENT' && (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2 xl:gap-6">
          <RecentSchedules schedules={userSchedules} userRole={user?.role || ''} hasBaseLocation={hasBaseLocation} />
          <RecentRecords records={userRecords} userRole={user?.role || ''} />
        </div>
      )}
    </div>
  );
}