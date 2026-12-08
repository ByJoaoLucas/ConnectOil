'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { schedulesApi, collectionPointsApi, usersApi } from '@/lib/api';
import { CollectionSchedule, CollectionPoint } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  MapPin,
  Calendar,
  Clock,
  Truck,
  RefreshCw,
  Map,
  List,
  CheckCircle,
  XCircle,
  AlertCircle,
  Navigation,
  MapPin as MapPinIcon,
  Phone,
  User,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Package,
  RotateCcw,
  Archive,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SCHEDULE_STATUS_LABELS, SCHEDULE_STATUS_COLORS, ScheduleStatus } from '@/types';
import AcceptCollectionModal from '@/components/AcceptCollectionModal';
import { useDialog } from '@/components/DialogProvider';

const CollectorMapView = dynamic(() => import('./CollectorMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[450px] items-center justify-center bg-gray-50 text-sm text-gray-500">
      Carregando mapa...
    </div>
  ),
});

interface CollectorDashboardProps {
  autoRefreshInterval?: number;
}

const COLLECTOR_DASHBOARD_REFRESH_INTERVAL = 3000;

export default function CollectorDashboardPage() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { confirm, prompt } = useDialog();
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Status filter categories for collector
  type CollectorStatusFilter = 'ALL' | 'ASSIGNED' | 'EN_ROUTE' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  const [statusFilter, setStatusFilter] = useState<CollectorStatusFilter>('ALL');

  const [dateFilter, setDateFilter] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [selectedPoint, setSelectedPoint] = useState<CollectionPoint | null>(null);
  const [acceptingSchedule, setAcceptingSchedule] = useState<CollectionSchedule | null>(null);
  const [showPointDetail, setShowPointDetail] = useState(false);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const hasBaseLocation = Boolean(user?.baseLocationAddress?.trim());

  // Fetch schedules for current collector
  const {
    data: schedulesData,
    isLoading: schedulesLoading,
    error: schedulesError,
    refetch: refetchSchedules,
  } = useQuery({
    queryKey: ['collectorSchedules', user?.id, dateFilter, cityFilter, stateFilter],
    queryFn: () => schedulesApi.getMySchedules({
      date: dateFilter,
      city: cityFilter.trim() || undefined,
      state: stateFilter.trim() || undefined,
    }),
    enabled: !!user?.id && user.role === 'COLLECTOR',
    refetchInterval: COLLECTOR_DASHBOARD_REFRESH_INTERVAL,
  });

  // Fetch active establishment collection points within the collector's 50 km radius.
  const {
    data: pointsData,
    isLoading: pointsLoading,
    error: pointsError,
    refetch: refetchPoints,
  } = useQuery({
    queryKey: ['collectorPoints', user?.id],
    queryFn: () => collectionPointsApi.getNearby(),
    enabled: !!user?.id && user.role === 'COLLECTOR' && hasBaseLocation,
  });

  const allSchedules: CollectionSchedule[] = schedulesData?.data || [];

  // Helper to determine schedule status category
  const getScheduleCategory = (schedule: CollectionSchedule): CollectorStatusFilter => {
    // PENDING without collectorId are shown in "Coletas Disponíveis" card, not here
    if (schedule.status === 'PENDING' && !schedule.collectorId) return 'ALL'; // Will be filtered out
    // PENDING with collectorId or CONFIRMED -> Atribuídas
    if (schedule.status === 'PENDING' || schedule.status === 'CONFIRMED') return 'ASSIGNED';
    // ASSIGNED status -> Atribuídas
    if (schedule.status === 'ASSIGNED') return 'ASSIGNED';
    if (schedule.status === 'EN_ROUTE') return 'EN_ROUTE';
    if (schedule.status === 'IN_PROGRESS') return 'IN_PROGRESS';
    if (schedule.status === 'COMPLETED') return 'COMPLETED';
    return 'CANCELLED'; // CANCELLED, RESCHEDULED
  };

  // Calculate counts for each status category (excluding available collections)
  const mainSchedules = allSchedules.filter(s => !(s.status === 'PENDING' && !s.collectorId));
  const statusCounts = {
    ALL: mainSchedules.length,
    ASSIGNED: mainSchedules.filter(s => getScheduleCategory(s) === 'ASSIGNED').length,
    EN_ROUTE: mainSchedules.filter(s => getScheduleCategory(s) === 'EN_ROUTE').length,
    IN_PROGRESS: mainSchedules.filter(s => getScheduleCategory(s) === 'IN_PROGRESS').length,
    COMPLETED: mainSchedules.filter(s => getScheduleCategory(s) === 'COMPLETED').length,
    CANCELLED: mainSchedules.filter(s => getScheduleCategory(s) === 'CANCELLED').length,
  };

  // Status filter options for pills with explicit colors
  const statusOptions: {
    value: CollectorStatusFilter;
    label: string;
    icon: React.ReactNode;
    textColor: string;
    bgColor: string;
    badgeBgColor: string;
    badgeTextColor: string;
  }[] = [
    { value: 'ALL', label: 'Todos', icon: <Package className="w-4 h-4" />, textColor: 'text-gray-600', bgColor: 'bg-gray-600', badgeBgColor: 'bg-gray-200', badgeTextColor: 'text-gray-600' },
    { value: 'ASSIGNED', label: 'Atribuídas', icon: <Calendar className="w-4 h-4" />, textColor: 'text-blue-600', bgColor: 'bg-blue-600', badgeBgColor: 'bg-blue-200', badgeTextColor: 'text-blue-600' },
    { value: 'EN_ROUTE', label: 'Em rota', icon: <Navigation className="w-4 h-4" />, textColor: 'text-orange-600', bgColor: 'bg-orange-600', badgeBgColor: 'bg-orange-200', badgeTextColor: 'text-orange-600' },
    { value: 'IN_PROGRESS', label: 'Em andamento', icon: <RotateCcw className="w-4 h-4" />, textColor: 'text-yellow-600', bgColor: 'bg-yellow-600', badgeBgColor: 'bg-yellow-200', badgeTextColor: 'text-yellow-600' },
    { value: 'COMPLETED', label: 'Concluídas', icon: <CheckCircle className="w-4 h-4" />, textColor: 'text-green-600', bgColor: 'bg-green-600', badgeBgColor: 'bg-green-200', badgeTextColor: 'text-green-600' },
    { value: 'CANCELLED', label: 'Canceladas', icon: <Archive className="w-4 h-4" />, textColor: 'text-red-600', bgColor: 'bg-red-600', badgeBgColor: 'bg-red-200', badgeTextColor: 'text-red-600' },
  ];

  // Filter schedules by status category
  const filteredSchedules = mainSchedules.filter((schedule: CollectionSchedule) => {
    if (statusFilter === 'ALL') return true;
    return getScheduleCategory(schedule) === statusFilter;
  });

  // Sort schedules:
  // 1. Open collections (not completed) first, ordered by scheduledDate ascending (nearest first)
  // 2. Completed collections, ordered by completedAt descending (most recent first)
  const sortSchedules = (schedules: CollectionSchedule[]): CollectionSchedule[] => {
    const openStatuses: ScheduleStatus[] = ['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'];
    const completedStatuses: ScheduleStatus[] = ['COMPLETED'];

    const open = schedules.filter(s => openStatuses.includes(s.status as ScheduleStatus));
    const completed = schedules.filter(s => completedStatuses.includes(s.status as ScheduleStatus));
    const others = schedules.filter(s => !openStatuses.includes(s.status as ScheduleStatus) && !completedStatuses.includes(s.status as ScheduleStatus));

    // Sort open by scheduledDate ascending (nearest first)
    open.sort((a, b) => {
      const dateA = parseISO(a.scheduledDate).getTime();
      const dateB = parseISO(b.scheduledDate).getTime();
      return dateA - dateB;
    });

    // Sort completed by completedAt descending (most recent first)
    completed.sort((a, b) => {
      const dateA = a.completedAt ? parseISO(a.completedAt).getTime() : 0;
      const dateB = b.completedAt ? parseISO(b.completedAt).getTime() : 0;
      return dateB - dateA;
    });

    // Others (CANCELLED, RESCHEDULED) - keep original order or sort by scheduledDate
    others.sort((a, b) => {
      const dateA = parseISO(a.scheduledDate).getTime();
      const dateB = parseISO(b.scheduledDate).getTime();
      return dateA - dateB;
    });

    return [...open, ...completed, ...others];
  };

  const schedules = sortSchedules(filteredSchedules);
  const points: CollectionPoint[] = pointsData?.data || [];

  // Filter points by status if needed
  const filteredPoints = points.filter(point => {
    const hasScheduleToday = schedules.some(s => s.collectionPointId === point.id && s.scheduledDate === dateFilter);
    return statusFilter === 'ALL' || hasScheduleToday;
  });

  // Group schedules by status (for stats)
  const schedulesByStatus = {
    PENDING: schedules.filter(s => s.status === 'PENDING'),
    CONFIRMED: schedules.filter(s => s.status === 'CONFIRMED' || s.status === 'ASSIGNED'),
    IN_PROGRESS: schedules.filter(s => s.status === 'IN_PROGRESS'),
    COMPLETED: schedules.filter(s => s.status === 'COMPLETED'),
    CANCELLED: schedules.filter(s => s.status === 'CANCELLED'),
  };

  // Mutations for schedule status changes
  const confirmMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.confirm(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Agendamento confirmado!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao confirmar');
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.accept(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      setAcceptingSchedule(null);
      toast.success('Coleta aceita!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao aceitar coleta');
    },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.start(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Coleta iniciada!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao iniciar');
    },
  });

  const arriveMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.arrive(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Chegada registrada. Informe o volume coletado.');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao registrar chegada');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => schedulesApi.cancel(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Agendamento cancelado!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao cancelar');
    },
  });

  // Manual refresh
  const handleRefresh = useCallback(async () => {
    const results = await Promise.all([refetchSchedules(), refetchPoints()]);
    if (results.some((result) => result.error)) {
      toast.error('Não foi possível atualizar todos os dados. Verifique a conexão e tente novamente.');
      return;
    }
    toast.success('Painel atualizado');
  }, [refetchPoints, refetchSchedules]);

  // Handle schedule actions
  const handleConfirm = async (id: string) => {
    if (await confirm({ title: 'Confirmar agendamento', message: 'Deseja confirmar este agendamento?' })) {
      confirmMutation.mutate(id);
    }
  };

  const handleAccept = (schedule: CollectionSchedule) => {
    setAcceptingSchedule(schedule);
  };

  const handleStart = async (id: string) => {
    if (await confirm({ title: 'Iniciar coleta', message: 'Deseja iniciar esta coleta?', confirmLabel: 'Iniciar coleta' })) {
      startMutation.mutate(id);
    }
  };

  const handleArrive = async (id: string) => {
    if (await confirm({ title: 'Confirmar chegada', message: 'Confirma que você chegou ao ponto de coleta?', confirmLabel: 'Confirmar chegada' })) {
      arriveMutation.mutate(id);
    }
  };

  const handleComplete = async (id: string) => {
    if (await confirm({
      title: 'Finalizar coleta',
      message: 'Você será redirecionado para registrar o volume coletado e os detalhes da coleta.',
      confirmLabel: 'Continuar',
    })) {
      router.push(`/collector/complete/${id}`);
    }
  };

  const handleCancel = async (id: string) => {
    const reason = await prompt({
      title: 'Cancelar agendamento',
      message: 'Informe o motivo do cancelamento.',
      placeholder: 'Motivo do cancelamento',
      confirmLabel: 'Cancelar agendamento',
      destructive: true,
    });
    if (reason) {
      cancelMutation.mutate({ id, reason });
    }
  };

  const selectPoint = (point: CollectionPoint | null) => {
    setSelectedPoint(point);
    setShowPointDetail(Boolean(point));
    setMapCenter(point?.latitude != null && point.longitude != null
      ? { lat: point.latitude, lng: point.longitude }
      : null);
  };

  // Get point for schedule
  const getPointForSchedule = (schedule: CollectionSchedule) => {
    return points.find(p => p.id === schedule.collectionPointId);
  };

  // Calculate stats
  const stats = {
    totalToday: schedules.length,
    pending: schedulesByStatus.PENDING.length,
    inProgress: schedulesByStatus.IN_PROGRESS.length,
    completed: schedulesByStatus.COMPLETED.length,
  };

  // Available collections: PENDING schedules without collector assigned
  const availableSchedules = allSchedules.filter(
    (s) => s.status === 'PENDING' && !s.collectorId
  );

  if (!user || user.role !== 'COLLECTOR') {
    return (
      <div className="card">
        <div className="card-body text-center py-12">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-yellow-500" />
          <h3 className="text-lg font-semibold text-gray-900">Acesso Restrito</h3>
          <p className="text-gray-500 mt-2">Esta página é exclusiva para coletores.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">Painel do Coletor</h1>
          <p className="page-subtitle break-words">Gerencie suas coletas do dia — {format(new Date(dateFilter), 'EEEE, dd/MM/yyyy', { locale: ptBR })}</p>
        </div>
        <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 xl:w-auto xl:grid-cols-[minmax(10rem,auto)_minmax(9rem,12rem)_5rem_auto]">
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="input pl-10"
            />
          </div>
          <input
            type="text"
            value={cityFilter}
            onChange={(event) => setCityFilter(event.target.value)}
            placeholder="Cidade"
            aria-label="Filtrar por cidade"
            className="input"
          />
          <input
            type="text"
            value={stateFilter}
            onChange={(event) => setStateFilter(event.target.value)}
            placeholder="UF"
            aria-label="Filtrar por estado"
            maxLength={2}
            className="input"
          />
          <button onClick={handleRefresh} disabled={schedulesLoading} className="btn-outline w-full whitespace-nowrap">
            <RefreshCw className={`mr-2 h-4 w-4 shrink-0 ${schedulesLoading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <StatCard title="Agendamentos" value={stats.totalToday} icon={<Calendar className="w-5 h-5" />} color="text-blue-600" bgColor="bg-blue-100" />
        <StatCard title="Disponíveis" value={stats.pending} icon={<Clock className="w-5 h-5" />} color="text-gray-600" bgColor="bg-gray-100" />
        <StatCard title="Em Andamento" value={stats.inProgress} icon={<Truck className="w-5 h-5" />} color="text-yellow-600" bgColor="bg-yellow-100" />
        <StatCard title="Concluídos" value={stats.completed} icon={<CheckCircle className="w-5 h-5" />} color="text-green-600" bgColor="bg-green-100" />
      </div>

      {!user.baseLocationAddress ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <p>
            Para realizar coletas, informe sua localização-base no perfil. Sem ela, não é possível validar o raio permitido de 50 km.
          </p>
          <button type="button" className="font-semibold underline" onClick={() => router.push('/profile')}>
            Cadastrar localização
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <p>
            Coletas permitidas em um raio de até 50 km, em linha reta, do endereço-base:
            {' '}{[user.baseLocationAddress, user.baseLocationCity, user.baseLocationState].filter(Boolean).join(', ')}.
          </p>
          <button type="button" className="font-medium underline" onClick={() => router.push('/profile')}>
            Atualizar localização
          </button>
        </div>
      )}

      {/* Coletas Disponíveis */}
      {availableSchedules.length > 0 && (
        <section className="card" aria-labelledby="available-collections-heading">
          <div className="card-header flex items-center justify-between gap-3">
            <div>
              <h2 id="available-collections-heading" className="text-lg font-semibold text-gray-900">
                Coletas Disponíveis
              </h2>
              <p className="text-sm text-gray-500">
              </p>
            </div>
            <Clock className="h-5 w-5 shrink-0 text-primary-600" aria-hidden="true" />
          </div>
          <div className="card-body p-0">
            <div className="space-y-3">
              {availableSchedules.map((schedule) => {
                const point = getPointForSchedule(schedule);
                const address = point
                  ? [point.address, point.neighborhood, `${point.city}/${point.state}`].filter(Boolean).join(', ')
                  : [schedule.collectionPointAddress, schedule.collectionPointNeighborhood, `${schedule.collectionPointCity || ''}/${schedule.collectionPointState || ''}`]
                    .filter(Boolean).join(', ');

                const scheduledDate = parseISO(schedule.scheduledDate);
                const dayName = format(scheduledDate, 'EEEE', { locale: ptBR });
                const formattedDate = format(scheduledDate, 'dd/MM/yyyy', { locale: ptBR });
                const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);
                const distanceKm = point?.distanceKm;

                return (
                  <article
                    key={schedule.id}
                    className="min-w-0 rounded-lg border border-green-200 bg-green-50 p-4"
                  >
                    <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                      <h3 className="min-w-0 break-words text-base font-semibold text-gray-900">
                        {schedule.collectionPointName}
                      </h3>
                      <span className="badge shrink-0 bg-green-100 text-green-800">
                        Disponível
                      </span>
                    </div>
                    <p className="mt-2 break-words text-sm text-gray-700">{address}</p>

                    <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                      {distanceKm != null && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-4 h-4 text-primary-600 shrink-0" />
                          <div>
                            <dt className="text-xs text-gray-500">Distância</dt>
                            <dd className="font-medium text-gray-900">{distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km</dd>
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-primary-600 shrink-0" />
                        <div>
                          <dt className="text-xs text-gray-500">Dia e horário</dt>
                          <dd className="font-medium text-gray-900">{capitalizedDay}, {formattedDate} - {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}</dd>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Package className="w-4 h-4 text-primary-600 shrink-0" />
                        <div>
                          <dt className="text-xs text-gray-500">Volume estimado</dt>
                          <dd className="font-medium text-gray-900">{schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'}</dd>
                        </div>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() => handleAccept(schedule)}
                        disabled={!hasBaseLocation}
                        title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                        className="btn-success min-h-11 flex-1 sm:flex-none text-sm px-4 font-medium"
                      >
                        <CheckCircle className="mr-1 h-4 w-4" />
                        Aceitar coleta
                      </button>
                      <a href={getDirectionsUrl(point, schedule)} target="_blank" rel="noreferrer" className="btn-outline min-h-11 flex-1 sm:flex-none text-sm px-4 font-medium">
                        <Navigation className="mr-1 h-4 w-4" />
                        Rota
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="nearby-establishments-heading">
        <div className="card-header flex items-center justify-between gap-3">
          <div>
            <h2 id="nearby-establishments-heading" className="text-lg font-semibold text-gray-900">
              Estabelecimentos próximos
            </h2>
            <p className="text-sm text-gray-500">Pontos de coleta ativos em até 50 km da sua localização-base</p>
          </div>
          <MapPin className="h-5 w-5 shrink-0 text-primary-600" aria-hidden="true" />
        </div>
        <div className="card-body">
          {pointsLoading ? (
            <div className="flex h-24 items-center justify-center" role="status">
              <div className="spinner h-7 w-7" />
              <span className="sr-only">Buscando estabelecimentos próximos</span>
            </div>
          ) : pointsError ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              Não foi possível buscar os estabelecimentos próximos. Verifique a conexão e tente atualizar o painel.
            </div>
          ) : !hasBaseLocation ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              Cadastre sua localização-base no perfil para buscar estabelecimentos próximos.
            </p>
          ) : points.length === 0 ? (
            <p className="rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm text-gray-700">
              Nenhum estabelecimento foi encontrado em um raio de 50 km da sua localização-base.
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {points.map((point) => (
                <li key={point.id} className="rounded-lg border border-gray-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => selectPoint(point)}
                      className="min-w-0 text-left"
                      aria-label={`Ver informações de ${point.name}`}
                    >
                      <p className="truncate font-semibold text-gray-900">
                        {point.establishmentName || 'Estabelecimento'}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">{point.name}</p>
                    </button>
                    <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-sm font-medium text-green-800">
                      {point.distanceKm?.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km
                    </span>
                  </div>
                  <p className="mt-3 flex items-start gap-2 text-sm text-gray-600">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                    <span>
                      {[point.address, point.neighborhood, `${point.city}/${point.state}`].filter(Boolean).join(', ')}
                    </span>
                  </p>
                  {point.contactName && (
                    <p className="mt-2 text-sm text-gray-600">Contato: {point.contactName}</p>
                  )}
                  {point.contactPhone && (
                    <a
                      className="mt-1 inline-block text-sm font-medium text-primary-700 hover:underline"
                      href={`tel:${point.contactPhone.replace(/\D/g, '')}`}
                    >
                      {point.contactPhone}
                    </a>
                  )}
                  {point.operatingHours && (
                    <p className="mt-2 text-sm text-gray-700">Funcionamento: {formatOperatingHours(point.operatingHours)}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => selectPoint(point)}
                    className="mt-3 text-sm font-medium text-primary-700 hover:underline"
                  >
                    Ver informações e coletas
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="card">
        <div className="card-body p-4 sm:p-6">
          {/* Status Filter Pills */}
          <div className="mb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-gray-600 shrink-0">Status:</span>
              <div className="flex flex-wrap gap-2">
                {statusOptions.map((option) => {
                  const count = statusCounts[option.value];
                  const isActive = statusFilter === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setStatusFilter(option.value)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all ${
                        isActive
                          ? `${option.bgColor} text-white`
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      <span className={option.textColor}>{option.icon}</span>
                      <span>{option.label}</span>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                        isActive ? 'bg-white/30' : `${option.badgeBgColor} ${option.badgeTextColor}`
                      }`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:space-x-2">
              <button
                onClick={() => setViewMode('list')}
                className={`btn ${viewMode === 'list' ? 'btn-primary' : 'btn-outline'}`}
              >
                <List className="w-4 h-4 mr-1" />
                Lista
              </button>
              <button
                onClick={() => setViewMode('map')}
                className={`btn ${viewMode === 'map' ? 'btn-primary' : 'btn-outline'}`}
              >
                <Map className="w-4 h-4 mr-1" />
                Mapa
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="card">
        <div className="card-body p-0">
          {viewMode === 'list' ? (
            <ScheduleListView
              schedules={schedules}
              points={points}
              getPointForSchedule={getPointForSchedule}
              isLoading={schedulesLoading}
              error={schedulesError}
              onRetry={handleRefresh}
              hasBaseLocation={hasBaseLocation}
              onConfirm={handleConfirm}
              onAccept={handleAccept}
              onStart={handleStart}
              onArrive={handleArrive}
              onComplete={handleComplete}
              onCancel={handleCancel}
              isConfirming={confirmMutation.isPending}
              isAccepting={acceptMutation.isPending}
              isStarting={startMutation.isPending}
              isArriving={arriveMutation.isPending}
              isCancelling={cancelMutation.isPending}
            />
          ) : (
            <MapView
              points={points}
              schedules={schedules}
              isLoading={pointsLoading}
              error={pointsError}
              onRetry={handleRefresh}
              hasBaseLocation={hasBaseLocation}
              baseLocation={
                user.baseLocationLatitude != null && user.baseLocationLongitude != null
                  ? { lat: user.baseLocationLatitude, lng: user.baseLocationLongitude }
                  : null
              }
              selectedPoint={selectedPoint}
              onSelectPoint={(point) => {
                selectPoint(point);
              }}
              mapCenter={mapCenter}
            />
          )}
        </div>
      </div>

      {/* Point Detail Modal */}
      {showPointDetail && selectedPoint && (
        <PointDetailModal
          point={selectedPoint}
          schedules={allSchedules.filter(s => s.collectionPointId === selectedPoint.id)}
          hasBaseLocation={hasBaseLocation}
          isActionLoading={confirmMutation.isPending || acceptMutation.isPending
            || startMutation.isPending || arriveMutation.isPending || cancelMutation.isPending}
          onClose={() => selectPoint(null)}
          onConfirm={handleConfirm}
          onAccept={handleAccept}
          onStart={handleStart}
          onArrive={handleArrive}
          onComplete={handleComplete}
          onCancel={handleCancel}
        />
      )}
      <AcceptCollectionModal
        schedule={acceptingSchedule}
        isLoading={acceptMutation.isPending}
        onClose={() => setAcceptingSchedule(null)}
        onConfirm={() => acceptingSchedule && acceptMutation.mutate(acceptingSchedule.id)}
      />
    </div>
  );
}

function ScheduleListView({
  schedules,
  points,
  getPointForSchedule,
  isLoading,
  error,
  onRetry,
  hasBaseLocation,
  onConfirm,
  onAccept,
  onStart,
  onArrive,
  onComplete,
  onCancel,
  isConfirming,
  isAccepting,
  isStarting,
  isArriving,
  isCancelling,
}: {
  schedules: CollectionSchedule[];
  points: CollectionPoint[];
  getPointForSchedule: (schedule: CollectionSchedule) => CollectionPoint | undefined;
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  hasBaseLocation: boolean;
  onConfirm: (id: string) => void;
  onAccept: (schedule: CollectionSchedule) => void;
  onStart: (id: string) => void;
  onArrive: (id: string) => void;
  onComplete: (id: string) => void;
  onCancel: (id: string) => void;
  isConfirming: boolean;
  isAccepting: boolean;
  isStarting: boolean;
  isArriving: boolean;
  isCancelling: boolean;
}) {
  const ITEMS_PER_PAGE = 5;
  const [currentPage, setCurrentPage] = useState(1);
  const totalPages = Math.ceil(schedules.length / ITEMS_PER_PAGE);

  // Reset to first page when schedules change
  // Note: We don't reset when filtering by status because the status filter is handled outside

  // Calculate paginated schedules
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedSchedules = schedules.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center" role="status">
        <div className="spinner w-8 h-8" />
        <span className="sr-only">Carregando agendamentos</span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="py-12 text-center">
        <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-500" />
        <p className="text-gray-700">Não foi possível carregar os agendamentos.</p>
        <button type="button" onClick={onRetry} className="btn-outline mt-4">Tentar novamente</button>
      </div>
    );
  }

  if (schedules.length === 0) {
    return (
      <div className="text-center py-12">
        <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" />
        <p className="text-lg text-gray-500">Nenhum agendamento para os filtros selecionados</p>
        <p className="text-sm text-gray-400">Aproveite o dia livre!</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {paginatedSchedules.map((schedule) => {
        const point = getPointForSchedule(schedule);
        const isActionLoading =
          (schedule.status === 'PENDING' && (schedule.collectorId ? isConfirming : isAccepting)) ||
          (['CONFIRMED', 'ASSIGNED'].includes(schedule.status) && isStarting) ||
          (schedule.status === 'EN_ROUTE' && isArriving) ||
          (['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status) && isCancelling);
        const address = point
          ? [point.address, point.neighborhood, `${point.city}/${point.state}`].filter(Boolean).join(', ')
          : [schedule.collectionPointAddress, schedule.collectionPointNeighborhood, `${schedule.collectionPointCity || ''}/${schedule.collectionPointState || ''}`]
            .filter(Boolean).join(', ');

        // Format date with day name
        const scheduledDate = parseISO(schedule.scheduledDate);
        const dayName = format(scheduledDate, 'EEEE', { locale: ptBR });
        const formattedDate = format(scheduledDate, 'dd/MM/yyyy', { locale: ptBR });
        const capitalizedDay = dayName.charAt(0).toUpperCase() + dayName.slice(1);

        // Distance from point
        const distanceKm = point?.distanceKm;

        return (
          <article
            key={schedule.id}
            className={`min-w-0 rounded-lg border p-4 ${
              schedule.status === 'IN_PROGRESS'
                ? 'border-yellow-300 bg-yellow-50'
                : schedule.status === 'COMPLETED'
                  ? 'border-green-200 bg-green-50'
                  : 'border-gray-200 bg-white'
            }`}
          >
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
              <h3 className="min-w-0 break-words text-base font-semibold text-gray-900">
                {schedule.collectionPointName}
              </h3>
              <span className={`badge shrink-0 ${SCHEDULE_STATUS_COLORS[schedule.status as ScheduleStatus]}`}>
                {SCHEDULE_STATUS_LABELS[schedule.status as ScheduleStatus]}
              </span>
            </div>
            <p className="mt-2 break-words text-sm text-gray-700">{address}</p>

            {/* Info grid: Distance, Date/Time, Volume */}
            <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {distanceKm != null && (
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-primary-600 shrink-0" />
                  <div>
                    <dt className="text-xs text-gray-500">Distância</dt>
                    <dd className="font-medium text-gray-900">{distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km</dd>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-primary-600 shrink-0" />
                <div>
                  <dt className="text-xs text-gray-500">Dia e horário</dt>
                  <dd className="font-medium text-gray-900">{capitalizedDay}, {formattedDate} - {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}</dd>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-primary-600 shrink-0" />
                <div>
                  <dt className="text-xs text-gray-500">Volume estimado</dt>
                  <dd className="font-medium text-gray-900">{schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'}</dd>
                </div>
              </div>
              {point?.operatingHours && (
                <div className="col-span-2 sm:col-span-4 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-500 shrink-0" />
                  <div>
                    <dt className="text-xs text-gray-500">Funcionamento</dt>
                    <dd className="break-words font-medium text-gray-900">{formatOperatingHours(point.operatingHours)}</dd>
                  </div>
                </div>
              )}
            </dl>

            {/* Action Buttons - Improved layout for desktop */}
            <div className="mt-4 flex flex-wrap gap-2 sm:gap-3">
              {schedule.status === 'PENDING' && (
                <button
                  type="button"
                  onClick={() => schedule.collectorId ? onConfirm(schedule.id) : onAccept(schedule)}
                  disabled={isActionLoading || !hasBaseLocation}
                  title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                  className="btn-primary min-h-11 flex-1 sm:flex-none text-sm px-4"
                >
                  <CheckCircle className="mr-1 h-4 w-4" />
                  {schedule.collectorId ? 'Confirmar' : 'Aceitar coleta'}
                </button>
              )}
              {['CONFIRMED', 'ASSIGNED'].includes(schedule.status) && (
                <button type="button" onClick={() => onStart(schedule.id)} disabled={isActionLoading || !hasBaseLocation} title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined} className="btn-warning min-h-11 flex-1 sm:flex-none text-sm px-4">
                  <Truck className="mr-1 h-4 w-6" />
                  Iniciar
                </button>
              )}
              {schedule.status === 'EN_ROUTE' && (
                <button type="button" onClick={() => onArrive(schedule.id)} disabled={isActionLoading || !hasBaseLocation} title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined} className="btn-primary min-h-11 flex-1 sm:flex-none text-sm px-4">
                  <MapPin className="mr-1 h-4 w-4" />
                  Cheguei
                </button>
              )}
              {schedule.status === 'IN_PROGRESS' && (
                <button type="button" onClick={() => onComplete(schedule.id)} disabled={isActionLoading || !hasBaseLocation} title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined} className="btn-success min-h-11 flex-1 sm:flex-none text-sm px-4 font-medium">
                  <CheckCircle className="mr-1 h-4 w-4" />
                  Concluir
                </button>
              )}
              {['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status) && (
                <button type="button" onClick={() => onCancel(schedule.id)} disabled={isActionLoading} className="btn-danger min-h-11 flex-1 sm:flex-none text-sm px-4 font-medium">
                  <XCircle className="mr-1 h-4 w-4" />
                  Cancelar
                </button>
              )}
              <a href={getDirectionsUrl(point, schedule)} target="_blank" rel="noreferrer" className="btn-outline min-h-11 flex-1 sm:flex-none text-sm px-4 font-medium">
                <Navigation className="mr-1 h-4 w-4" />
                Rota
              </a>
            </div>
          </article>
        );
      })}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 p-3 border-t border-gray-200 bg-gray-50 rounded-b-lg">
          <div className="text-sm text-gray-600">
            Mostrando {Math.min(startIndex + ITEMS_PER_PAGE, schedules.length)} de {schedules.length} coletas
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
              className="btn-outline text-sm px-3 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
              Anterior
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  type="button"
                  onClick={() => setCurrentPage(page)}
                  className={`w-8 h-8 rounded-lg text-sm font-medium transition-colors ${
                    page === currentPage
                      ? 'bg-primary-600 text-white'
                      : 'text-gray-600 hover:bg-gray-200'
                  }`}
                  aria-label={`Página ${page}`}
                  aria-current={page === currentPage ? 'page' : undefined}
                >
                  {page}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
              className="btn-outline text-sm px-3 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              aria-label="Próxima página"
            >
              Próxima
              <ChevronRight className="w-4 h-4 ml-1" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MapView({
  points,
  schedules,
  isLoading,
  error,
  onRetry,
  hasBaseLocation,
  baseLocation,
  selectedPoint,
  onSelectPoint,
  mapCenter,
}: {
  points: CollectionPoint[];
  schedules: CollectionSchedule[];
  isLoading: boolean;
  error: unknown;
  onRetry: () => void;
  hasBaseLocation: boolean;
  baseLocation: { lat: number; lng: number } | null;
  selectedPoint: CollectionPoint | null;
  onSelectPoint: (point: CollectionPoint | null) => void;
  mapCenter: { lat: number; lng: number } | null;
}) {
  const pointsWithCoordinates = points.filter(
    (point) => Number.isFinite(point.latitude) && Number.isFinite(point.longitude),
  );

  return (
    <div className="grid gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="overflow-hidden rounded-lg border border-gray-200">
        <CollectorMapView
          points={pointsWithCoordinates}
          selectedPointId={selectedPoint?.id}
          center={mapCenter}
          baseLocation={baseLocation}
          onSelectPoint={onSelectPoint}
        />
      </div>
      <aside className="max-h-[450px] overflow-y-auto rounded-lg border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-4 py-3">
          <h3 className="font-semibold text-gray-900">Estabelecimentos próximos</h3>
          <p className="text-sm text-gray-500">
            {points.length} estabelecimento(s) · {pointsWithCoordinates.length} no mapa
          </p>
        </div>
          {isLoading ? (
            <p role="status" className="p-4 text-sm text-gray-500">Carregando pontos no mapa...</p>
          ) : error ? (
            <div role="alert" className="p-4 text-sm text-red-700">
              Não foi possível carregar os pontos de coleta.
              <button type="button" className="ml-2 underline" onClick={onRetry}>Tentar novamente</button>
            </div>
          ) : !hasBaseLocation ? (
          <p className="p-4 text-sm text-amber-800">Cadastre sua localização-base para buscar estabelecimentos próximos.</p>
        ) : points.length === 0 ? (
          <p className="p-4 text-sm text-gray-500">Nenhum estabelecimento encontrado em um raio de 50 km.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {points.map((point) => {
              const pointSchedules = schedules.filter((schedule) => schedule.collectionPointId === point.id);
              const hasCoordinates = Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
              const address = [point.address, point.neighborhood, `${point.city}/${point.state}`]
                .filter(Boolean)
                .join(', ');
              return (
                <li key={point.id} className="p-4">
                  <button
                    type="button"
                    onClick={() => onSelectPoint(point)}
                    disabled={!hasCoordinates}
                    className="w-full text-left disabled:cursor-default"
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-gray-900">
                          {point.establishmentName || 'Estabelecimento'}
                        </span>
                        <span className="block text-sm text-gray-600">{point.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-sm font-medium text-primary-700">
                        {pointSchedules.length} coleta(s)
                      </span>
                    </span>
                    <span className="mt-1 block text-sm text-gray-500">{address}</span>
                    {point.distanceKm != null && (
                      <span className="mt-2 block text-sm font-medium text-primary-700">
                        {point.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km da sua localização-base
                      </span>
                    )}
                    {!hasCoordinates && (
                      <span className="mt-1 block text-sm text-amber-700">Coordenadas não cadastradas</span>
                    )}
                  </button>
                  {!hasCoordinates && (
                    <a
                      className="mt-2 inline-flex text-sm font-medium text-primary-700 hover:text-primary-800"
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Abrir endereço no Google Maps
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <p className="border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          O mapa utiliza OpenStreetMap e requer conexão com a internet.
        </p>
      </aside>
    </div>
  );
}

function getDirectionsUrl(point: CollectionPoint | undefined, schedule: CollectionSchedule) {
  const latitude = point?.latitude;
  const longitude = point?.longitude;
  const destination = Number.isFinite(latitude) && Number.isFinite(longitude)
    ? `${latitude},${longitude}`
    : [
        point?.address || schedule.collectionPointAddress,
        point?.neighborhood || schedule.collectionPointNeighborhood,
        point?.city || schedule.collectionPointCity,
        point?.state || schedule.collectionPointState,
      ].filter(Boolean).join(', ');
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

function PointDetailModal({
  point,
  schedules,
  onClose,
  hasBaseLocation,
  isActionLoading,
  onConfirm,
  onAccept,
  onStart,
  onArrive,
  onComplete,
  onCancel,
}: {
  point: CollectionPoint;
  schedules: CollectionSchedule[];
  onClose: () => void;
  hasBaseLocation: boolean;
  isActionLoading: boolean;
  onConfirm: (id: string) => void;
  onAccept: (schedule: CollectionSchedule) => void;
  onStart: (id: string) => void;
  onArrive: (id: string) => void;
  onComplete: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content flex max-h-[90vh] max-w-lg flex-col overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="text-lg font-semibold text-gray-900">{point.name}</h3>
          <button onClick={onClose} className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100">
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="modal-body min-h-0 flex-1 overflow-y-auto p-6">
          <div className="space-y-3">
            <div className="flex items-center space-x-2 text-sm text-gray-600">
              <MapPinIcon className="w-4 h-4 text-gray-400" />
              <span>{point.address}, {point.neighborhood}, {point.city}/{point.state}</span>
            </div>
            {point.contactName && (
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <User className="w-4 h-4 text-gray-400" />
                <span>{point.contactName}</span>
              </div>
            )}
            {point.contactPhone && (
              <a href={`tel:${point.contactPhone.replace(/\D/g, '')}`} className="flex items-center space-x-2 text-sm text-primary-700">
                <Phone className="w-4 h-4 text-gray-400" />
                <span>{point.contactPhone}</span>
              </a>
            )}
            {point.description && <p className="text-sm text-gray-600">{point.description}</p>}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <p><span className="text-gray-500">Volume atual:</span> {point.currentVolumeLiters.toLocaleString('pt-BR')} L</p>
              <p><span className="text-gray-500">Capacidade:</span> {point.capacityLiters?.toLocaleString('pt-BR') || 'Não informada'} L</p>
              {point.acceptedOilTypes && (
                <p className="col-span-2"><span className="text-gray-500">Óleos aceitos:</span> {formatOilTypes(point.acceptedOilTypes)}</p>
              )}
              {point.operatingHours && (
                <p className="col-span-2"><span className="text-gray-500">Funcionamento:</span> {formatOperatingHours(point.operatingHours)}</p>
              )}
            </div>
            <div className="pt-4 border-t border-gray-200">
              <p className="font-medium text-gray-900 mb-2">Agendamentos deste ponto</p>
              {schedules.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Nenhum agendamento foi criado para este ponto.
                </p>
              ) : (
                <div className="space-y-2">
                  {schedules.map((schedule) => (
                    <div key={schedule.id} className="p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">{schedule.startTime} - {schedule.endTime || 'Fim do dia'}</span>
                        <span className={`badge ${SCHEDULE_STATUS_COLORS[schedule.status as ScheduleStatus]}`}>
                          {SCHEDULE_STATUS_LABELS[schedule.status as ScheduleStatus]}
                        </span>
                      </div>
                      {schedule.notes && (
                        <p className="text-sm text-gray-600 mt-1">{schedule.notes}</p>
                      )}
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {schedule.status === 'PENDING' && (
                          <button
                            type="button"
                            onClick={() => schedule.collectorId ? onConfirm(schedule.id) : onAccept(schedule)}
                            disabled={isActionLoading || !hasBaseLocation}
                            title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                            className="btn-primary min-h-11 w-full justify-center px-3 text-sm"
                          >
                            {schedule.collectorId ? 'Confirmar agendamento' : 'Aceitar coleta'}
                          </button>
                        )}
                        {['CONFIRMED', 'ASSIGNED'].includes(schedule.status) && (
                          <button type="button" onClick={() => onStart(schedule.id)} disabled={isActionLoading || !hasBaseLocation} className="btn-warning min-h-11 w-full justify-center px-3 text-sm">
                            Iniciar coleta
                          </button>
                        )}
                        {schedule.status === 'EN_ROUTE' && (
                          <button type="button" onClick={() => onArrive(schedule.id)} disabled={isActionLoading || !hasBaseLocation} className="btn-primary min-h-11 w-full justify-center px-3 text-sm">
                            Cheguei ao ponto
                          </button>
                        )}
                        {schedule.status === 'IN_PROGRESS' && (
                          <button type="button" onClick={() => onComplete(schedule.id)} disabled={isActionLoading || !hasBaseLocation} className="btn-success min-h-11 w-full justify-center px-3 text-sm">
                            Registrar coleta
                          </button>
                        )}
                        {['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status) && (
                          <button type="button" onClick={() => onCancel(schedule.id)} disabled={isActionLoading} className="btn-danger min-h-11 w-full justify-center px-3 text-sm">
                            Cancelar
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="modal-footer shrink-0">
          <button type="button" onClick={onClose} className="btn-primary min-h-11 min-w-28 justify-center">
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}

function formatOilTypes(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.join(', ');
  } catch {
    return value;
  }
  return value;
}

function formatOperatingHours(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const dayLabels: Record<string, string> = {
        segunda: 'Segunda-feira',
        terca: 'Terça-feira',
        quarta: 'Quarta-feira',
        quinta: 'Quinta-feira',
        sexta: 'Sexta-feira',
        sabado: 'Sábado',
        domingo: 'Domingo',
      };
      return Object.entries(parsed)
        .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0)
        .map(([day, hours]) => {
          const label = dayLabels[day.toLocaleLowerCase('pt-BR')] || day;
          const readableHours = hours.replace(/\s*-\s*/, ' às ');
          return `${label}: ${readableHours}`;
        })
        .join(' · ') || value;
    }
  } catch {
    return value;
  }
  return value;
}

function StatCard({ title, value, icon, color, bgColor }: {
  title: string;
  value: number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
}) {
  return (
    <div className="card">
      <div className="card-body p-3 sm:p-5">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="break-words text-sm font-medium text-gray-600">{title}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
          </div>
          <div className={`shrink-0 rounded-xl p-2 sm:p-2.5 ${bgColor}`}>
            <div className={`${color}`}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}