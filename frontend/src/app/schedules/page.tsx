'use client';

import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { schedulesApi, collectionPointsApi, usersApi, dashboardApi } from '@/lib/api';
import { CollectionSchedule, CollectionPoint, User, SaleType, DashboardStatsDTO, OperatingHours, AcceptedOilTypes } from '@/types';
import toast from 'react-hot-toast';
import {
  Plus,
  Search,
  Filter,
  Calendar,
  Clock,
  Truck,
  MapPin,
  AlertCircle,
  CheckCircle,
  CheckCircle2,
  XCircle,
  Edit,
  Trash2,
  MoreVertical,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Tag,
  Timer,
  AlertTriangle,
} from 'lucide-react';
import { format, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useDialog } from '@/components/DialogProvider';

// Helper para parsear data YYYY-MM-DD como data local (evita bug de fuso UTC)
function parseLocalDate(dateString: string): Date {
  return parse(dateString, 'yyyy-MM-dd', new Date());
}
import { SCHEDULE_STATUS_LABELS, SCHEDULE_STATUS_COLORS, ScheduleStatus } from '@/types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '@/contexts/AuthContext';
import AcceptCollectionModal from '@/components/AcceptCollectionModal';

interface ScheduleFormData {
  collectionPointId: string;
  collectorId?: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  notes?: string;
  estimatedVolumeLiters: number;
  saleType: SaleType;
  oilType: string;
  timeWindow?: string;
}

const SCHEDULE_HOURS = Array.from({ length: 15 }, (_, index) => {
  const hour = String(index + 8).padStart(2, '0');
  return `${hour}:00`;
});

const TIME_WINDOWS = [
  { value: 'MORNING', label: 'Manhã (08:00-12:00)' },
  { value: 'AFTERNOON', label: 'Tarde (13:00-17:00)' },
  { value: 'TWO_HOUR_WINDOW', label: 'Janela de 2h (horário a combinar)' },
  { value: 'FREE_TIME', label: 'Horário livre' },
];

// Helper para obter data local no formato YYYY-MM-DD (evita bug de fuso UTC)
function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isWeekendDate(dateString: string): boolean {
  if (!dateString) return false;
  const [year, month, day] = dateString.split('-').map(Number);
  const dayOfWeek = new Date(year, month - 1, day, 12).getDay();
  return dayOfWeek === 0 || dayOfWeek === 6;
}

function getDefaultScheduleDate(): string {
  const date = new Date();
  if (date.getHours() >= 18) date.setDate(date.getDate() + 1);
  while (date.getDay() === 0 || date.getDay() === 6) {
    date.setDate(date.getDate() + 1);
  }
  return getLocalDateString(date);
}

function getDefaultStartTime(dateString: string): string {
  if (dateString !== getLocalDateString()) return '08:00';
  return SCHEDULE_HOURS.find((time) => Number(time.slice(0, 2)) > new Date().getHours()) || '08:00';
}

function getCalendarDays(month: Date): Date[] {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const calendarStart = new Date(month.getFullYear(), month.getMonth(), 1 - mondayOffset);
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(calendarStart);
    date.setDate(calendarStart.getDate() + index);
    return date;
  });
}

// Validação: data/hora não podem ser no passado
function isDateTimeInPast(scheduledDate: string, startTime: string): boolean {
  const now = new Date();
  const [year, month, day] = scheduledDate.split('-').map(Number);
  const [hours, minutes] = startTime.split(':').map(Number);
  const scheduleDateTime = new Date(year, month - 1, day, hours, minutes);
  return scheduleDateTime < now;
}

const scheduleSchema = z.object({
  collectionPointId: z.string().uuid('Selecione um ponto de coleta válido'),
  collectorId: z.string().uuid('Selecione um coletor válido').optional().or(z.literal('')),
  scheduledDate: z.string().min(1, 'Data é obrigatória'),
  startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Horário inválido (HH:MM)'),
  endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Horário inválido (HH:MM)'),
  notes: z.string().max(500).optional(),
  estimatedVolumeLiters: z.number().min(1, 'Volume estimado deve ser maior que zero').max(9999999),
  saleType: z.enum(['SALE', 'EXCHANGE']),
  oilType: z.string().min(1, 'Tipo de óleo é obrigatório'),
  timeWindow: z.string().optional(),
}).refine((data) => !isWeekendDate(data.scheduledDate), {
  message: 'Agendamentos são permitidos somente de segunda a sexta-feira.',
  path: ['scheduledDate'],
}).refine((data) => !isDateTimeInPast(data.scheduledDate, data.startTime), {
  message: 'Não é possível criar um agendamento para uma data ou horário no passado.',
  path: ['scheduledDate'],
});

