'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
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
} from 'lucide-react';
import { STATUS_LABELS, STATUS_COLORS, PointStatus } from '@/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';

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
}

const pointSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').max(150),
  description: z.string().max(1000).optional(),
  address: z.string().min(5, 'Endereço é obrigatório').max(255),
  neighborhood: z.string().max(100).optional(),
  city: z.string().min(2, 'Cidade é obrigatória').max(100),
  state: z.string().length(2, 'Estado deve ter 2 caracteres'),
  zipCode: z.string().regex(/^\d{5}-?\d{3}$/, 'CEP inválido').optional().or(z.literal('')),
  capacityLiters: z.preprocess(
      (val) => (val === '' || val === null || Number.isNaN(Number(val)) ? undefined : Number(val)),
      z.number().min(1, 'Capacidade mínima é 1L').max(100000, 'Capacidade máxima é 100.000L').optional()
  ),
  contactName: z.string().max(100).optional(),
  contactPhone: z
      .string()
      .optional()
      .refine(
          (val) => !val || val.replace(/\D/g, '').length === 0 || /^[1-9]\d{9,14}$/.test(val.replace(/\D/g, '')),
          'Telefone inválido (informe DDD + número, ex: (83) 99999-9999)'
      ),
  contactEmail: z.string().email('E-mail inválido').optional().or(z.literal('')),
  operatingHours: z.string().optional(),
  acceptedOilTypes: z.string().optional(),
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
  { value: 'animal', label: 'Gordura Animal' },
  { value: 'industrial', label: 'Óleo Industrial' },
  { value: 'soja', label: 'Soja' },
  { value: 'girassol', label: 'Girassol' },
  { value: 'milho', label: 'Milho' },
  { value: 'canola', label: 'Canola' },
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

