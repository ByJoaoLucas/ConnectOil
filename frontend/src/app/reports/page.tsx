'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { recordsApi, schedulesApi } from '@/lib/api';
import { CollectionRecord, CollectionSchedule, SCHEDULE_STATUS_LABELS, UserRole } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, CheckCircle, Download, MapPinned, Package, Route } from 'lucide-react';
import { BrandLogo } from '@/components/BrandLogo';
import { endOfMonth, format, startOfMonth, subDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { toast } from 'react-hot-toast';

interface ReportFilters {
  startDate: string;
  endDate: string;
}

const CHART_COLORS = ['#15803d', '#eab308', '#84cc16', '#ca8a04', '#166534', '#a3e635', '#4d7c0f', '#f59e0b'];
const ALLOWED_ROLES: UserRole[] = ['ADMIN', 'COLLECTOR', 'ESTABLISHMENT'];

function toDateTime(value: string, endOfDay = false) {
  return `${value}T${endOfDay ? '23:59:59' : '00:00:00'}`;
}

function dateKey(value?: string) {
  return value?.slice(0, 10) || '';
}

function formatDay(value: string) {
  return format(new Date(`${value}T12:00:00`), 'dd/MM', { locale: ptBR });
}

function getRoleName(role?: UserRole) {
  if (role === 'ADMIN') return 'Relatório geral';
  if (role === 'COLLECTOR') return 'Relatório do coletor';
  return 'Relatório do estabelecimento';
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [filters, setFilters] = useState<ReportFilters>({
    startDate: format(subDays(new Date(), 29), 'yyyy-MM-dd'),
    endDate: format(new Date(), 'yyyy-MM-dd'),
  });

  const recordsQuery = useQuery<CollectionRecord[]>({
    queryKey: ['reports', 'records', user?.id, user?.role, filters.startDate, filters.endDate],
    enabled: Boolean(user && ALLOWED_ROLES.includes(user.role)),
    queryFn: async () => {
      if (!user) return [];
      const start = toDateTime(filters.startDate);
      const end = toDateTime(filters.endDate, true);

      if (user.role === 'ADMIN') {
        return (await recordsApi.getByDateRange(start, end)).data;
      }
      if (user.role === 'COLLECTOR') {
        return (await recordsApi.getByCollectorAndDateRange(user.id, start, end)).data;
      }
      if (user.role === 'ESTABLISHMENT') {
        return (await recordsApi.getEstablishmentHistory(start, end)).data;
      }
      return [];
    },
  });

  const schedulesQuery = useQuery<CollectionSchedule[]>({
    queryKey: ['reports', 'schedules', user?.id, user?.role, filters.startDate, filters.endDate],
    enabled: Boolean(user && ALLOWED_ROLES.includes(user.role)),
    queryFn: async () => {
      if (!user) return [];
      if (user.role === 'ADMIN') {
        const schedules = (await schedulesApi.getAllList()).data as CollectionSchedule[];
        return schedules.filter((schedule) =>
          schedule.scheduledDate >= filters.startDate && schedule.scheduledDate <= filters.endDate
        );
      }
      if (user.role === 'COLLECTOR') {
        return (await schedulesApi.getByCollectorAndDateRange(user.id, filters.startDate, filters.endDate)).data;
      }
      if (user.role === 'ESTABLISHMENT') {
        const schedules = (await schedulesApi.getEstablishmentSchedulesList()).data as CollectionSchedule[];
        return schedules.filter((schedule) =>
          schedule.scheduledDate >= filters.startDate && schedule.scheduledDate <= filters.endDate
        );
      }
      return [];
    },
  });

  const records = recordsQuery.data || [];
  const schedules = schedulesQuery.data || [];
  const isLoading = recordsQuery.isLoading || schedulesQuery.isLoading;
  const hasError = recordsQuery.isError || schedulesQuery.isError;
  const hasData = records.length > 0 || schedules.length > 0;
  const totalVolume = records.reduce((sum, record) => sum + (record.volumeCollectedLiters || 0), 0);
  const completedSchedules = schedules.filter((schedule) => schedule.status === 'COMPLETED');
  const estimatedRouteDistance = completedSchedules.reduce((sum, schedule) => sum + (schedule.distanceKm || 0), 0);
  const ratedRecords = records.filter((record) => record.qualityRating != null);
  const averageQuality = ratedRecords.length
    ? ratedRecords.reduce((sum, record) => sum + (record.qualityRating || 0), 0) / ratedRecords.length
    : 0;

  const dailyActivity = new Map<string, { date: string; volume: number; collections: number; routes: number }>();
  records.forEach((record) => {
    const key = dateKey(record.collectionDate);
    if (!key) return;
    const item = dailyActivity.get(key) || { date: key, volume: 0, collections: 0, routes: 0 };
    item.volume += record.volumeCollectedLiters || 0;
    item.collections += 1;
    dailyActivity.set(key, item);
  });
  completedSchedules.forEach((schedule) => {
    const key = dateKey(schedule.completedAt || schedule.scheduledDate);
    if (!key) return;
    const item = dailyActivity.get(key) || { date: key, volume: 0, collections: 0, routes: 0 };
    item.routes += 1;
    dailyActivity.set(key, item);
  });
  const dailyData = Array.from(dailyActivity.values()).sort((a, b) => a.date.localeCompare(b.date));

  const scheduleStatusCounts = schedules.reduce<Record<string, number>>((counts, schedule) => {
    const label = SCHEDULE_STATUS_LABELS[schedule.status] || schedule.status;
    counts[label] = (counts[label] || 0) + 1;
    return counts;
  }, {});
  const scheduleStatusData = Object.entries(scheduleStatusCounts).map(([name, value]) => ({ name, value }));

  const changeDateRange = (startDate: string, endDate: string) => setFilters({ startDate, endDate });

  const handleExportPdf = () => {
    if (isLoading || hasError) {
      toast.error('Aguarde o carregamento dos dados antes de gerar o PDF.');
      return;
    }

    const previousTitle = document.title;
    document.title = `ConnectOil-${user?.role || 'relatorio'}-${filters.startDate}-${filters.endDate}`;
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
  };

  return (
    <div className="space-y-6">
      <div className="report-no-print flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">Relatórios</h1>
          <p className="page-subtitle">Acompanhe coletas, agendamentos e trajetos no período selecionado</p>
        </div>
        <div className="sm:text-right">
          <button onClick={handleExportPdf} disabled={isLoading || hasError} className="btn-primary">
            <Download className="mr-2 h-4 w-4" />
            Gerar PDF
          </button>
          <p className="mt-1 text-xs text-gray-500">Na impressão, escolha “Salvar como PDF”.</p>
        </div>
      </div>

      <div className="report-no-print card">
        <div className="card-body">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end">
            <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="report-start-date">Data inicial</label>
                <input
                  id="report-start-date"
                  type="date"
                  value={filters.startDate}
                  max={filters.endDate}
                  onChange={(event) => {
                    if (event.target.value) changeDateRange(event.target.value, filters.endDate);
                  }}
                  className="input"
                />
              </div>
              <div>
                <label className="label" htmlFor="report-end-date">Data final</label>
                <input
                  id="report-end-date"
                  type="date"
                  value={filters.endDate}
                  min={filters.startDate}
                  max={format(new Date(), 'yyyy-MM-dd')}
                  onChange={(event) => {
                    if (event.target.value) changeDateRange(filters.startDate, event.target.value);
                  }}
                  className="input"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => changeDateRange(format(subDays(new Date(), 6), 'yyyy-MM-dd'), format(new Date(), 'yyyy-MM-dd'))}
                className="btn-outline text-sm"
              >
                7 dias
              </button>
              <button
                onClick={() => changeDateRange(format(subDays(new Date(), 29), 'yyyy-MM-dd'), format(new Date(), 'yyyy-MM-dd'))}
                className="btn-outline text-sm"
              >
                30 dias
              </button>
              <button
                onClick={() => changeDateRange(format(startOfMonth(new Date()), 'yyyy-MM-dd'), format(endOfMonth(new Date()), 'yyyy-MM-dd'))}
                className="btn-outline text-sm"
              >
                Este mês
              </button>
            </div>
          </div>
        </div>
      </div>

      <section className="report-print-area space-y-6">
        <header className="report-print-header rounded-xl border-l-4 border-yellow-400 bg-green-800 p-5 text-white sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="report-print-logo flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-green-900 p-2">
                <BrandLogo className="h-full w-full object-contain" priority />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-green-100">ConnectOil · Relatórios</p>
                <h2 className="mt-1 break-words text-2xl font-bold">{getRoleName(user?.role)}</h2>
                <p className="mt-1 text-sm text-green-100">Resumo de coletas, agendamentos e trajetos</p>
              </div>
            </div>
            <div className="grid gap-3 border-t border-white/20 pt-4 text-sm sm:min-w-64 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0 sm:text-right">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-green-100">Responsável</p>
                <p className="mt-0.5 break-words font-semibold">{user?.name || 'Não informado'}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-green-100">Período analisado</p>
                <p className="mt-0.5 font-semibold">
                  {format(new Date(`${filters.startDate}T12:00:00`), 'dd/MM/yyyy', { locale: ptBR })}
                  {' — '}
                  {format(new Date(`${filters.endDate}T12:00:00`), 'dd/MM/yyyy', { locale: ptBR })}
                </p>
              </div>
            </div>
          </div>
        </header>

        {isLoading ? (
          <div className="card">
            <div className="flex h-64 items-center justify-center">
              <div className="spinner h-8 w-8" />
            </div>
          </div>
        ) : hasError ? (
          <div className="card">
            <div className="card-body py-12 text-center">
              <p className="font-semibold text-red-700">Não foi possível carregar os dados do relatório.</p>
              <p className="mt-2 text-sm text-gray-500">Tente novamente mais tarde. O PDF não foi gerado.</p>
            </div>
          </div>
        ) : !hasData ? (
          <div className="card">
            <div className="card-body py-16 text-center">
              <Package className="mx-auto h-12 w-12 text-gray-300" />
              <h3 className="mt-4 text-lg font-semibold text-gray-800">Nenhum dado no período</h3>
              <p className="mt-1 text-sm text-gray-500">
                Não há coletas ou agendamentos entre as datas selecionadas.
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
              <StatCard title="Volume coletado" value={`${totalVolume.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L`} icon={<Package className="h-6 w-6" />} color="text-green-700" bgColor="bg-green-100" />
              <StatCard title="Coletas registradas" value={records.length} icon={<CheckCircle className="h-6 w-6" />} color="text-lime-700" bgColor="bg-lime-100" />
              <StatCard title="Agendamentos" value={schedules.length} icon={<Calendar className="h-6 w-6" />} color="text-yellow-700" bgColor="bg-yellow-100" />
              <StatCard title="Trajetos concluídos" value={completedSchedules.length} icon={<Route className="h-6 w-6" />} color="text-green-800" bgColor="bg-green-100" />
              <StatCard title="Distância estimada" value={`${estimatedRouteDistance.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`} icon={<MapPinned className="h-6 w-6" />} color="text-amber-700" bgColor="bg-amber-100" />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <ChartCard title="Volume coletado por dia" subtitle="Litros registrados durante o período">
                {records.length === 0 ? (
                  <ChartEmptyState message="Ainda não há coletas registradas neste período." />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={dailyData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                      <XAxis dataKey="date" tickFormatter={formatDay} tick={{ fontSize: 12 }} />
                      <YAxis tickFormatter={(value) => `${Number(value).toLocaleString('pt-BR')} L`} tick={{ fontSize: 12 }} />
                      <Tooltip
                        labelFormatter={(value) => format(new Date(`${value}T12:00:00`), 'dd/MM/yyyy', { locale: ptBR })}
                        formatter={(value: number) => [`${value.toLocaleString('pt-BR')} L`, 'Volume']}
                      />
                      <Bar dataKey="volume" name="Volume" fill="#15803d" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              <ChartCard title="Situação dos agendamentos" subtitle="Distribuição por status">
                {schedules.length === 0 ? (
                  <ChartEmptyState message="Ainda não há agendamentos neste período." />
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={scheduleStatusData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={62}
                        outerRadius={105}
                        paddingAngle={3}
                        label={({ name, value }) => `${name} (${value})`}
                      >
                        {scheduleStatusData.map((item, index) => (
                          <Cell key={item.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </ChartCard>

              <div className="xl:col-span-2">
                <ChartCard title="Coletas e trajetos concluídos" subtitle="Ritmo diário de operação">
                  {dailyData.length === 0 ? (
                    <ChartEmptyState message="Não há coletas concluídas ou trajetos no período." />
                  ) : (
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={dailyData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="date" tickFormatter={formatDay} tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                        <Tooltip
                          labelFormatter={(value) => format(new Date(`${value}T12:00:00`), 'dd/MM/yyyy', { locale: ptBR })}
                        />
                        <Line type="monotone" dataKey="collections" name="Coletas" stroke="#15803d" strokeWidth={3} dot={{ r: 3, fill: '#15803d' }} />
                        <Line type="monotone" dataKey="routes" name="Trajetos concluídos" stroke="#eab308" strokeWidth={3} dot={{ r: 3, fill: '#eab308' }} />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                  <p className="mt-3 text-xs text-gray-500">
                    A distância considera a estimativa disponível para cada agendamento concluído.
                    {averageQuality > 0 && ` Qualidade média das coletas avaliadas: ${averageQuality.toFixed(1)}/5.`}
                  </p>
                </ChartCard>
              </div>
            </div>
          </>
        )}
        <footer className="report-print-footer text-xs text-gray-400">
          Relatório ConnectOil • Gerado em {format(new Date(), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
        </footer>
      </section>
    </div>
  );
}

function StatCard({ title, value, icon, color, bgColor }: {
  title: string;
  value: string | number;
  icon: React.ReactNode;
  color: string;
  bgColor: string;
}) {
  return (
    <div className="card">
      <div className="card-body">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
          </div>
          <div className={`rounded-xl p-3 ${bgColor}`}>
            <div className={color}>{icon}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, children }: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card">
      <div className="card-header">
        <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
        <p className="mt-1 text-sm text-gray-500">{subtitle}</p>
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

function ChartEmptyState({ message }: { message: string }) {
  return (
    <div className="flex h-[300px] items-center justify-center rounded-lg border border-dashed border-gray-200 text-center text-sm text-gray-500">
      {message}
    </div>
  );
}
