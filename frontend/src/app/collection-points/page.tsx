'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { collectionPointsApi } from '@/lib/api';
import { CollectionPoint } from '@/types';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Filter,
  MapPin,
  XCircle,
  Edit,
  Trash2,
  Pause,
  Play,
} from 'lucide-react';
import { STATUS_LABELS, STATUS_COLORS, PointStatus } from '@/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import { formatPhoneNumber } from '@/lib/formatPhoneNumber';
import { useDialog } from '@/components/DialogProvider';

interface CollectionPointFormData {
  name: string;
  description?: string;
  address: string;
  neighborhood?: string;
  city: string;
  state: string;
  zipCode?: string;
  capacityLiters?: number;
  contactName?: string;
  contactPhone?: string;
  contactEmail?: string;
  operatingHours?: string;
  acceptedOilTypes?: string;
  latitude?: number;
  longitude?: number;
  locationConfirmed?: boolean;
}

interface LocationCandidate {
  latitude: number;
  longitude: number;
  granularity: string;
  formattedAddress: string;
}

const BaseLocationConfirmationMap = dynamic(
  () => import('@/components/BaseLocationConfirmationMap'),
  { ssr: false },
);

const pointSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(150),
  description: z.string().max(1000).optional(),
  address: z.string().min(5, 'Endereço é obrigatório').max(255),
  neighborhood: z.string().min(2, 'Bairro é obrigatório').max(100),
  city: z.string().min(2, 'Cidade é obrigatória').max(100),
  state: z.string().length(2, 'Estado deve ter 2 caracteres'),
  zipCode: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido (formato: 00000-000)'),
  capacityLiters: z.preprocess(
      (val) => (val === '' || val === null || Number.isNaN(Number(val)) ? undefined : Number(val)),
      z.number().min(1, 'Capacidade mínima é 1L').max(100000, 'Capacidade máxima é 100.000L')
  ),
  contactName: z.string().min(1, 'Nome do contato é obrigatório').max(100),
  contactPhone: z
      .string()
      .min(1, 'Telefone do contato é obrigatório')
      .refine(
          (val) => !val || !val.replace(/\D/g, '') || /^\d{10,11}$/.test(val.replace(/\D/g, '')),
          'Telefone inválido (informe DDD + número, ex: (00) 00000-0000)'
      ),
  contactEmail: z.string().email('E-mail inválido').optional().or(z.literal('')),
  operatingHours: z.string().refine(
      (val) => {
        if (!val) return false;
        try {
          const parsed = JSON.parse(val);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            return Object.keys(parsed).length > 0;
          }
        } catch {
          return false;
        }
        return false;
      },
      'Pelo menos um dia de funcionamento deve ser selecionado'
  ),
  acceptedOilTypes: z.string().refine(
      (val) => {
        if (!val) return false;
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) {
            return parsed.length > 0;
          }
        } catch {
          return false;
        }
        return false;
      },
      'Pelo menos um tipo de óleo deve ser selecionado'
  ),
});

const DAYS_OF_WEEK = [
  { key: 'segunda', label: 'Segunda-feira' },
  { key: 'terca', label: 'Terça-feira' },
  { key: 'quarta', label: 'Quarta-feira' },
  { key: 'quinta', label: 'Quinta-feira' },
  { key: 'sexta', label: 'Sexta-feira' },
  { key: 'sabado', label: 'Sábado' },
  { key: 'domingo', label: 'Domingo' },
] as const;

const OIL_TYPES = [
  { value: 'vegetal', label: 'Óleo Vegetal' },
  { value: 'industrial', label: 'Óleo Industrial' },
  { value: 'animal', label: 'Gordura Animal' },
  { value: 'misto', label: 'Misto' },
] as const;

type DaySchedule = {
  enabled: boolean;
  open: string;
  close: string;
};

type ScheduleMap = Record<string, DaySchedule>;