const formatPhoneMask = (raw?: string): string => {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

export default function CollectionPointsPage() {
  const { user } = useAuth();
  const isEstablishment = user?.role === 'ESTABLISHMENT';
  const isAdmin = user?.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PointStatus | 'ALL'>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPoint, setEditingPoint] = useState<CollectionPoint | null>(null);
  const queryClient = useQueryClient();

  const pointsQueryKey = isEstablishment ? ['collectionPoints', 'my'] : ['collectionPoints'];

  const { data: pointsData, isLoading } = useQuery({
    queryKey: pointsQueryKey,
    queryFn: () => (isEstablishment ? collectionPointsApi.getMyPointsList() : collectionPointsApi.getAllList()),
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
    },
    onError: (error: any) => {
      const validationErrors = error.response?.data?.validationErrors;
      const firstValidation = validationErrors ? Object.values(validationErrors)[0] : null;
      toast.error(String(firstValidation || error.response?.data?.message || 'Erro ao criar ponto de coleta'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: CollectionPointFormData }) =>
        collectionPointsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: pointsQueryKey });
      toast.success('Ponto de coleta atualizado com sucesso!');
      setIsModalOpen(false);
      setEditingPoint(null);
    },
    onError: (error: any) => {
      const validationErrors = error.response?.data?.validationErrors;
      const firstValidation = validationErrors ? Object.values(validationErrors)[0] : null;
      toast.error(String(firstValidation || error.response?.data?.message || 'Erro ao atualizar ponto de coleta'));
    },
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

  const handleSubmit = (data: CollectionPointFormData) => {
    if (editingPoint) {
      updateMutation.mutate({ id: editingPoint.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (point: CollectionPoint) => {
    setEditingPoint(point);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    if (confirm('Tem certeza que deseja excluir este ponto de coleta?')) {
      deleteMutation.mutate(id);
    }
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
                  <option value="MAINTENANCE">Manutenção</option>
                  <option value="FULL">Cheio</option>
                  <option value="PENDING_APPROVAL">Pendente Aprovação</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="card-body p-0">
            {isLoading ? (
                <div className="flex items-center justify-center h-64">
                  <div className="spinner w-8 h-8"></div>
                </div>
            ) : (
                <div className="table-container">
                  <table className="table">
                    <thead>
                    <tr>
                      <th>Nome</th>
                      <th>Endereço</th>
                      <th>Cidade/Estado</th>
                      <th>Status</th>
                      <th>Capacidade</th>
                      <th>Volume Atual</th>
                      <th>Coletor</th>
                      <th className="text-right">Ações</th>
                    </tr>
                    </thead>
                    <tbody>
                    {filteredPoints.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="text-center py-12 text-gray-500">
                            <MapPin className="w-12 h-12 mx-auto mb-4 text-gray-300" />
                            <p className="text-lg">
                              {isEstablishment
                                  ? 'Você ainda não possui pontos de coleta cadastrados'
                                  : 'Nenhum ponto de coleta encontrado'}
                            </p>
                            <p className="text-sm">
                              {isEstablishment
                                  ? 'Cadastre seu primeiro ponto de coleta para começar a agendar coletas.'
                                  : 'Tente ajustar os filtros ou cadastre um novo ponto'}
                            </p>
                          </td>
                        </tr>
                    ) : (
                        filteredPoints.map((point) => (
                            <tr key={point.id}>
                              <td>
                                <div>
                                  <p className="font-medium text-gray-900">{point.name}</p>
                                  {point.description && (
                                      <p className="text-sm text-gray-500 truncate max-w-xs">{point.description}</p>
                                  )}
                                </div>
                              </td>
                              <td className="text-sm text-gray-600">{point.address}</td>
                              <td className="text-sm text-gray-600">
                                {point.city}/{point.state}
                              </td>
                              <td>
                          <span className={`badge ${STATUS_COLORS[point.status as PointStatus]}`}>
                            {STATUS_LABELS[point.status as PointStatus]}
                          </span>
                              </td>
                              <td className="text-sm text-gray-600">
                                {point.capacityLiters ? `${point.capacityLiters.toLocaleString('pt-BR')} L` : '-'}
                              </td>
                              <td>
                                <div className="flex items-center space-x-2">
                            <span className="text-sm font-medium text-gray-900">
                              {point.currentVolumeLiters.toLocaleString('pt-BR')} L
                            </span>
                                  <div className="w-24 h-2 bg-gray-200 rounded-full overflow-hidden">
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
                                  <span className="text-xs text-gray-500">{point.fillPercentage.toFixed(0)}%</span>
                                </div>
                              </td>
                              <td className="text-sm text-gray-600">{point.collectorName || '-'}</td>
                              <td className="text-right">
                                <div className="flex items-center justify-end space-x-2">
                                  <Link
                                      href={`/collection-points/${point.id}`}
                                      className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                      title="Ver detalhes"
                                  >
                                    <MapPin className="w-5 h-5" />
                                  </Link>
                                  {!isEstablishment || (isEstablishment && point.status !== 'PENDING_APPROVAL') ? (
                                      <button
                                          onClick={() => handleEdit(point)}
                                          className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                                          title="Editar"
                                      >
                                        <Edit className="w-5 h-5" />
                                      </button>
                                  ) : (
                                      <button
                                          className="p-2 rounded-lg text-gray-300 cursor-not-allowed"
                                          title="Aguardando aprovação"
                                          disabled
                                      >
                                        <Edit className="w-5 h-5" />
                                      </button>
                                  )}
                                  {!isEstablishment && (
                                      <button
                                          onClick={() => handleDelete(point.id)}
                                          className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50"
                                          title="Excluir"
                                      >
                                        <Trash2 className="w-5 h-5" />
                                      </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                        ))
                    )}
                    </tbody>
                  </table>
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
      operatingHours: '',
      acceptedOilTypes: '',
    },
  });

  useEffect(() => {
    if (initialData) {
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
        contactPhone: formatPhoneMask(initialData.contactPhone),
        contactEmail: initialData.contactEmail || '',
        operatingHours: initialData.operatingHours || '',
        acceptedOilTypes: initialData.acceptedOilTypes || '',
      });

      if (initialData.operatingHours) {
        try {
          const parsed = JSON.parse(initialData.operatingHours);
          if (parsed && typeof parsed === 'object') {
            const nextSchedule: ScheduleMap = {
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
            setSchedules(nextSchedule);
          }
        } catch {
          setSchedules(buildDefaultSchedule());
        }
      }

      if (initialData.acceptedOilTypes) {
        try {
          const parsedOils = JSON.parse(initialData.acceptedOilTypes);
          if (Array.isArray(parsedOils)) {
            setSelectedOils(parsedOils.map(String));
          }
        } catch {
          setSelectedOils(['vegetal']);
        }
      }
    } else {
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
        operatingHours: '',
        acceptedOilTypes: '',
      });
      setSchedules(buildDefaultSchedule());
      setSelectedOils(['vegetal']);
    }
  }, [initialData, reset]);

  const toggleDay = (dayKey: string) => {
    setSchedules((prev) => ({
      ...prev,
      [dayKey]: { ...prev[dayKey], enabled: !prev[dayKey].enabled },
    }));
  };

  const updateDayTime = (dayKey: string, field: 'open' | 'close', value: string) => {
    setSchedules((prev) => ({
      ...prev,
      [dayKey]: { ...prev[dayKey], [field]: value },
    }));
  };

  const toggleOilType = (oilValue: string) => {
    setSelectedOils((prev) =>
        prev.includes(oilValue) ? prev.filter((item) => item !== oilValue) : [...prev, oilValue]
    );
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
            <label className="label">Nome *</label>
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
            <label className="label">Bairro</label>
            <input {...register('neighborhood')} className="input" placeholder="Bairro" />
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
                placeholder="PB"
                maxLength={2}
            />
            {errors.state && <p className="error-message">{errors.state.message}</p>}
          </div>

          <div>
            <label className="label">CEP</label>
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
            <label className="label">Capacidade (Litros)</label>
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
            <label className="label">Nome do Contato</label>
            <input {...register('contactName')} className="input" placeholder="Nome do responsável" />
          </div>

          <div>
            <label className="label">Telefone do Contato</label>
            <input
                {...register('contactPhone')}
                className={`input ${errors.contactPhone ? 'input-error' : ''}`}
                placeholder="(83) 99999-9999"
                maxLength={15}
                onChange={(e) => {
                  setValue('contactPhone', formatPhoneMask(e.target.value), { shouldValidate: true });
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
            <label className="label">Horário de Funcionamento</label>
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
          </div>

          <div className="md:col-span-2">
            <label className="label">Tipos de Óleo Aceitos</label>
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