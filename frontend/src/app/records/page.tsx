'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { recordsApi, collectionPointsApi } from '@/lib/api';
import { CollectionRecord, CollectionPoint } from '@/types';
import toast from 'react-hot-toast';
import {
  Search,
  Filter,
  Package,
  Calendar,
  Clock,
  Truck,
  MapPin,
  XCircle,
  Edit,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  CheckCircle,
  RotateCcw,
  Navigation,
  ShieldCheck,
  AlertCircle,
  Package as PackageIcon,
  Calendar as CalendarIcon,
  AlertCircle as AlertCircleIcon,
  ShieldCheck as ShieldCheckIcon,
} from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useAuth } from '@/contexts/AuthContext';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

interface RecordFormData {
  collectionPointId: string;
  collectionDate: string;
  volumeCollectedLiters: number;
  oilType?: string;
  containerCount?: number;
  containerType?: string;
  qualityRating?: number;
  temperatureCelsius?: number;
  phLevel?: number;
  contaminationPercentage?: number;
  photos?: string;
  notes?: string;
}

interface CreateRecordRequest extends Omit<RecordFormData, 'photos'> {
  collectorId: string;
  photos?: string[];
  scheduleId?: string;
}

interface UpdateRecordRequest extends Omit<RecordFormData, 'photos'> {
  photos?: string[];
}