// StatsCard component (copied from dashboard/page.tsx)
function StatsCard({ title, value, icon, color, bgColor }: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
}) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <p className="text-3xl font-bold text-gray-900 mt-1">{value}</p>
          </div>
          <div className={`p-3 rounded-xl ${bgColor}`}>
            <div className={`${color}`}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SchedulesPage() {
  const { user, isLoading: authLoading } = useAuth();
  const isEstablishment = user?.role === 'ESTABLISHMENT';
  const isCollector = user?.role === 'COLLECTOR';
  const isAdmin = user?.role === 'ADMIN';
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ScheduleStatus | 'ALL'>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<CollectionSchedule | null>(null);
  const [preselectedCollectionPointId, setPreselectedCollectionPointId] = useState('');
  const [cancelScheduleId, setCancelScheduleId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [acceptingSchedule, setAcceptingSchedule] = useState<CollectionSchedule | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;
  const queryClient = useQueryClient();
  const { confirm } = useDialog();

  // Query keys based on role
  const schedulesQueryKey = isEstablishment
    ? ['schedules', 'my']
    : isCollector
    ? ['schedules', 'collector']
    : ['schedules'];
  const pointsQueryKey = isEstablishment ? ['collectionPoints', 'my'] : ['collectionPoints'];

  const { data: schedulesData, isLoading: schedulesLoading } = useQuery({
    queryKey: schedulesQueryKey,
    queryFn: () => {
      if (isEstablishment) return schedulesApi.getEstablishmentSchedulesList();
      if (isCollector) return schedulesApi.getMySchedules();
      return schedulesApi.getAllList();
    },
    enabled: !authLoading && Boolean(user),
    refetchInterval: isEstablishment ? 5000 : undefined,
  });

  const { data: pointsData } = useQuery({
    queryKey: pointsQueryKey,
    queryFn: () => isEstablishment ? collectionPointsApi.getMyPointsList() : collectionPointsApi.getAllList(),
    enabled: !authLoading && Boolean(user),
  });

  const { data: collectorsData } = useQuery({
    queryKey: ['collectors'],
    queryFn: () => usersApi.getCollectors(),
    enabled: !authLoading && Boolean(user) && !isEstablishment,
  });

  // Fetch dashboard stats for ADMIN cards
  const { data: statsData } = useQuery({
    queryKey: ['dashboardStats'],
    queryFn: () => dashboardApi.getStats(),
    enabled: isAdmin,
  });

  const stats = statsData?.data as DashboardStatsDTO | undefined;
  const schedules = schedulesData?.data || [];
  const points = pointsData?.data || [];
  const collectors = collectorsData?.data || [];

  useEffect(() => {
    // COLLECTOR users cannot create schedules
    if (isCollector) return;

    const pointId = new URLSearchParams(window.location.search).get('pointId');
    if (pointId) {
      setPreselectedCollectionPointId(pointId);
      setIsModalOpen(true);
    }
  }, [isCollector]);

  const filteredSchedules = schedules.filter((schedule: CollectionSchedule) => {
    const matchesSearch =
      schedule.collectionPointName?.toLowerCase().includes(search.toLowerCase()) ||
      schedule.collectorName?.toLowerCase().includes(search.toLowerCase()) ||
      schedule.notes?.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === 'ALL' ||
      (statusFilter === 'ASSIGNED'
        ? schedule.status === 'ASSIGNED' || schedule.status === 'CONFIRMED'
        : schedule.status === statusFilter);
    const matchesDate = !dateFilter || schedule.scheduledDate === dateFilter;
    return matchesSearch && matchesStatus && matchesDate;
  });

  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, dateFilter]);

  // Sort by createdAt desc for ESTABLISHMENT (newest first)
  const sortedSchedules = isEstablishment
    ? [...filteredSchedules].sort((a, b) =>
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      )
    : filteredSchedules;

  // Pagination for ESTABLISHMENT
  const totalPages = isEstablishment ? Math.ceil(sortedSchedules.length / ITEMS_PER_PAGE) : 1;
  const startIndex = isEstablishment ? (currentPage - 1) * ITEMS_PER_PAGE : 0;
  const paginatedSchedules = isEstablishment
    ? sortedSchedules.slice(startIndex, startIndex + ITEMS_PER_PAGE)
    : sortedSchedules;

  // Render content based on state (extracted to avoid complex ternary in JSX)
  const renderContent = () => {
    if (schedulesLoading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="spinner w-8 h-8"></div>
        </div>
      );
    }
    if (sortedSchedules.length === 0) {
      return (
        <div className="py-8 text-center text-gray-600">
          <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
          <p className="text-lg font-medium">Nenhum agendamento encontrado</p>
          <p className="mt-1 text-base">
            {isEstablishment
              ? 'Você ainda não possui agendamentos. Cadastre um novo agendamento para seus pontos.'
              : 'Tente ajustar os filtros ou cadastre um novo agendamento'}
          </p>
        </div>
      );
    }
    if (paginatedSchedules.length === 0) {
      return (
        <div className="py-8 text-center text-gray-600">
          <Calendar className="w-12 h-12 mx-auto mb-4 text-gray-300" aria-hidden="true" />
          <p className="text-lg font-medium">Nenhum agendamento nesta página</p>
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
          {paginatedSchedules.map((schedule: CollectionSchedule) => {
            return (
              <article key={schedule.id} className="min-w-0 rounded-lg border border-gray-200 p-4">
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="break-words text-lg font-semibold text-gray-900">
                    {schedule.collectionPointName}
                  </h2>
                  <p className="mt-1 break-words text-sm text-gray-500">
                    {[schedule.collectionPointAddress, schedule.collectionPointNeighborhood,
                      [schedule.collectionPointCity, schedule.collectionPointState].filter(Boolean).join('/')].filter(Boolean).join(', ')}
                  </p>
                </div>
                <span className={`badge shrink-0 ${SCHEDULE_STATUS_COLORS[schedule.status as ScheduleStatus]}`}>
                  {SCHEDULE_STATUS_LABELS[schedule.status as ScheduleStatus]}
                </span>
              </div>
              <dl className="mt-4 grid min-w-0 grid-cols-2 gap-3 text-base">
                <div className="col-span-2 sm:col-span-1">
                  <dt className="text-gray-600">Coletor</dt>
                  <dd className="break-words font-medium text-gray-900">{schedule.collectorName || 'Não atribuído'}</dd>
                  {schedule.collectorEmail && (
                    <dd className="break-all text-sm text-gray-600">
                      <a href={`mailto:${schedule.collectorEmail}`} className="hover:text-primary-700">
                        {schedule.collectorEmail}
                      </a>
                    </dd>
                  )}
                  {schedule.collectorPhoneNumber && (
                    <dd className="text-sm text-gray-600">
                      <a href={`tel:${schedule.collectorPhoneNumber.replace(/\D/g, '')}`} className="hover:text-primary-700">
                        {schedule.collectorPhoneNumber}
                      </a>
                    </dd>
                  )}
                </div>
                <div>
                  <dt className="text-gray-600">Data</dt>
                  <dd className="font-medium text-gray-900">
                    {format(parseLocalDate(schedule.scheduledDate), 'dd/MM/yyyy', { locale: ptBR })}
                  </dd>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {schedule.isToday && <span className="badge-info">Hoje</span>}
                    {schedule.isOverdue && !['COMPLETED', 'CANCELLED'].includes(schedule.status) && (
                      <span className="badge-danger">Atrasado</span>
                    )}
                  </div>
                </div>
                <div>
                  <dt className="text-gray-600">Horário</dt>
                  <dd className="font-medium text-gray-900">
                    {schedule.startTime}{schedule.endTime && ` - ${schedule.endTime}`}
                  </dd>
                </div>
                {isEstablishment && schedule.saleType && (
                  <div>
                    <dt className="text-gray-600">Tipo</dt>
                    <dd>
                      <span className={`badge ${schedule.saleType === 'SALE' ? 'bg-green-100 text-green-800' : 'bg-purple-100 text-purple-800'}`}>
                        {schedule.saleType === 'SALE' ? 'Venda' : 'Troca'}
                      </span>
                    </dd>
                  </div>
                )}
                {isEstablishment && (
                  <div>
                    <dt className="text-gray-600">Janela</dt>
                    <dd className="break-words font-medium text-gray-900">{getTimeWindowLabel(schedule.timeWindow)}</dd>
                  </div>
                )}
                <div>
                  <dt className="text-gray-600">Volume estimado</dt>
                  <dd className="font-medium text-gray-900">
                    {schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'}
                  </dd>
                </div>
                {isEstablishment && schedule.calculatedValue !== undefined && schedule.calculatedValue !== null && (
                  <div>
                    <dt className="text-gray-600">Valor Estimado</dt>
                    <dd className="font-medium text-gray-900 text-green-700">
                      R$ {schedule.calculatedValue.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </dd>
                  </div>
                )}
                <div className="col-span-2">
                  <dt className="text-gray-600">Observações</dt>
                  <dd className="break-words text-gray-900">{schedule.notes || 'Nenhuma observação'}</dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                <Link
                  href={`/schedules/${schedule.id}`}
                  className="btn-outline min-h-11 flex-1 text-sm sm:flex-none"
                  title="Ver detalhes"
                >
                  <Calendar className="mr-2 h-4 w-4" aria-hidden="true" />
                  Detalhes
                </Link>
                {/* Botão "Aceitar Coleta" para COLLECTOR em agendamentos PENDING sem coletor */}
                {isCollector &&
                  schedule.status === 'PENDING' &&
                  !schedule.collectorId &&
                  (
                    <button
                      type="button"
                      onClick={() => handleAccept(schedule)}
                      className="btn-outline min-h-11 flex-1 text-sm text-green-700 hover:bg-green-50 sm:flex-none"
                      title="Aceitar Coleta"
                    >
                      <CheckCircle2 className="mr-2 h-4 w-4" />
                      Aceitar coleta
                    </button>
                  )}
                {/* Botão Confirmar: apenas ADMIN ou COLLECTOR dono do agendamento */}
                {schedule.status === 'PENDING' &&
                  schedule.collectorId &&
                  (isAdmin || (isCollector && schedule.collectorId === user?.id)) && (
                    <button
                      type="button"
                      onClick={() => handleConfirm(schedule.id)}
                      className="btn-outline min-h-11 flex-1 text-sm text-blue-700 hover:bg-blue-50 sm:flex-none"
                      title="Confirmar"
                    >
                      <CheckCircle className="mr-2 h-4 w-4" />
                      Confirmar
                    </button>
                  )}
                {/* Botão Iniciar Deslocamento: ADMIN ou COLLECTOR dono - para status CONFIRMED ou ASSIGNED (Atribuída) */}
                {(schedule.status === 'CONFIRMED' || schedule.status === 'ASSIGNED') &&
                  (isAdmin || (isCollector && schedule.collectorId === user?.id)) && (
                    <button
                      type="button"
                      onClick={() => handleStart(schedule.id)}
                      className="btn-outline min-h-11 flex-1 text-sm text-yellow-700 hover:bg-yellow-50 sm:flex-none"
                      title="Iniciar Deslocamento (A caminho)"
                    >
                      <Truck className="mr-2 h-4 w-4" />
                      Iniciar deslocamento
                    </button>
                  )}
                {/* Botão Concluir Coleta: ADMIN ou COLLECTOR dono - para status IN_PROGRESS (A caminho) */}
                {schedule.status === 'IN_PROGRESS' &&
                  (isAdmin || (isCollector && schedule.collectorId === user?.id)) && (
                    <button
                      type="button"
                      onClick={() => handleComplete(schedule.id)}
                      className="btn-outline min-h-11 flex-1 text-sm text-green-700 hover:bg-green-50 sm:flex-none"
                      title="Concluir Coleta"
                    >
                      <CheckCircle className="mr-2 h-4 w-4" />
                      Concluir coleta
                    </button>
                  )}
                {/* Botão Cancelar: ESTABLISHMENT só PENDING/ASSIGNED/CONFIRMED; COLLECTOR/ADMIN conforme regras atuais */}
                {((isEstablishment && ['PENDING', 'ASSIGNED', 'CONFIRMED'].includes(schedule.status)) ||
                  (!isEstablishment && ['PENDING', 'CONFIRMED', 'IN_PROGRESS'].includes(schedule.status))) && (
                  <button
                    type="button"
                    onClick={() => handleCancel(schedule.id)}
                    className="btn-outline min-h-11 flex-1 text-sm text-red-700 hover:bg-red-50 sm:flex-none"
                    title="Cancelar"
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    Cancelar
                  </button>
                )}
                {/* Botão Editar: apenas ADMIN */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleEdit(schedule)}
                    className="btn-outline min-h-11 flex-1 text-sm sm:flex-none"
                    title="Editar"
                    disabled={['COMPLETED', 'CANCELLED'].includes(schedule.status)}
                  >
                    <Edit className="mr-2 h-4 w-4" />
                    Editar
                  </button>
                )}
                {/* Botão Excluir: apenas ADMIN */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleDelete(schedule.id)}
                    className="btn-outline min-h-11 flex-1 text-sm text-red-700 hover:bg-red-50 sm:flex-none"
                    title="Excluir"
                    disabled={schedule.status === 'COMPLETED'}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Excluir
                  </button>
                )}
              </div>
              </article>
            );
          })}
        </div>

        {/* Pagination Controls for ESTABLISHMENT */}
        {isEstablishment && totalPages > 1 && (
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-gray-200 bg-gray-50 rounded-lg">
            <div className="text-sm text-gray-600">
              Mostrando {Math.min(startIndex + ITEMS_PER_PAGE, sortedSchedules.length)} de {sortedSchedules.length} agendamentos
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

  const createMutation = useMutation({
    mutationFn: (data: ScheduleFormData) => schedulesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Agendamento criado com sucesso!');
      setIsModalOpen(false);
      setPreselectedCollectionPointId('');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao criar agendamento');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: ScheduleFormData }) =>
      schedulesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      toast.success('Agendamento atualizado com sucesso!');
      setIsModalOpen(false);
      setEditingSchedule(null);
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao atualizar agendamento');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      toast.success('Agendamento excluído com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao excluir agendamento');
    },
  });

  const confirmMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.confirm(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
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
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      toast.success('Coleta aceita com sucesso!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao aceitar coleta');
    },
  });

  const startMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.start(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      toast.success('Agendamento iniciado!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao iniciar agendamento');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id: string) => schedulesApi.complete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Agendamento concluído!');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao concluir agendamento');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => schedulesApi.cancel(id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: schedulesQueryKey });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints', 'my'] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoint'] });
      toast.success('Agendamento cancelado!');
      setCancelScheduleId(null);
      setCancelReason('');
    },
    onError: (error: any) => {
      toast.error(error.response?.data?.message || 'Erro ao cancelar agendamento');
    },
  });

  const handleSubmit = (data: ScheduleFormData) => {
    const normalizedData = { ...data, endTime: data.endTime };
    // For ESTABLISHMENT, ensure collectorId is not sent
    const payload = isEstablishment ? { ...normalizedData, collectorId: undefined } : normalizedData;
    if (editingSchedule) {
      updateMutation.mutate({ id: editingSchedule.id, data: payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleEdit = (schedule: CollectionSchedule) => {
    setEditingSchedule(schedule);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (await confirm({
      title: 'Excluir agendamento',
      message: 'Tem certeza que deseja excluir este agendamento?',
      confirmLabel: 'Excluir agendamento',
      destructive: true,
    })) deleteMutation.mutate(id);
  };

  const handleConfirm = async (id: string) => {
    if (await confirm({ title: 'Confirmar agendamento', message: 'Deseja confirmar este agendamento?' })) {
      confirmMutation.mutate(id);
    }
  };

  const handleAccept = (schedule: CollectionSchedule) => {
    setAcceptingSchedule(schedule);
  };

  const handleStart = async (id: string) => {
    if (await confirm({ title: 'Iniciar agendamento', message: 'Deseja iniciar este agendamento?', confirmLabel: 'Iniciar' })) {
      startMutation.mutate(id);
    }
  };

  const handleComplete = async (id: string) => {
    if (await confirm({ title: 'Concluir agendamento', message: 'Deseja marcar este agendamento como concluído?', confirmLabel: 'Marcar como concluído' })) {
      completeMutation.mutate(id);
    }
  };

  const handleCancel = (id: string) => {
    setCancelScheduleId(id);
    setCancelReason('');
  };

  const handleCancelConfirm = () => {
    if (cancelScheduleId && cancelReason.trim()) {
      cancelMutation.mutate({ id: cancelScheduleId, reason: cancelReason });
    }
  };

  const openCreateModal = () => {
    setEditingSchedule(null);
    setIsModalOpen(true);
  };

  const closeScheduleModal = () => {
    setIsModalOpen(false);
    setEditingSchedule(null);
    setPreselectedCollectionPointId('');
  };

  const getTimeWindowLabel = (value: string | undefined) => {
    if (!value) return '-';
    const tw = TIME_WINDOWS.find(t => t.value === value);
    return tw ? tw.label : value;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Agendamentos</h1>
          <p className="page-subtitle">
            {isEstablishment ? 'Gerencie seus agendamentos de coleta' : 'Gerencie os agendamentos de coleta'}
          </p>
        </div>
        {isEstablishment && (
          <button onClick={openCreateModal} className="btn-primary">
            <Plus className="w-4 h-4 mr-2" />
            Novo Agendamento
          </button>
        )}
      </div>

      {/* Admin Stats Cards */}
      {isAdmin && stats && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatsCard
            title="Agendamentos Totais"
            value={stats.totalSchedules}
            icon={<Calendar className="w-6 h-6" />}
            color="text-blue-600"
            bgColor="bg-blue-100"
          />
          <StatsCard
            title="Agendamentos do Dia"
            value={stats.todaySchedules}
            icon={<Clock className="w-6 h-6" />}
            color="text-green-600"
            bgColor="bg-green-100"
          />
          <StatsCard
            title="Agendamentos Pendentes"
            value={stats.pendingSchedules}
            icon={<AlertCircle className="w-6 h-6" />}
            color="text-yellow-600"
            bgColor="bg-yellow-100"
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
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as ScheduleStatus | 'ALL')}
                className="input pl-10 pr-10 appearance-none"
              >
                <option value="ALL">Todos os status</option>
                {Object.entries(SCHEDULE_STATUS_LABELS)
                  .filter(([value, label]) =>
                    label !== 'Atribuída' || value === 'ASSIGNED'
                  )
                  .map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
              </select>
            </div>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="input pl-10"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-body min-w-0 p-4">
          {renderContent()}
        </div>
      </div>

      {isModalOpen && (
        <div className="modal-overlay" onClick={closeScheduleModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingSchedule ? 'Editar Agendamento' : 'Novo Agendamento'}
              </h3>
              <button
                onClick={closeScheduleModal}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <ScheduleForm
              initialData={editingSchedule}
              points={points}
              collectors={collectors}
              onSubmit={handleSubmit}
              onClose={closeScheduleModal}
              isLoading={createMutation.isPending || updateMutation.isPending}
              isEstablishment={isEstablishment}
              isAdmin={isAdmin}
              initialCollectionPointId={preselectedCollectionPointId}
            />
          </div>
        </div>
      )}

      {cancelScheduleId && (
        <div className="modal-overlay" onClick={() => { setCancelScheduleId(null); setCancelReason(''); }}>
          <div className="modal-content modal-sm" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="text-lg font-semibold text-gray-900">Cancelar Agendamento</h3>
              <button
                onClick={() => { setCancelScheduleId(null); setCancelReason(''); }}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            <div className="modal-body p-6 space-y-4">
              <div className="flex items-start gap-3 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertTriangle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-amber-800">
                    {isEstablishment
                      ? 'Atenção: Como estabelecimento, você só pode cancelar agendamentos com pelo menos 2 horas de antecedência.'
                      : 'Como coletor, você pode cancelar a qualquer momento, mas deve informar o motivo.'}
                  </p>
                  <p className="text-sm text-amber-700 mt-1">
                    {isEstablishment
                      ? 'Verifique o horário do agendamento antes de confirmar o cancelamento.'
                      : 'O motivo é obrigatório para o cancelamento pelo coletor.'}
                  </p>
                </div>
              </div>
              <div>
                <label className="label">Motivo do cancelamento *</label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="input"
                  rows={3}
                  placeholder={isEstablishment ? 'Ex: Emergência no estabelecimento, mudança de planos...' : 'Ex: Imprevisto, veículo quebrado, doença...'}
                  required
                />
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  onClick={() => { setCancelScheduleId(null); setCancelReason(''); }}
                  className="btn-outline"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={handleCancelConfirm}
                  disabled={!cancelReason.trim() || cancelMutation.isPending}
                  className="btn-danger"
                >
                  {cancelMutation.isPending ? (
                    <span className="flex items-center space-x-2">
                      <div className="spinner w-4 h-4"></div>
                      <span>Cancelando...</span>
                    </span>
                  ) : (
                    'Confirmar Cancelamento'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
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

function ScheduleForm({
  initialData,
  points,
  collectors,
  onSubmit,
  onClose,
  isLoading,
  isEstablishment,
  isAdmin,
  initialCollectionPointId,
}: {
  initialData: CollectionSchedule | null;
  points: CollectionPoint[];
  collectors: User[];
  onSubmit: (data: ScheduleFormData) => void;
  onClose: () => void;
  isLoading: boolean;
  isEstablishment: boolean;
  isAdmin: boolean;
  initialCollectionPointId: string;
}) {
  const initialDate = initialData
    ? String(initialData.scheduledDate).slice(0, 10)
    : getDefaultScheduleDate();
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const [year, month] = initialDate.split('-').map(Number);
    return new Date(year, month - 1, 1);
  });
  const [selectedPointDetails, setSelectedPointDetails] = useState<CollectionPoint | null>(null);
  const [acceptedOilTypes, setAcceptedOilTypes] = useState<AcceptedOilTypes>(['vegetal', 'animal']);

  const { register, handleSubmit, setValue, watch, clearErrors, formState: { errors } } = useForm<ScheduleFormData>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: {
      collectionPointId: '',
      collectorId: '',
      scheduledDate: getDefaultScheduleDate(),
      startTime: getDefaultStartTime(getDefaultScheduleDate()),
      endTime: getDefaultStartTime(getDefaultScheduleDate()),
      notes: '',
      estimatedVolumeLiters: 0,
      saleType: 'SALE',
      oilType: 'vegetal',
      timeWindow: '',
    },
  });

  if (initialData) {
    setValue('collectionPointId', initialData.collectionPointId);
    setValue('collectorId', initialData.collectorId || '');
    setValue('scheduledDate', String(initialData.scheduledDate).slice(0, 10));
    // Backend returns HH:mm:ss, slice to HH:mm for time input
    setValue('startTime', initialData.startTime ? initialData.startTime.slice(0, 5) : '');
    setValue('endTime', initialData.endTime ? initialData.endTime.slice(0, 5) : '');
    setValue('notes', initialData.notes || '');
    setValue('estimatedVolumeLiters', initialData.estimatedVolumeLiters || 0);
    setValue('saleType', initialData.saleType || 'SALE');
    setValue('oilType', initialData.oilType || 'vegetal');
    setValue('timeWindow', initialData.timeWindow || '');
  }

  useEffect(() => {
    if (!initialData && initialCollectionPointId) {
      setValue('collectionPointId', initialCollectionPointId);
    }
  }, [initialCollectionPointId, initialData, setValue]);

  // Buscar detalhes do ponto quando collectionPointId mudar
  const watchedCollectionPointId = watch('collectionPointId');
  useEffect(() => {
    if (watchedCollectionPointId) {
      const point = points.find(p => p.id === watchedCollectionPointId);
      if (point) {
        setSelectedPointDetails(point);
        // Parse acceptedOilTypes
        if (point.acceptedOilTypes) {
          try {
            const parsed = JSON.parse(point.acceptedOilTypes);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setAcceptedOilTypes(parsed);
              // Set default oilType to first accepted type if not already set
              const currentOilType = watch('oilType');
              if (!currentOilType || !parsed.includes(currentOilType)) {
                setValue('oilType', parsed[0]);
              }
            } else {
              setAcceptedOilTypes(['vegetal', 'animal']);
            }
          } catch {
            setAcceptedOilTypes(['vegetal', 'animal']);
          }
        } else {
          setAcceptedOilTypes(['vegetal', 'animal']);
        }
      }
    } else {
      setSelectedPointDetails(null);
      setAcceptedOilTypes(['vegetal', 'animal']);
    }
  }, [watchedCollectionPointId, points, setValue, watch]);

  // Auto-preencher horários quando ponto e data forem selecionados
  const selectedDate = watch('scheduledDate');
  useEffect(() => {
    if (selectedPointDetails && selectedDate && selectedPointDetails.operatingHours) {
      try {
        const hours: OperatingHours = JSON.parse(selectedPointDetails.operatingHours);
        // Use parseLocalDate para evitar bug de fuso UTC (parseia YYYY-MM-DD como local)
        const dayOfWeek = parseLocalDate(selectedDate).getDay(); // 0=Dom, 1=Seg...
        const dayKeys: (keyof OperatingHours)[] = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
        const dayKey = dayKeys[dayOfWeek];

        if (hours[dayKey]) {
          const [open, close] = hours[dayKey].split('-');
          if (open && close) {
            setValue('startTime', open.trim());
            setValue('endTime', close.trim());
            clearErrors('startTime');
            clearErrors('endTime');
          }
        }
      } catch {
        // Se erro no parse, manter valores atuais
      }
    }
  }, [selectedPointDetails, selectedDate, setValue, clearErrors]);

  const activePoints = points.filter(p => p.status === 'ACTIVE');
  const activeCollectors = collectors.filter(c => c.isActive);

  const watchedSaleType = watch('saleType');
  const watchedTimeWindow = watch('timeWindow');
  const calendarDays = getCalendarDays(visibleMonth);
  const today = getLocalDateString();
  const canShowPreviousMonth = visibleMonth.getFullYear() > new Date().getFullYear()
    || (visibleMonth.getFullYear() === new Date().getFullYear()
      && visibleMonth.getMonth() > new Date().getMonth());

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="modal-body space-y-4 p-6 max-h-[70vh] overflow-y-auto">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="collectionPointId" className="label">Ponto de Coleta *</label>
          <select id="collectionPointId" {...register('collectionPointId')} className={`input ${errors.collectionPointId ? 'input-error' : ''}`}>
            <option value="">Selecione um ponto</option>
            {activePoints.map((point) => (
              <option key={point.id} value={point.id}>
                {point.name} - {point.city}/{point.state}
              </option>
            ))}
          </select>
          {errors.collectionPointId && <p className="error-message">{errors.collectionPointId.message}</p>}
        </div>

        {isAdmin && (
          <div>
            <label htmlFor="collectorId" className="label">Coletor *</label>
            <select id="collectorId" {...register('collectorId')} className={`input ${errors.collectorId ? 'input-error' : ''}`}>
              <option value="">Selecione um coletor</option>
              {activeCollectors.map((collector) => (
                <option key={collector.id} value={collector.id}>
                  {collector.name} ({collector.email})
                </option>
              ))}
            </select>
            {errors.collectorId && <p className="error-message">{errors.collectorId.message}</p>}
          </div>
        )}

        <div>
          <label htmlFor="scheduledDatePicker" className="label">Data *</label>
          <input id="scheduledDate" type="hidden" {...register('scheduledDate')} />
          <input
            id="scheduledDatePicker"
            type="text"
            readOnly
            value={selectedDate ? format(parseLocalDate(selectedDate), 'EEEE, dd/MM/yyyy', { locale: ptBR }) : ''}
            onClick={() => setIsCalendarOpen((open) => !open)}
            aria-label="Selecionar data"
            role="combobox"
            aria-haspopup="dialog"
            aria-expanded={isCalendarOpen}
            aria-controls="schedule-date-calendar"
            className={`input cursor-pointer ${errors.scheduledDate ? 'input-error' : ''}`}
          />
          {isCalendarOpen && (
            <div id="schedule-date-calendar" role="dialog" aria-label="Escolha uma data de segunda a sexta" className="mt-2 rounded-lg border border-gray-200 bg-white p-3 shadow-lg">
              <div className="mb-3 flex items-center justify-between">
                <button
                  type="button"
                  aria-label="Mês anterior"
                  disabled={!canShowPreviousMonth}
                  onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))}
                  className="rounded px-2 py-1 disabled:opacity-40"
                >
                  ‹
                </button>
                <span className="font-medium capitalize">{format(visibleMonth, 'MMMM yyyy', { locale: ptBR })}</span>
                <button
                  type="button"
                  aria-label="Próximo mês"
                  onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))}
                  className="rounded px-2 py-1"
                >
                  ›
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-center text-xs text-gray-500">
                {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((day) => (
                  <span key={day} className="py-1">{day}</span>
                ))}
                {calendarDays.map((date) => {
                  const dateValue = getLocalDateString(date);
                  const disabled = dateValue < today
                    || isWeekendDate(dateValue)
                    || date.getMonth() !== visibleMonth.getMonth();
                  return (
                    <button
                      key={dateValue}
                      type="button"
                      data-date={dateValue}
                      aria-label={format(date, 'EEEE, dd/MM/yyyy', { locale: ptBR })}
                      aria-pressed={dateValue === selectedDate}
                      disabled={disabled}
                      onClick={() => {
                        setValue('scheduledDate', dateValue, { shouldDirty: true, shouldValidate: true });
                        clearErrors('scheduledDate');
                        setIsCalendarOpen(false);
                      }}
                      className={`rounded py-1 ${
                        dateValue === selectedDate ? 'bg-primary-600 text-white' : 'hover:bg-gray-100'
                      } disabled:cursor-not-allowed disabled:text-gray-300`}
                    >
                      {date.getDate()}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {errors.scheduledDate && <p className="error-message">{errors.scheduledDate.message}</p>}
        </div>

        <div>
          <label htmlFor="oilType" className="label">Tipo de Óleo *</label>
          <select id="oilType" {...register('oilType')} className={`input ${errors.oilType ? 'input-error' : ''}`}>
            {acceptedOilTypes.map((oil) => {
              const oilLabels: Record<string, string> = {
                vegetal: 'Óleo vegetal',
                animal: 'Gordura animal',
                industrial: 'Óleo industrial',
                misto: 'Misto',
              };
              return (
                <option key={oil} value={oil}>
                  {oilLabels[oil] || oil.charAt(0).toUpperCase() + oil.slice(1)}
                </option>
              );
            })}
          </select>
          {errors.oilType && <p className="error-message">{errors.oilType.message}</p>}
        </div>

        {isEstablishment && (
          <div>
            <label htmlFor="saleType" className="label">Tipo de Operação *</label>
            <select id="saleType" {...register('saleType')} className={`input ${errors.saleType ? 'input-error' : ''}`}>
              <option value="SALE">Venda</option>
              <option value="EXCHANGE">Troca (Não Implementado)</option>
            </select>
            {errors.saleType && <p className="error-message">{errors.saleType.message}</p>}
          </div>
        )}

        {isEstablishment && (
          <div>
            <label htmlFor="timeWindow" className="label">Janela de Horário</label>
            <select id="timeWindow" {...register('timeWindow')} className="input">
              <option value="">Selecione (opcional)</option>
              {TIME_WINDOWS.map((tw) => (
                <option key={tw.value} value={tw.value}>{tw.label}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="estimatedVolumeLiters" className="label">Volume Estimado (L) *</label>
          <input
            id="estimatedVolumeLiters"
            type="number"
            min="1"
            max="9999999"
            {...register('estimatedVolumeLiters', { valueAsNumber: true })}
            className={`input ${errors.estimatedVolumeLiters ? 'input-error' : ''}`}
            placeholder="Ex: 500"
            maxLength={7}
          />
          {errors.estimatedVolumeLiters && <p className="error-message">{errors.estimatedVolumeLiters.message}</p>}
        </div>

        <div className="md:col-span-2">
          <label htmlFor="notes" className="label">Observações</label>
          <textarea id="notes" {...register('notes')} className="input" rows={3} placeholder="Observações adicionais..." />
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