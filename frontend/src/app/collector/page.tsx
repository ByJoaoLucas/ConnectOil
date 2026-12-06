'use client';

import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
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
  Filter,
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
} from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { SCHEDULE_STATUS_LABELS, SCHEDULE_STATUS_COLORS, ScheduleStatus } from '@/types';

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
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [statusFilter, setStatusFilter] = useState<ScheduleStatus | 'ALL'>('ALL');
  const [dateFilter, setDateFilter] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [cityFilter, setCityFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [selectedPoint, setSelectedPoint] = useState<CollectionPoint | null>(null);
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

  const schedules: CollectionSchedule[] = (schedulesData?.data || [])
    .filter((schedule: CollectionSchedule) => statusFilter === 'ALL' || schedule.status === statusFilter);
  const points: CollectionPoint[] = pointsData?.data || [];

  // Filter points by status if needed
  const filteredPoints = points.filter(point => {
    const hasScheduleToday = schedules.some(s => s.collectionPointId === point.id && s.scheduledDate === dateFilter);
    return statusFilter === 'ALL' || hasScheduleToday;
  });

  // Group schedules by status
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
  const handleConfirm = (id: string) => {
    if (confirm('Confirmar este agendamento?')) {
      confirmMutation.mutate(id);
    }
  };

  const handleAccept = (id: string) => {
    if (confirm('Aceitar esta coleta?')) {
      acceptMutation.mutate(id);
    }
  };

  const handleStart = (id: string) => {
    if (confirm('Iniciar esta coleta?')) {
      startMutation.mutate(id);
    }
  };

  const handleArrive = (id: string) => {
    if (confirm('Confirmar que você chegou ao ponto de coleta?')) {
      arriveMutation.mutate(id);
    }
  };

  const handleComplete = (id: string) => {
    if (confirm('Finalizar esta coleta? Você será redirecionado para registrar o volume coletado e detalhes.')) {
      router.push(`/collector/complete/${id}`);
    }
  };

  const handleCancel = (id: string) => {
    const reason = prompt('Motivo do cancelamento:');
    if (reason) {
      cancelMutation.mutate({ id, reason });
    }
  };

  // Get point for schedule
  const getPointForSchedule = (schedule: CollectionSchedule) => {
    return points.find(p => p.id === schedule.collectionPointId);
  };

  // Calculate stats
  const stats = {
    totalToday: schedules.length,
    pending: schedulesByStatus.PENDING.length,
    confirmed: schedulesByStatus.CONFIRMED.length,
    inProgress: schedulesByStatus.IN_PROGRESS.length,
    completed: schedulesByStatus.COMPLETED.length,
    totalPoints: points.length,
  };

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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Painel do Coletor</h1>
          <p className="page-subtitle">Gerencie suas coletas do dia - {format(new Date(dateFilter), 'EEEE, dd/MM/yyyy', { locale: ptBR })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="input pl-10 w-48"
            />
          </div>
          <input
            type="text"
            value={cityFilter}
            onChange={(event) => setCityFilter(event.target.value)}
            placeholder="Cidade"
            aria-label="Filtrar por cidade"
            className="input w-40"
          />
          <input
            type="text"
            value={stateFilter}
            onChange={(event) => setStateFilter(event.target.value)}
            placeholder="UF"
            aria-label="Filtrar por estado"
            maxLength={2}
            className="input w-20"
          />
          <button onClick={handleRefresh} disabled={schedulesLoading} className="btn-outline">
            <RefreshCw className={`w-4 h-4 mr-2 ${schedulesLoading ? 'animate-spin' : ''}`} />
            Atualizar
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        <StatCard title="Total Hoje" value={stats.totalToday} icon={<Calendar className="w-5 h-5" />} color="text-blue-600" bgColor="bg-blue-100" />
        <StatCard title="Pendentes" value={stats.pending} icon={<Clock className="w-5 h-5" />} color="text-gray-600" bgColor="bg-gray-100" />
        <StatCard title="Confirmados" value={stats.confirmed} icon={<CheckCircle className="w-5 h-5" />} color="text-blue-600" bgColor="bg-blue-100" />
        <StatCard title="Em Andamento" value={stats.inProgress} icon={<Truck className="w-5 h-5" />} color="text-yellow-600" bgColor="bg-yellow-100" />
        <StatCard title="Concluídos" value={stats.completed} icon={<CheckCircle className="w-5 h-5" />} color="text-green-600" bgColor="bg-green-100" />
        <StatCard title="Pontos Ativos" value={stats.totalPoints} icon={<MapPin className="w-5 h-5" />} color="text-purple-600" bgColor="bg-purple-100" />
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
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">
                        {point.establishmentName || 'Estabelecimento'}
                      </p>
                      <p className="mt-1 text-sm text-gray-600">{point.name}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-800">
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
                    <p className="mt-2 text-xs text-gray-500">Funcionamento: {point.operatingHours}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Filters */}
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ScheduleStatus | 'ALL')}
                className="input pl-10 pr-10 appearance-none"
              >
                <option value="ALL">Todos os status</option>
                <option value="PENDING">Pendente</option>
                <option value="CONFIRMED">Confirmado</option>
                <option value="ASSIGNED">Atribuído</option>
                <option value="EN_ROUTE">A caminho</option>
                <option value="IN_PROGRESS">Em Andamento</option>
                <option value="COMPLETED">Concluído</option>
                <option value="CANCELLED">Cancelado</option>
              </select>
            </div>
            <div className="flex space-x-2">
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
                setSelectedPoint(point);
                setShowPointDetail(Boolean(point));
                setMapCenter(point?.latitude != null && point.longitude != null
                  ? { lat: point.latitude, lng: point.longitude }
                  : null);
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
          schedules={schedules.filter(s => s.collectionPointId === selectedPoint.id)}
          onClose={() => {
            setShowPointDetail(false);
            setSelectedPoint(null);
          }}
        />
      )}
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
  onAccept: (id: string) => void;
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
    <div className="table-container">
      <table className="table">
        <thead>
          <tr>
            <th>Ponto de Coleta</th>
            <th>Endereço</th>
            <th>Horário</th>
            <th>Status</th>
            <th>Volume Est.</th>
            <th className="text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {schedules.map((schedule) => {
            const point = getPointForSchedule(schedule);
            const isActionLoading =
              (schedule.status === 'PENDING' && (schedule.collectorId ? isConfirming : isAccepting)) ||
              (['CONFIRMED', 'ASSIGNED'].includes(schedule.status) && isStarting) ||
              (schedule.status === 'EN_ROUTE' && isArriving) ||
              (['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status) && isCancelling);

            return (
              <tr key={schedule.id} className={schedule.status === 'IN_PROGRESS' ? 'bg-yellow-50' : schedule.status === 'COMPLETED' ? 'bg-green-50' : ''}>
                <td>
                  <div>
                    <p className="font-medium text-gray-900">{schedule.collectionPointName}</p>
                    <p className="text-xs text-gray-500">
                      {point
                        ? `${point.address}, ${point.neighborhood}, ${point.city}/${point.state}`
                        : `${schedule.collectionPointAddress || ''}, ${schedule.collectionPointNeighborhood || ''}, ${schedule.collectionPointCity || ''}/${schedule.collectionPointState || ''}`}
                    </p>
                  </div>
                </td>
                <td className="text-sm text-gray-600 hidden sm:table-cell">
                  {point?.address || schedule.collectionPointAddress}
                </td>
                <td>
                  <div className="flex items-center space-x-1">
                    <Clock className="w-4 h-4 text-gray-400" />
                    <span className="text-sm font-medium text-gray-900">
                      {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}
                    </span>
                  </div>
                </td>
                <td>
                  <span className={`badge ${SCHEDULE_STATUS_COLORS[schedule.status as ScheduleStatus]}`}>
                    {SCHEDULE_STATUS_LABELS[schedule.status as ScheduleStatus]}
                  </span>
                </td>
                <td className="text-sm text-gray-600">
                  {schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : '-'}
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end space-x-2">
                    {schedule.status === 'PENDING' && (
                      <button
                        onClick={() => schedule.collectorId
                          ? onConfirm(schedule.id)
                          : onAccept(schedule.id)}
                        disabled={isActionLoading || !hasBaseLocation}
                        title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                        className="btn-primary text-sm px-3 py-1.5"
                      >
                        <CheckCircle className="w-3.5 h-3.5 mr-1" />
                        {schedule.collectorId ? 'Confirmar' : 'Aceitar coleta'}
                      </button>
                    )}
                    {['CONFIRMED', 'ASSIGNED'].includes(schedule.status) && (
                      <button
                        onClick={() => onStart(schedule.id)}
                        disabled={isActionLoading || !hasBaseLocation}
                        title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                        className="btn-warning text-sm px-3 py-1.5"
                      >
                        <Truck className="w-3.5 h-3.5 mr-1" />
                        Iniciar
                      </button>
                    )}
                    {schedule.status === 'EN_ROUTE' && (
                      <button
                        onClick={() => onArrive(schedule.id)}
                        disabled={isActionLoading || !hasBaseLocation}
                        title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                        className="btn-primary text-sm px-3 py-1.5"
                      >
                        <MapPin className="w-3.5 h-3.5 mr-1" />
                        Cheguei
                      </button>
                    )}
                    {schedule.status === 'IN_PROGRESS' && (
                      <button
                        onClick={() => onComplete(schedule.id)}
                        disabled={isActionLoading || !hasBaseLocation}
                        title={!hasBaseLocation ? 'Cadastre sua localização-base no perfil' : undefined}
                        className="btn-success text-sm px-3 py-1.5"
                      >
                        <CheckCircle className="w-3.5 h-3.5 mr-1" />
                        Concluir
                      </button>
                    )}
                    {['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status) && (
                      <button
                        onClick={() => onCancel(schedule.id)}
                        disabled={isActionLoading}
                        className="btn-danger text-sm px-3 py-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" />
                        Cancelar
                      </button>
                    )}
                    <a
                      href={getDirectionsUrl(point, schedule)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-outline text-sm px-3 py-1.5"
                    >
                      <Navigation className="w-3.5 h-3.5 mr-1" />
                      Rota
                    </a>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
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
                        <span className="block text-xs text-gray-500">{point.name}</span>
                      </span>
                      <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
                        {pointSchedules.length} coleta(s)
                      </span>
                    </span>
                    <span className="mt-1 block text-sm text-gray-500">{address}</span>
                    {point.distanceKm != null && (
                      <span className="mt-2 block text-xs font-medium text-primary-700">
                        {point.distanceKm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km da sua localização-base
                      </span>
                    )}
                    {!hasCoordinates && (
                      <span className="mt-1 block text-xs text-amber-700">Coordenadas não cadastradas</span>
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
        <p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-400">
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
}: {
  point: CollectionPoint;
  schedules: CollectionSchedule[];
  onClose: () => void;
}) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content max-w-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="text-lg font-semibold text-gray-900">{point.name}</h3>
          <button onClick={onClose} className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100">
            <XCircle className="w-5 h-5" />
          </button>
        </div>
        <div className="modal-body p-6">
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
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <Phone className="w-4 h-4 text-gray-400" />
                <span>{point.contactPhone}</span>
              </div>
            )}
            <div className="pt-4 border-t border-gray-200">
              <p className="font-medium text-gray-900 mb-2">Agendamentos Hoje</p>
              {schedules.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhum agendamento</p>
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
                        <p className="text-xs text-gray-500 mt-1">{schedule.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="btn-primary">
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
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
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500">{title}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          </div>
          <div className={`p-2.5 rounded-xl ${bgColor}`}>
            <div className={`${color}`}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}