const recordSchema = z.object({
  collectionPointId: z.string().uuid('Selecione um ponto de coleta válido'),
  collectionDate: z.string().min(1, 'Data da coleta é obrigatória'),
  volumeCollectedLiters: z.number().min(0.1, 'Volume deve ser maior que 0'),
  oilType: z.string().optional(),
  containerCount: z.number().min(1).optional(),
  containerType: z.string().optional(),
  qualityRating: z.number().min(1).max(5).optional(),
  temperatureCelsius: z.number().optional(),
  phLevel: z.number().min(0).max(14).optional(),
  contaminationPercentage: z.number().min(0).max(100).optional(),
  photos: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

// StatsCard component (copied from dashboard/page.tsx)
function StatsCard({ title, value, icon, color, bgColor, extra }: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
  extra?: React.ReactNode;
}) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
            {extra}
          </div>
          <div className={`p-3 rounded-xl ${bgColor}`}>
            <div className={`${color}`}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function RecordsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const isCollector = user?.role === 'COLLECTOR';
  const isEstablishment = user?.role === 'ESTABLISHMENT';
  const [search, setSearch] = useState('');
  const [pointFilter, setPointFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CollectionRecord | null>(null);
  const queryClient = useQueryClient();

  // Month/Year filter for monthly card (ADMIN only)
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().getMonth() + 1); // 1-12
  const [selectedYear, setSelectedYear] = useState(() => new Date().getFullYear());

  // Query keys and API based on role
  const recordsQueryKey = isEstablishment ? ['records', 'establishment'] : ['records'];

  // Helper to format date as LocalDateTime string (yyyy-MM-dd'T'HH:mm:ss) for Spring backend
  const formatLocalDateTime = (date: Date): string => {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  };

  // Fetch confirmed/historical records for ESTABLISHMENT (last 24 months)
  const { data: historyData, isLoading: historyLoading } = useQuery({
    queryKey: isEstablishment ? ['records', 'establishment', 'history'] : ['records'],
    queryFn: () => {
      if (isEstablishment) {
        const end = new Date();
        const start = new Date();
        start.setMonth(start.getMonth() - 24);
        return recordsApi.getEstablishmentHistory(
          formatLocalDateTime(start),
          formatLocalDateTime(end)
        );
      }
      return recordsApi.getAllList();
    },
  });

  // Fetch pending confirmation records for ESTABLISHMENT (no date filter needed)
  // NOTE: Backend sets confirmationCode=null for security, so we track these separately
  const { data: pendingData, isLoading: pendingLoading } = useQuery({
    queryKey: ['records', 'establishment', 'pending'],
    queryFn: () => recordsApi.getPendingEstablishmentConfirmations(),
    enabled: isEstablishment,
  });

  const isLoading = isEstablishment ? (historyLoading || pendingLoading) : historyLoading;

  // Combine records from both sources for ESTABLISHMENT
  // - pendingRecords: awaiting confirmation (backend sets confirmationCode=null for security)
  // - historyRecords: all records in date range (both confirmed and unconfirmed)
  // We deduplicate by ID, preferring history records (which have confirmationCode)
  // But we mark pending records as awaiting confirmation via a Set of IDs
  const historyRecords: CollectionRecord[] = historyData?.data || [];
  const pendingRecords: CollectionRecord[] = pendingData?.data || [];
  const pendingRecordIds = new Set(pendingRecords.map((r: CollectionRecord) => r.id));

  const allRecords = isEstablishment
    ? [...historyRecords, ...pendingRecords].filter(
        (record, index, self) => index === self.findIndex((r) => r.id === record.id)
      )
    : historyRecords;

  const { data: pointsData } = useQuery({
    queryKey: ['collectionPoints'],
    queryFn: () => collectionPointsApi.getAllList(),
  });

  const records = allRecords;
  const points = pointsData?.data || [];

  // Status types for records
  type RecordStatus = 'ALL' | 'AWAITING_CONFIRMATION' | 'CONFIRMED';

  const [statusFilter, setStatusFilter] = useState<RecordStatus>('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, pointFilter, dateFilter, statusFilter, isEstablishment]);

  // Helper to determine record status based on record fields
  // Records don't have direct schedule status, we infer from record fields
  const getRecordStatus = (record: CollectionRecord): RecordStatus => {
    // CONFIRMED: explicitly confirmed by establishment OR verified by manager
    // scheduleCompleted alone does NOT mean establishment confirmed - it only means collector finished the route
    if (record.establishmentConfirmed || record.verifiedByManager) {
      return 'CONFIRMED';
    }
    // AWAITING_CONFIRMATION: has confirmation code but not yet confirmed/verified
    // Also covers records from pending endpoint (tracked via pendingRecordIds)
    if (pendingRecordIds.has(record.id) ||
        (record.confirmationCode && !record.establishmentConfirmed && !record.verifiedByManager)) {
      return 'AWAITING_CONFIRMATION';
    }
    return 'ALL'; // No confirmation code yet (or not yet collected)
  };

  // Calculate counts for each status
  const statusCounts = {
    ALL: records.length,
    AWAITING_CONFIRMATION: records.filter((r: CollectionRecord) => getRecordStatus(r) === 'AWAITING_CONFIRMATION').length,
    CONFIRMED: records.filter((r: CollectionRecord) => getRecordStatus(r) === 'CONFIRMED').length,
  };

  // Status options with explicit colors for active/inactive states
  const statusOptions = [
    { value: 'ALL' as RecordStatus, label: 'Todos', Icon: PackageIcon, textColor: 'text-gray-600', bgColor: 'bg-gray-600', badgeBgColor: 'bg-gray-200', badgeTextColor: 'text-gray-600' },
    { value: 'AWAITING_CONFIRMATION' as RecordStatus, label: 'Aguardando confirmação', Icon: AlertCircleIcon, textColor: 'text-yellow-600', bgColor: 'bg-yellow-600', badgeBgColor: 'bg-yellow-200', badgeTextColor: 'text-yellow-600' },
    { value: 'CONFIRMED' as RecordStatus, label: 'Confirmadas', Icon: ShieldCheckIcon, textColor: 'text-green-600', bgColor: 'bg-green-600', badgeBgColor: 'bg-green-200', badgeTextColor: 'text-green-600' },
  ];

  const filteredRecords = records.filter((record: CollectionRecord) => {
    const matchesSearch =
      record.collectionPointName?.toLowerCase().includes(search.toLowerCase()) ||
      record.collectorName?.toLowerCase().includes(search.toLowerCase()) ||
      record.notes?.toLowerCase().includes(search.toLowerCase());
    const matchesPoint = !pointFilter || record.collectionPointId === pointFilter;
    const matchesDate = !dateFilter || record.collectionDate <= dateFilter + 'T23:59:59';
    const matchesStatus = statusFilter === 'ALL' || getRecordStatus(record) === statusFilter;
    return matchesSearch && matchesPoint && matchesDate && matchesStatus;
  });

  // Sort records by collectionDate descending (most recent first)
  const sortedRecords = [...filteredRecords].sort((a, b) => {
    const dateA = new Date(a.collectionDate).getTime();
    const dateB = new Date(b.collectionDate).getTime();
    return dateB - dateA;
  });

  // Pagination
  const totalPages = Math.ceil(sortedRecords.length / ITEMS_PER_PAGE);
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedRecords = sortedRecords.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  // Render content based on state
  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="spinner w-8 h-8"></div>
        </div>
      );
    }
    if (sortedRecords.length === 0) {
      return (
        <div className="py-8 text-center text-gray-600">
          <Package className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
          <p className="text-lg font-medium">Nenhum registro encontrado</p>
          <p className="mt-1 text-base">Tente ajustar os filtros ou cadastre um novo registro</p>
        </div>
      );
    }
    if (paginatedRecords.length === 0) {
      // Page out of bounds - go to first page
      return (
        <div className="py-8 text-center text-gray-600">
          <Package className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
          <p className="text-lg font-medium">Nenhum registro nesta página</p>
          <p className="mt-1 text-base">A página solicitada não existe.</p>
          <button
            type="button"
            onClick={() => setCurrentPage(1)}
            className="btn-primary mt-4"
          >
            Ir para a primeira página
          </button>
        </div>
      );
    }
    return (
      <div className="space-y-4">
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {paginatedRecords.map((record: CollectionRecord) => {
          const isVerified = record.verifiedByManager;
          const isConfirmed = record.establishmentConfirmed || record.verifiedByManager;
          const isPendingConfirmation = (pendingRecordIds.has(record.id) ||
              (record.confirmationCode && !record.establishmentConfirmed && !record.verifiedByManager));
          const badgeColor = isVerified ? 'badge-success' : isConfirmed ? 'badge-success' : isPendingConfirmation ? 'badge-info' : 'badge-warning';
          const badgeLabel = isVerified ? 'Verificado' : isConfirmed ? 'Confirmada' : isPendingConfirmation ? 'Aguardando Confirmação' : 'Pendente';
          const verificationLabel = isVerified ? 'Sim (Gerente)' : isConfirmed ? 'Sim (Estabelecimento)' : isPendingConfirmation ? 'Pendente (Estabelecimento)' : 'Não';

          return (
            <article key={record.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
              <h2 className="min-w-0 break-words text-lg font-semibold text-gray-900">
                {record.collectionPointName}
              </h2>
              <span className={badgeColor}>{badgeLabel}</span>
            </div>
            <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-base">
              <div>
                <dt className="text-gray-600">Coletor</dt>
                <dd className="break-words font-medium text-gray-900">{record.collectorName || 'Não informado'}</dd>
              </div>
              <div>
                <dt className="text-gray-600">Data e hora</dt>
                <dd className="break-words font-medium text-gray-900">
                  {format(new Date(record.collectionDate), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                </dd>
              </div>
              <div>
                <dt className="text-gray-600">Volume</dt>
                <dd className="font-medium text-gray-900">{record.volumeCollectedLiters.toLocaleString('pt-BR')} L</dd>
              </div>
              <div>
                <dt className="text-gray-600">Tipo de óleo</dt>
                <dd className="break-words font-medium capitalize text-gray-900">{record.oilType || 'Não informado'}</dd>
              </div>
              <div>
                <dt className="text-gray-600">Qualidade</dt>
                <dd>
                  {record.qualityRating ? (
                    <span className="font-medium text-gray-900" aria-label={`Qualidade ${record.qualityRating} de 5`}>
                      <span className="text-yellow-500" aria-hidden="true">{'★'.repeat(record.qualityRating)}</span>
                      <span className="text-gray-300" aria-hidden="true">{'★'.repeat(5 - record.qualityRating)}</span>
                      <span className="ml-1">{record.qualityRating}/5</span>
                    </span>
                  ) : (
                    <span className="text-gray-700">Não avaliada</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-gray-600">Verificação</dt>
                <dd className="font-medium text-gray-900">{verificationLabel}</dd>
              </div>
              {((user?.role === 'ADMIN' || (user?.role === 'COLLECTOR' && record.collectorId === user?.id)) && record.confirmationCode) && (
                <div className="col-span-2">
                  <dt className="text-gray-600">Código de Confirmação</dt>
                  <dd className="font-mono font-medium text-primary-700 bg-primary-50 px-2 py-1 rounded inline-block">{record.confirmationCode}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
              <Link
                href={record.scheduleId ? `/schedules/${record.scheduleId}` : `/records/${record.id}`}
                className="btn-outline min-h-11 flex-1 text-sm sm:flex-none"
              >
                <Eye className="mr-2 h-4 w-4" aria-hidden="true" />
                Detalhes
              </Link>
              {!record.establishmentConfirmed && !record.scheduleCompleted && !record.confirmationCode && !isEstablishment && (
                <button type="button" onClick={() => handleEdit(record)} className="btn-outline min-h-11 flex-1 text-sm sm:flex-none">
                  <Edit className="mr-2 h-4 w-4" aria-hidden="true" />
                  Editar
                </button>
              )}
            </div>
          </article>
          );
        })}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-gray-200 bg-gray-50 rounded-lg">
          <div className="text-sm text-gray-600">
            Mostrando {Math.min(startIndex + ITEMS_PER_PAGE, sortedRecords.length)} de {sortedRecords.length} coletas
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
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
              onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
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
  };

  // Admin stats calculations (using all records, not filtered)
  const totalRecords = records.length;
  const monthlyRecords = records.filter((record: CollectionRecord) => {
    const recordDate = new Date(record.collectionDate);
    return recordDate.getMonth() + 1 === selectedMonth && recordDate.getFullYear() === selectedYear;
  }).length;

  const createMutation = useMutation({
    mutationFn: (data: CreateRecordRequest) => recordsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['records', 'establishment', 'history'] });
      queryClient.invalidateQueries({ queryKey: ['records', 'establishment', 'pending'] });
      queryClient.invalidateQueries({ queryKey: ['establishmentPendingConfirmations'] });
      toast.success('Registro de coleta criado com sucesso!');
      setIsModalOpen(false);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao criar registro');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateRecordRequest }) =>
      recordsApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['records', 'establishment', 'history'] });
      queryClient.invalidateQueries({ queryKey: ['records', 'establishment', 'pending'] });
      queryClient.invalidateQueries({ queryKey: ['establishmentPendingConfirmations'] });
      toast.success('Registro atualizado com sucesso!');
      setIsModalOpen(false);
      setEditingRecord(null);
    },
    onError: (error: any) => {
      const errorCode = error.response?.data?.errorCode;
      const errorMessage = error.response?.data?.message;
      if (errorCode === 'RECORD_COMPLETED') {
        toast.error('Este registro não pode ser editado pois já foi confirmado pelo estabelecimento ou concluído.');
      } else if (errorMessage) {
        toast.error(errorMessage);
      } else {
        toast.error('Erro ao atualizar registro');
      }
    },
  });

  const handleSubmit = (data: RecordFormData) => {
    const cleanData = { ...data };
    // Convert comma-separated photos string to array for backend
    const photosArray = cleanData.photos
      ? cleanData.photos.split(',').map(p => p.trim()).filter(p => p.length > 0)
      : [];
    // Ensure datetime has seconds for backend LocalDateTime parsing
    const collectionDate = cleanData.collectionDate.length === 16
      ? cleanData.collectionDate + ':00'
      : cleanData.collectionDate;

    if (editingRecord) {
      // For updates, don't include collectorId (not needed, backend uses existing record)
      const requestData: UpdateRecordRequest = {
        ...cleanData,
        photos: photosArray,
        collectionDate,
      };
      updateMutation.mutate({ id: editingRecord.id, data: requestData });
    } else {
      // For creates, include collectorId from logged-in user
      const requestData: CreateRecordRequest = {
        ...cleanData,
        photos: photosArray,
        collectorId: user?.id || '',
        collectionDate,
      };
      createMutation.mutate(requestData);
    }
  };

  const handleEdit = (record: CollectionRecord) => {
    setEditingRecord(record);
    setIsModalOpen(true);
  };

  const openCreateModal = () => {
    setEditingRecord(null);
    setIsModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Registros de Coleta</h1>
          <p className="page-subtitle">Gerencie os registros de coleta de óleo</p>
        </div>
      </div>

      {/* Admin Stats Cards */}
      {isAdmin && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <StatsCard
            title="Total de coletas"
            value={totalRecords}
            icon={<Package className="w-6 h-6" />}
            color="text-indigo-600"
            bgColor="bg-indigo-100"
          />
          <StatsCard
            title="Coletas no mês"
            value={monthlyRecords}
            icon={<Calendar className="w-6 h-6" />}
            color="text-blue-600"
            bgColor="bg-blue-100"
            extra={
              <div className="flex items-center gap-2 mt-2">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="input input-sm w-auto"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => (
                    <option key={month} value={month}>
                      {month.toString().padStart(2, '0')}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="input input-sm w-auto"
                >
                  {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>
            }
          />
        </div>
      )}

      
      <div className="card">
        <div className="card-body">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar por ponto, coletor, observações..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-10"
              />
            </div>
            {!isEstablishment && (
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <select
                  value={pointFilter}
                  onChange={(e) => setPointFilter(e.target.value)}
                  className="input pl-10 pr-10 appearance-none"
                >
                  <option value="">Todos os pontos</option>
                  {points.map((point: CollectionPoint) => (
                    <option key={point.id} value={point.id}>
                      {point.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="input pl-10"
                placeholder="Data"
              />
            </div>
          </div>
        </div>
      </div>
      {/* Status Filter Pills */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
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
                <span className={option.textColor}><option.Icon className="w-4 h-4" /></span>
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

      <div className="card">
        <div className="card-body min-w-0 p-4">
          {renderContent()}
        </div>
      </div>

      {isModalOpen && (
        <div className="modal-overlay" onClick={() => setIsModalOpen(false)}>
          <div className="modal-content max-w-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingRecord ? 'Editar Registro de Coleta' : 'Novo Registro de Coleta'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <RecordForm
              initialData={editingRecord}
              points={points}
              onSubmit={handleSubmit}
              onClose={() => {
                setIsModalOpen(false);
                setEditingRecord(null);
              }}
              isLoading={createMutation.isPending || updateMutation.isPending}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function RecordForm({
  initialData,
  points,
  onSubmit,
  onClose,
  isLoading,
}: {
  initialData: CollectionRecord | null;
  points: CollectionPoint[];
  onSubmit: (data: RecordFormData) => void;
  onClose: () => void;
  isLoading: boolean;
}) {
  const activePoints = points.filter(p => p.status === 'ACTIVE');
  const selectedPoint = initialData ? activePoints.find(p => p.id === initialData.collectionPointId) : null;

  // Compute default values based on initialData
  const getDefaultValues = (): RecordFormData => {
    if (initialData) {
      return {
        collectionPointId: initialData.collectionPointId,
        collectionDate: initialData.collectionDate.slice(0, 16),
        volumeCollectedLiters: initialData.volumeCollectedLiters,
        oilType: initialData.oilType || '',
        containerCount: initialData.containerCount,
        containerType: initialData.containerType || '',
        qualityRating: initialData.qualityRating,
        temperatureCelsius: initialData.temperatureCelsius,
        phLevel: initialData.phLevel,
        contaminationPercentage: initialData.contaminationPercentage,
        photos: Array.isArray(initialData.photos) ? initialData.photos.join(', ') : (initialData.photos || ''),
        notes: initialData.notes || '',
      };
    }
    return {
      collectionPointId: '',
      collectionDate: new Date().toISOString().slice(0, 16),
      volumeCollectedLiters: 0,
      oilType: '',
      containerCount: undefined,
      containerType: '',
      qualityRating: undefined,
      temperatureCelsius: undefined,
      phLevel: undefined,
      contaminationPercentage: undefined,
      photos: '',
      notes: '',
    };
  };

  const { register, handleSubmit, formState: { errors } } = useForm<RecordFormData>({
    resolver: zodResolver(recordSchema),
    defaultValues: getDefaultValues(),
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="modal-body space-y-4 p-6 max-h-[80vh] overflow-y-auto">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="label">Ponto de Coleta *</label>
          {initialData ? (
            <>
              <div className="input bg-gray-50 cursor-not-allowed">
                {selectedPoint ? `${selectedPoint.name} - ${selectedPoint.city}/${selectedPoint.state}` : 'Ponto não encontrado'}
              </div>
              <p className="text-xs text-gray-500 mt-1">O ponto de coleta não pode ser alterado após a criação.</p>
              <input type="hidden" {...register('collectionPointId')} />
            </>
          ) : (
            <>
              <select {...register('collectionPointId')} className={`input ${errors.collectionPointId ? 'input-error' : ''}`}>
                <option value="">Selecione um ponto</option>
                {activePoints.map((point) => (
                  <option key={point.id} value={point.id}>
                    {point.name} - {point.city}/{point.state}
                  </option>
                ))}
              </select>
              {errors.collectionPointId && <p className="error-message">{errors.collectionPointId.message}</p>}
            </>
          )}
        </div>

        <div>
          <label className="label">Data/Hora da Coleta *</label>
          <input
            type="datetime-local"
            {...register('collectionDate')}
            className={`input ${errors.collectionDate ? 'input-error' : ''}`}
          />
          {errors.collectionDate && <p className="error-message">{errors.collectionDate.message}</p>}
        </div>

        <div>
          <label className="label">Volume Coletado (L) *</label>
          <input
            type="number"
            step="0.1"
            min="0.1"
            {...register('volumeCollectedLiters', { valueAsNumber: true })}
            className={`input ${errors.volumeCollectedLiters ? 'input-error' : ''}`}
            placeholder="Ex: 500"
          />
          {errors.volumeCollectedLiters && <p className="error-message">{errors.volumeCollectedLiters.message}</p>}
        </div>

        <div>
          <label className="label">Tipo de Óleo</label>
          <select {...register('oilType')} className="input">
            <option value="">Selecione</option>
            <option value="vegetal">Vegetal</option>
            <option value="animal">Animal</option>
            <option value="industrial">Industrial</option>
            <option value="misto">Misto</option>
          </select>
        </div>

        <div>
          <label className="label">Quantidade de Recipientes</label>
          <input
            type="number"
            min="1"
            {...register('containerCount', { valueAsNumber: true })}
            className="input"
            placeholder="Ex: 5"
          />
        </div>

        <div>
          <label className="label">Tipo de Recipiente</label>
          <input {...register('containerType')} className="input" placeholder="Ex: Tambor 200L" />
        </div>

        <div>
          <label className="label">Avaliação de Qualidade (1-5)</label>
          <select {...register('qualityRating', { valueAsNumber: true })} className="input">
            <option value="">Selecione</option>
            <option value={1}>1 - Ruim</option>
            <option value={2}>2 - Regular</option>
            <option value={3}>3 - Bom</option>
            <option value={4}>4 - Muito Bom</option>
            <option value={5}>5 - Excelente</option>
          </select>
        </div>

        <div>
          <label className="label">Temperatura (°C)</label>
          <input
            type="number"
            step="0.1"
            {...register('temperatureCelsius', { valueAsNumber: true })}
            className="input"
            placeholder="Ex: 25.5"
          />
        </div>

        <div>
          <label className="label">pH</label>
          <input
            type="number"
            step="0.1"
            min="0"
            max="14"
            {...register('phLevel', { valueAsNumber: true })}
            className="input"
            placeholder="Ex: 7.0"
          />
        </div>

        <div>
          <label className="label">Contaminação (%)</label>
          <input
            type="number"
            min="0"
            max="100"
            {...register('contaminationPercentage', { valueAsNumber: true })}
            className="input"
            placeholder="Ex: 5"
          />
        </div>

        <div className="md:col-span-2">
          <label className="label">Fotos (URLs separadas por vírgula)</label>
          <input {...register('photos')} className="input" placeholder="https://exemplo.com/foto1.jpg, https://exemplo.com/foto2.jpg" />
        </div>

        <div className="md:col-span-2">
          <label className="label">Observações</label>
          <textarea {...register('notes')} className="input" rows={3} placeholder="Observações adicionais..." />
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