const buildDefaultSchedule = (): ScheduleMap => ({
  segunda: { enabled: true, open: '08:00', close: '18:00' },
  terca: { enabled: true, open: '08:00', close: '18:00' },
  quarta: { enabled: true, open: '08:00', close: '18:00' },
  quinta: { enabled: true, open: '08:00', close: '18:00' },
  sexta: { enabled: true, open: '08:00', close: '18:00' },
  sabado: { enabled: false, open: '08:00', close: '12:00' },
  domingo: { enabled: false, open: '08:00', close: '12:00' },
});

const serializeSchedule = (schedule: ScheduleMap) => {
  const operatingHours: Record<string, string> = {};
  DAYS_OF_WEEK.forEach(({ key }) => {
    if (schedule[key]?.enabled) {
      operatingHours[key] = `${schedule[key].open}-${schedule[key].close}`;
    }
  });
  return JSON.stringify(operatingHours);
};

export default function CollectionPointsPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const isEstablishment = user?.role === 'ESTABLISHMENT';
  const isAdmin = user?.role === 'ADMIN';
  const isCollector = user?.role === 'COLLECTOR';

  // Redirect COLLECTOR users - they don't have permission to view collection points
  useEffect(() => {
    if (isCollector && !authLoading) {
      toast.error('Você não tem permissão para acessar esta página');
      router.push('/dashboard');
    }
  }, [isCollector, authLoading, router]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PointStatus | 'ALL'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPoint, setEditingPoint] = useState<CollectionPoint | null>(null);
  const [pendingPoint, setPendingPoint] = useState<{
    id?: string;
    data: CollectionPointFormData;
  } | null>(null);
  const [locationCandidate, setLocationCandidate] = useState<LocationCandidate | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const queryClient = useQueryClient();
  const { confirm } = useDialog();

  const pointsQueryKey = isEstablishment ? ['collectionPoints', 'my'] : ['collectionPoints'];

  const handleMutationError = (error: any, action: 'create' | 'update', id?: string, data?: CollectionPointFormData) => {
    const response = error.response?.data;
    const latitude = Number(response?.latitude);
    const longitude = Number(response?.longitude);
    if (
      response?.errorCode === 'LOCATION_CONFIRMATION_REQUIRED'
      && Number.isFinite(latitude)
      && Number.isFinite(longitude)
      && data
    ) {
      setPendingPoint({ id, data });
      setLocationCandidate({
        latitude,
        longitude,
        granularity: response.granularity || 'APPROXIMATE',
        formattedAddress: response.formattedAddress || '',
      });
      setSelectedLocation({ latitude, longitude });
      return;
    }

    const validationErrors = response?.validationErrors;
    const firstValidation = validationErrors ? Object.values(validationErrors)[0] : null;
    toast.error(String(firstValidation || response?.message || `Erro ao ${action === 'create' ? 'criar' : 'atualizar'} ponto de coleta`));
  };

  const { data: pointsData, isLoading } = useQuery({
    queryKey: pointsQueryKey,
    queryFn: () => (isEstablishment ? collectionPointsApi.getMyPointsList() : collectionPointsApi.getAllList()),
    enabled: !isCollector && !authLoading,
  });

  const points: CollectionPoint[] = pointsData?.data || [];

  const filteredPoints = points.filter((point) => {
    const matchesSearch =
        point.name.toLowerCase().includes(search.toLowerCase()) ||
        point.city.toLowerCase().includes(search.toLowerCase()) ||
        point.address.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' || point.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const createMutation = useMutation({
    mutationFn: (data: CollectionPointFormData) => collectionPointsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta criado com sucesso!');
      setIsModalOpen(false);
      setPendingPoint(null);
      setLocationCandidate(null);
      setSelectedLocation(null);
    },
    onError: (error: any, data: CollectionPointFormData) => handleMutationError(error, 'create', undefined, data),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: CollectionPointFormData }) =>
        collectionPointsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta atualizado com sucesso!');
      setIsModalOpen(false);
      setEditingPoint(null);
      setPendingPoint(null);
      setLocationCandidate(null);
      setSelectedLocation(null);
    },
    onError: (error: any, variables: { id: string; data: CollectionPointFormData }) =>
      handleMutationError(error, 'update', variables.id, variables.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => collectionPointsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta excluído com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao excluir ponto de coleta');
    },
  });

  const inactivateMutation = useMutation({
    mutationFn: (id: string) => collectionPointsApi.inactivate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta inativado com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao inativar ponto de coleta');
    },
  });

  const activateMutation = useMutation({
    mutationFn: (id: string) => collectionPointsApi.activate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta reativado com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao reativar ponto de coleta');
    },
  });

  const handleInactivate = async (id: string) => {
    if (await confirm({
      title: 'Inativar ponto de coleta',
      message: 'Tem certeza que deseja inativar este ponto de coleta? Ele não poderá receber novos agendamentos até ser reativado.',
      destructive: true,
    })) {
      inactivateMutation.mutate(id);
    }
  };

  const handleActivate = async (id: string) => {
    if (await confirm({
      title: 'Reativar ponto de coleta',
      message: 'Tem certeza que deseja reativar este ponto de coleta?',
    })) {
      activateMutation.mutate(id);
    }
  };

  const handleSubmit = (data: CollectionPointFormData) => {
    if (editingPoint) {
      updateMutation.mutate({ id: editingPoint.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const confirmLocation = () => {
    if (!pendingPoint || !selectedLocation) return;
    const data = {
      ...pendingPoint.data,
      latitude: selectedLocation.latitude,
      longitude: selectedLocation.longitude,
      locationConfirmed: true,
    };
    if (pendingPoint.id) {
      updateMutation.mutate({ id: pendingPoint.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const closeLocationConfirmation = () => {
    setPendingPoint(null);
    setLocationCandidate(null);
    setSelectedLocation(null);
  };

  const handleEdit = (point: CollectionPoint) => {
    setEditingPoint(point);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: 'Excluir ponto de coleta',
      message: 'Tem certeza que deseja excluir este ponto de coleta?',
      confirmLabel: 'Excluir ponto',
      destructive: true,
    });
    if (confirmed) deleteMutation.mutate(id);
  };

  const openCreateModal = () => {
    if (!isEstablishment) return;
    setEditingPoint(null);
    setIsModalOpen(true);
  };

  return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="page-title">Pontos de Coleta</h1>
            <p className="page-subtitle">
              {isEstablishment ? 'Gerencie seus pontos de coleta de óleo' : 'Gerencie os pontos de coleta de óleo'}
            </p>
          </div>
          {isEstablishment && (
              <button onClick={openCreateModal} className="btn-primary">
                <Plus className="w-4 h-4 mr-2" />
                Novo Ponto
              </button>
          )}
        </div>

        <div className="card">
          <div className="card-body">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                    type="text"
                    placeholder="Buscar por nome, cidade, endereço..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="input pl-10"
                />
              </div>
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as PointStatus | 'ALL')}
                    className="input pl-10 pr-10 appearance-none"
                >
                  <option value="ALL">Todos os status</option>
                  <option value="ACTIVE">Ativo</option>
                  <option value="INACTIVE">Inativo</option>
                  {/*<option value="MAINTENANCE">Manutenção</option>*/}
                  <option value="FULL">Cheio</option>
                  {/*<option value="PENDING_APPROVAL">Pendente Aprovação</option>*/}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body min-w-0 p-4">
            {isLoading ? (
                <div className="flex items-center justify-center h-64">
                  <div className="spinner w-8 h-8"></div>
                </div>
            ) : filteredPoints.length === 0 ? (
              <div className="py-8 text-center text-gray-600">
                <MapPin className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
                <p className="text-lg font-medium">
                  {isEstablishment
                    ? 'Você ainda não possui pontos de coleta cadastrados'
                    : 'Nenhum ponto de coleta encontrado'}
                </p>
                <p className="mt-1 text-base">
                  {isEstablishment
                    ? 'Cadastre seu primeiro ponto de coleta para começar a agendar coletas.'
                    : 'Tente ajustar os filtros ou cadastre um novo ponto'}
                </p>
              </div>
            ) : (
                <div className="grid min-w-0 gap-4 md:grid-cols-2 2xl:grid-cols-3">
                  {filteredPoints.map((point) => (
                    <article key={point.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
                      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="break-words text-lg font-semibold text-gray-900">{point.name}</h2>
                          {point.description && (
                            <p className="mt-1 break-words text-base text-gray-600">{point.description}</p>
                          )}
                        </div>
                        <span className={`badge shrink-0 ${STATUS_COLORS[point.status as PointStatus]}`}>
                          {STATUS_LABELS[point.status as PointStatus]}
                        </span>
                      </div>
                      <p className="mt-3 flex items-start gap-2 break-words text-base text-gray-700">
                        <MapPin className="mt-1 h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                        <span>{[point.address, point.neighborhood, `${point.city}/${point.state}`].filter(Boolean).join(', ')}</span>
                      </p>
                      <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-base">
                        <div>
                          <dt className="text-gray-600">Capacidade</dt>
                          <dd className="font-medium text-gray-900">
                            {point.capacityLiters ? `${point.capacityLiters.toLocaleString('pt-BR')} L` : 'Não informada'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-gray-600">Volume atual</dt>
                          <dd className="font-medium text-gray-900">
                            {/*{point.totalVolumeLiters.toLocaleString('pt-BR')} L*/}
                            {point.totalVolumeLiters && point.totalVolumeLiters > 0 && (
                              <>
                                <span className="text-gray-900 ml-1">{point.totalVolumeLiters.toLocaleString('pt-BR')} L</span>
                              </>
                            )}
                          </dd>
                        </div>
                        <div className="col-span-2" aria-label={`Ocupação do ponto: ${point.fillPercentage.toFixed(0)}%`}>
                          <div
                            role="progressbar"
                            aria-label="Ocupação do ponto"
                            aria-valuemin={0}
                            aria-valuemax={100}
                            aria-valuenow={Math.min(point.fillPercentage, 100)}
                            className="h-2 overflow-hidden rounded-full bg-gray-200"
                          >
                            <div
                              className={`h-full rounded-full transition-all ${
                                point.fillPercentage >= 90
                                  ? 'bg-red-500'
                                  : point.fillPercentage >= 70
                                    ? 'bg-yellow-500'
                                    : 'bg-green-500'
                              }`}
                              style={{ width: `${Math.min(point.fillPercentage, 100)}%` }}
                            />
                          </div>
                          {point.totalVolumeLiters && point.totalVolumeLiters > point.currentVolumeLiters && (
                            <p className="mt-1 text-xs text-gray-500">
                              Total: {point.totalVolumeLiters.toLocaleString('pt-BR')} L
                            </p>
                          )}
                        </div>
                        <div className="col-span-2">
                          <dt className="text-gray-600">Coletor</dt>
                          <dd className="break-words font-medium text-gray-900">{point.collectorName || '(Implementação futura)'}</dd>
                        </div>
                      </dl>
                      <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                        {!isEstablishment && (
                          <Link
                            href={`/collection-points/${point.id}`}
                            className="btn-outline min-h-11 flex-1 text-sm sm:flex-none"
                          >
                            <MapPin className="mr-2 h-4 w-4" aria-hidden="true" />
                            Detalhes
                          </Link>
                        )}
                        {!isEstablishment || point.status !== 'PENDING_APPROVAL' ? (
                          <button
                            type="button"
                            onClick={() => handleEdit(point)}
                            className="btn-outline min-h-11 flex-1 text-sm sm:flex-none"
                          >
                            <Edit className="mr-2 h-4 w-4" aria-hidden="true" />
                            Editar
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn-outline min-h-11 flex-1 cursor-not-allowed text-sm opacity-60 sm:flex-none"
                            title="Aguardando aprovação"
                            disabled
                          >
                            <Edit className="mr-2 h-4 w-4" aria-hidden="true" />
                            Aguardando aprovação
                          </button>
                        )}
                        {isEstablishment && point.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleInactivate(point.id)}
                            disabled={inactivateMutation.isPending}
                            className="btn-outline min-h-11 flex-1 text-sm text-yellow-700 hover:bg-yellow-50 sm:flex-none"
                          >
                            <Pause className="mr-2 h-4 w-4" aria-hidden="true" />
                            Inativar
                          </button>
                        )}
                        {isEstablishment && point.status === 'INACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleActivate(point.id)}
                            disabled={activateMutation.isPending}
                            className="btn-outline min-h-11 flex-1 text-sm text-green-700 hover:bg-green-50 sm:flex-none"
                          >
                            <Play className="mr-2 h-4 w-4" aria-hidden="true" />
                            Reativar
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDelete(point.id)}
                            className="btn-outline min-h-11 flex-1 text-sm text-red-700 hover:bg-red-50 sm:flex-none"
                          >
                            <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                            Excluir
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
            )}
          </div>
        </div>

        {isModalOpen && isEstablishment && (
            <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                  <h3 className="text-lg font-semibold text-gray-900">
                    {editingPoint ? 'Editar Ponto de Coleta' : 'Novo Ponto de Coleta'}
                  </h3>
                  <button
                      onClick={() => setIsModalOpen(false)}
                      className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>
                <CollectionPointForm
                    initialData={editingPoint}
                    onSubmit={handleSubmit}
                    onClose={() => {
                      setIsModalOpen(false);
                      setEditingPoint(null);
                    }}
                    isLoading={createMutation.isPending || updateMutation.isPending}
                />
              </div>
            </div>
        )}
        {locationCandidate && selectedLocation && (
          <div
            className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-point-location-title"
          >
            <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="confirm-point-location-title" className="text-lg font-semibold text-gray-900">
                    Confirme a localização do ponto
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    O endereço foi encontrado apenas de forma aproximada. Clique no mapa para marcar o ponto correto.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fechar confirmação de localização"
                  className="rounded p-1 text-gray-500 hover:bg-gray-100"
                  onClick={closeLocationConfirmation}
                >
                  <XCircle className="h-5 w-5" />
                </button>
              </div>
              {locationCandidate.formattedAddress && (
                <p className="mt-3 text-sm text-gray-700">
                  Sugestão do Google: {locationCandidate.formattedAddress}
                </p>
              )}
              <div className="mt-4">
                <BaseLocationConfirmationMap
                  candidate={locationCandidate}
                  selected={selectedLocation}
                  onSelect={setSelectedLocation}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                Marcador amarelo: sugestão do Google. Marcador azul: localização escolhida. Precisão: {locationCandidate.granularity}.
              </p>
              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button type="button" className="btn-outline" onClick={closeLocationConfirmation}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  onClick={confirmLocation}
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? 'Salvando...'
                    : 'Confirmar localização e salvar'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
  );
}

function CollectionPointForm({
                               initialData,
                               onSubmit,
                               onClose,
                               isLoading,
                             }: {
  initialData: CollectionPoint | null;
  onSubmit: (data: CollectionPointFormData) => void;
  onClose: () => void;
  isLoading: boolean;
}) {
  const [schedules, setSchedules] = useState<ScheduleMap>(buildDefaultSchedule);
  const [selectedOils, setSelectedOils] = useState<string[]>(['vegetal']);

  const {
    register,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<CollectionPointFormData>({
    resolver: zodResolver(pointSchema) as any,
    defaultValues: {
      name: '',
      description: '',
      address: '',
      neighborhood: '',
      city: '',
      state: '',
      zipCode: '',
      capacityLiters: undefined,
      contactName: '',
      contactPhone: '',
      contactEmail: '',
      operatingHours: serializeSchedule(buildDefaultSchedule()),
      acceptedOilTypes: JSON.stringify(['vegetal']),
    },
  });

  useEffect(() => {
    if (initialData) {
      let nextSchedule = buildDefaultSchedule();
      let nextSelectedOils = ['vegetal'];

      if (initialData.operatingHours) {
        try {
          const parsed = JSON.parse(initialData.operatingHours);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            nextSchedule = {
              segunda: { enabled: false, open: '08:00', close: '18:00' },
              terca: { enabled: false, open: '08:00', close: '18:00' },
              quarta: { enabled: false, open: '08:00', close: '18:00' },
              quinta: { enabled: false, open: '08:00', close: '18:00' },
              sexta: { enabled: false, open: '08:00', close: '18:00' },
              sabado: { enabled: false, open: '08:00', close: '12:00' },
              domingo: { enabled: false, open: '08:00', close: '12:00' },
            };
            Object.entries(parsed).forEach(([day, range]) => {
              if (day in nextSchedule && typeof range === 'string' && range.includes('-')) {
                const [open, close] = range.split('-');
                nextSchedule[day] = {
                  enabled: true,
                  open: open.trim() || '08:00',
                  close: close.trim() || '18:00',
                };
              }
            });
          }
        } catch {
          nextSchedule = buildDefaultSchedule();
        }
      }

      if (initialData.acceptedOilTypes) {
        try {
          const parsedOils = JSON.parse(initialData.acceptedOilTypes);
          if (Array.isArray(parsedOils)) {
            nextSelectedOils = parsedOils.map(String);
          }
        } catch {
          nextSelectedOils = ['vegetal'];
        }
      }

      setSchedules(nextSchedule);
      setSelectedOils(nextSelectedOils);
      reset({
        name: initialData.name || '',
        description: initialData.description || '',
        address: initialData.address || '',
        neighborhood: initialData.neighborhood || '',
        city: initialData.city || '',
        state: initialData.state || '',
        zipCode: initialData.zipCode || '',
        capacityLiters: initialData.capacityLiters ?? undefined,
        contactName: initialData.contactName || '',
        contactPhone: formatPhoneNumber(initialData.contactPhone),
        contactEmail: initialData.contactEmail || '',
        operatingHours: serializeSchedule(nextSchedule),
        acceptedOilTypes: JSON.stringify(nextSelectedOils),
      });
    } else {
      const defaultSchedule = buildDefaultSchedule();
      const defaultOils = ['vegetal'];
      reset({
        name: '',
        description: '',
        address: '',
        neighborhood: '',
        city: '',
        state: '',
        zipCode: '',
        capacityLiters: undefined,
        contactName: '',
        contactPhone: '',
        contactEmail: '',
        operatingHours: serializeSchedule(defaultSchedule),
        acceptedOilTypes: JSON.stringify(defaultOils),
      });
      setSchedules(defaultSchedule);
      setSelectedOils(defaultOils);
    }
  }, [initialData, reset]);

  const toggleDay = (dayKey: string) => {
    const nextSchedule = {
      ...schedules,
      [dayKey]: { ...schedules[dayKey], enabled: !schedules[dayKey].enabled },
    };
    setSchedules(nextSchedule);
    setValue('operatingHours', serializeSchedule(nextSchedule), { shouldValidate: true });
  };

  const updateDayTime = (dayKey: string, field: 'open' | 'close', value: string) => {
    const nextSchedule = {
      ...schedules,
      [dayKey]: { ...schedules[dayKey], [field]: value },
    };
    setSchedules(nextSchedule);
    setValue('operatingHours', serializeSchedule(nextSchedule), { shouldValidate: true });
  };

  const toggleOilType = (oilValue: string) => {
    const nextOils = selectedOils.includes(oilValue)
      ? selectedOils.filter((item) => item !== oilValue)
      : [...selectedOils, oilValue];
    setSelectedOils(nextOils);
    setValue('acceptedOilTypes', JSON.stringify(nextOils), { shouldValidate: true });
  };

  const handleFormSubmit = (rawData: CollectionPointFormData) => {
    const cleanPhone = rawData.contactPhone ? rawData.contactPhone.replace(/\D/g, '') : '';

    const operatingHoursObj: Record<string, string> = {};
    DAYS_OF_WEEK.forEach(({ key }) => {
      if (schedules[key]?.enabled) {
        operatingHoursObj[key] = `${schedules[key].open}-${schedules[key].close}`;
      }
    });

    const payload: CollectionPointFormData = {
      ...rawData,
      state: rawData.state.toUpperCase(),
      description: rawData.description?.trim() || undefined,
      neighborhood: rawData.neighborhood?.trim() || undefined,
      zipCode: rawData.zipCode?.trim() || undefined,
      contactName: rawData.contactName?.trim() || undefined,
      contactPhone: cleanPhone || undefined,
      contactEmail: rawData.contactEmail?.trim() || undefined,
      operatingHours: Object.keys(operatingHoursObj).length > 0 ? JSON.stringify(operatingHoursObj) : undefined,
      acceptedOilTypes: selectedOils.length > 0 ? JSON.stringify(selectedOils) : undefined,
    };

    onSubmit(payload);
  };

  return (
      <form onSubmit={handleSubmit(handleFormSubmit)} className="modal-body space-y-4 p-6 max-h-[75vh] overflow-y-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="label">Nome do Ponto *</label>
            <input {...register('name')} className={`input ${errors.name ? 'input-error' : ''}`} placeholder="Nome do ponto de coleta" />
            {errors.name && <p className="error-message">{errors.name.message}</p>}
          </div>

          <div className="md:col-span-2">
            <label className="label">Descrição</label>
            <textarea {...register('description')} className="input" rows={2} placeholder="Descrição do ponto" />
          </div>

          <div className="md:col-span-2">
            <label className="label">Endereço *</label>
            <input {...register('address')} className={`input ${errors.address ? 'input-error' : ''}`} placeholder="Rua, número, complemento" />
            {errors.address && <p className="error-message">{errors.address.message}</p>}
          </div>

          <div>
            <label className="label">Bairro *</label>
            <input {...register('neighborhood')} className={`input ${errors.neighborhood ? 'input-error' : ''}`} placeholder="Bairro" />
            {errors.neighborhood && <p className="error-message">{errors.neighborhood.message}</p>}
          </div>

          <div>
            <label className="label">Cidade *</label>
            <input {...register('city')} className={`input ${errors.city ? 'input-error' : ''}`} placeholder="Cidade" />
            {errors.city && <p className="error-message">{errors.city.message}</p>}
          </div>

          <div>
            <label className="label">Estado *</label>
            <input
                {...register('state')}
                className={`input uppercase ${errors.state ? 'input-error' : ''}`}
                placeholder="UF"
                maxLength={2}
            />
            {errors.state && <p className="error-message">{errors.state.message}</p>}
          </div>

          <div>
            <label className="label">CEP *</label>
            <input
                {...register('zipCode')}
                className={`input ${errors.zipCode ? 'input-error' : ''}`}
                placeholder="00000-000"
                maxLength={9}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, 8);
                  const formatted = value.replace(/(\d{5})(\d)/, '$1-$2');
                  setValue('zipCode', formatted);
                }}
            />
            {errors.zipCode && <p className="error-message">{errors.zipCode.message}</p>}
          </div>

          <div>
            <label className="label">Capacidade (Litros) *</label>
            <input
                {...register('capacityLiters')}
                type="number"
                min="1"
                max="100000"
                className={`input ${errors.capacityLiters ? 'input-error' : ''}`}
                placeholder="1000"
            />
            {errors.capacityLiters && <p className="error-message">{errors.capacityLiters.message}</p>}
          </div>

          <div>
            <label className="label">Nome do Contato *</label>
            <input {...register('contactName')} className={`input ${errors.contactName ? 'input-error' : ''}`} placeholder="Nome do responsável" />
            {errors.contactName && <p className="error-message">{errors.contactName.message}</p>}
          </div>

          <div>
            <label className="label">Telefone do Contato *</label>
            <input
                {...register('contactPhone')}
                className={`input ${errors.contactPhone ? 'input-error' : ''}`}
                placeholder="(00) 00000-0000"
                maxLength={15}
                inputMode="numeric"
                onChange={(e) => {
                  setValue('contactPhone', formatPhoneNumber(e.target.value), { shouldValidate: true });
                }}
            />
            {errors.contactPhone && <p className="error-message">{errors.contactPhone.message}</p>}
          </div>

          <div>
            <label className="label">E-mail do Contato</label>
            <input {...register('contactEmail')} type="email" className="input" placeholder="contato@email.com" />
            {errors.contactEmail && <p className="error-message">{errors.contactEmail.message}</p>}
          </div>

          <div className="md:col-span-2">
            <label className="label">Horário de Funcionamento *</label>
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50/50">
              {DAYS_OF_WEEK.map(({ key, label }) => {
                const day = schedules[key];
                return (
                    <div key={key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <label className="flex items-center gap-2 cursor-pointer select-none min-w-[145px]">
                        <input
                            type="checkbox"
                            checked={day.enabled}
                            onChange={() => toggleDay(key)}
                            className="rounded border-gray-300 text-green-600 focus:ring-green-500"
                        />
                        <span className={`text-sm ${day.enabled ? 'font-medium text-gray-800' : 'text-gray-400'}`}>
                      {label}
                    </span>
                      </label>

                      {day.enabled ? (
                          <div className="flex items-center gap-2">
                            <input
                                type="time"
                                value={day.open}
                                onChange={(e) => updateDayTime(key, 'open', e.target.value)}
                                className="input py-1 px-2 text-sm w-28"
                            />
                            <span className="text-xs text-gray-500">às</span>
                            <input
                                type="time"
                                value={day.close}
                                onChange={(e) => updateDayTime(key, 'close', e.target.value)}
                                className="input py-1 px-2 text-sm w-28"
                            />
                          </div>
                      ) : (
                          <span className="text-xs text-gray-400 italic">Fechado</span>
                      )}
                    </div>
                );
              })}
            </div>
            {errors.operatingHours && <p className="error-message">{errors.operatingHours.message}</p>}
          </div>

          <div className="md:col-span-2">
            <label className="label">Tipos de Óleo Aceitos *</label>
            <div className="flex flex-wrap gap-2 pt-1">
              {OIL_TYPES.map((oil) => {
                const active = selectedOils.includes(oil.value);
                return (
                    <button
                        key={oil.value}
                        type="button"
                        onClick={() => toggleOilType(oil.value)}
                        className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                            active
                                ? 'bg-green-600 text-white border-green-600'
                                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                        }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {oil.label}
                    </button>
                );
              })}
            </div>
            {errors.acceptedOilTypes && <p className="error-message">{errors.acceptedOilTypes.message}</p>}
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" onClick={onClose} className="btn-outline">
            Cancelar
          </button>
          <button type="submit" disabled={isLoading} className="btn-primary">
            {isLoading ? (
                <span className="flex items-center space-x-2">
              <div className="spinner w-4 h-4"></div>
              <span>Salvando...</span>
            </span>
            ) : (
                initialData ? 'Atualizar' : 'Criar'
            )}
          </button>
        </div>
      </form>
  );
}