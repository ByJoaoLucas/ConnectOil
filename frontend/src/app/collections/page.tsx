'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ExternalLink,
  MapPin,
  Package,
  Route,
} from 'lucide-react';
import { recordsApi, schedulesApi } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  CollectionRecord,
  CollectionSchedule,
  SCHEDULE_STATUS_COLORS,
  SCHEDULE_STATUS_LABELS,
  ScheduleStatus,
} from '@/types';

const HISTORY_STATUSES: ScheduleStatus[] = ['COMPLETED', 'CANCELLED', 'RESCHEDULED'];

function formatScheduleDate(date: string) {
  const parsedDate = parseISO(date);
  return isValid(parsedDate) ? format(parsedDate, 'EEEE, dd/MM/yyyy', { locale: ptBR }) : 'Não informado';
}

function formatDateTime(date?: string) {
  if (!date) return 'Não informado';
  const parsedDate = parseISO(date);
  return isValid(parsedDate) ? format(parsedDate, 'dd/MM/yyyy HH:mm', { locale: ptBR }) : 'Não informado';
}

function formatTime(time?: string) {
  return time ? time.slice(0, 5) : 'Não informado';
}

function formatValue(value?: number | null, unit = '') {
  return value == null ? 'Não informado' : `${value.toLocaleString('pt-BR')}${unit}`;
}

function formatCurrency(value?: number | null) {
  return value == null
    ? 'Não informado'
    : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-gray-600">{label}</dt>
      <dd className="break-words font-medium text-gray-900">{value ?? 'Não informado'}</dd>
    </div>
  );
}

function CollectionCard({
  schedule,
  records,
}: {
  schedule: CollectionSchedule;
  records: CollectionRecord[];
}) {
  const address = [
    schedule.collectionPointAddress,
    schedule.collectionPointNeighborhood,
    [schedule.collectionPointCity, schedule.collectionPointState].filter(Boolean).join('/'),
  ].filter(Boolean).join(', ');
  const mapUrl = schedule.collectionPointLatitude != null && schedule.collectionPointLongitude != null
    ? `https://www.google.com/maps/dir/?api=1&destination=${schedule.collectionPointLatitude},${schedule.collectionPointLongitude}`
    : null;

  return (
    <article className="card min-w-0">
      <div className="card-header flex flex-col gap-3 bg-gray-50 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h3 className="break-words text-lg font-semibold text-gray-900">
            {schedule.collectionPointName || 'Ponto de coleta'}
          </h3>
          <p className="mt-1 flex items-start gap-2 text-sm text-gray-600">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
            <span>{address || 'Endereço não informado'}</span>
          </p>
        </div>
        <span className={`badge shrink-0 ${SCHEDULE_STATUS_COLORS[schedule.status as ScheduleStatus]}`}>
          {SCHEDULE_STATUS_LABELS[schedule.status as ScheduleStatus]}
        </span>
      </div>

      <div className="card-body space-y-5">
        <section aria-label="Dados do agendamento">
          <h4 className="mb-3 flex items-center gap-2 font-semibold text-gray-800">
            <CalendarDays className="h-4 w-4 text-green-700" />
            Dados do agendamento
          </h4>
          <dl className="grid min-w-0 grid-cols-1 gap-3 text-base sm:grid-cols-2">
            <Field label="Data" value={<span className="capitalize">{formatScheduleDate(schedule.scheduledDate)}</span>} />
            <Field
              label="Horário"
              value={`${formatTime(schedule.startTime)}${schedule.endTime ? ` – ${formatTime(schedule.endTime)}` : ''}`}
            />
            <Field label="Volume estimado" value={formatValue(schedule.estimatedVolumeLiters, ' L')} />
            <Field label="Tipo de óleo" value={schedule.oilType || 'Não informado'} />
            <Field label="Modalidade" value={schedule.saleType === 'EXCHANGE' ? 'Troca' : schedule.saleType === 'SALE' ? 'Venda' : 'Não informada'} />
            <Field label="Janela de horário" value={schedule.timeWindow || 'Não informada'} />
            <Field label="Valor estimado" value={formatCurrency(schedule.calculatedValue)} />
            <Field label="Preço por litro" value={schedule.basePricePerLiter == null ? 'Não informado' : `${formatCurrency(schedule.basePricePerLiter)}/L`} />
            <Field label="Coletor responsável" value={schedule.collectorName || 'Não informado'} />
          </dl>
          {(schedule.distanceKm != null || schedule.collectorEmail || schedule.collectorPhoneNumber) && (
            <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 border-t border-gray-100 pt-4 text-base sm:grid-cols-2">
              {schedule.distanceKm != null && <Field label="Distância do coletor" value={formatValue(schedule.distanceKm, ' km')} />}
              {schedule.collectorEmail && <Field label="E-mail do coletor" value={schedule.collectorEmail} />}
              {schedule.collectorPhoneNumber && <Field label="Telefone do coletor" value={schedule.collectorPhoneNumber} />}
            </dl>
          )}
          {schedule.cancellationReason && (
            <div className="mt-4 rounded-lg border border-red-100 bg-red-50 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-red-700">Motivo do cancelamento</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm text-red-900">{schedule.cancellationReason}</p>
            </div>
          )}
          <div className="mt-4 rounded-lg bg-gray-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Observações do agendamento</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">
              {schedule.notes || 'Nenhuma observação informada'}
            </p>
          </div>
          {schedule.exchangeItems && schedule.exchangeItems.length > 0 && (
            <div className="mt-4 rounded-lg border border-yellow-100 bg-yellow-50 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-yellow-800">Itens da troca</p>
              <ul className="mt-2 space-y-1 text-sm text-gray-800">
                {schedule.exchangeItems.map((item, index) => (
                  <li key={`${item.productId}-${index}`}>
                    {item.productName || 'Produto'} × {item.quantity}
                    {item.totalPrice != null && ` — ${formatValue(item.totalPrice, ' R$')}`}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <details className="mt-4 rounded-lg border border-gray-200 px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium text-gray-700">Mais informações do agendamento</summary>
            <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 text-base sm:grid-cols-2">
              <Field label="Código do agendamento" value={schedule.id} />
              <Field label="Código do ponto" value={schedule.collectionPointId} />
              <Field label="Atribuído em" value={formatDateTime(schedule.assignedAt)} />
              <Field label="Em rota desde" value={formatDateTime(schedule.enRouteAt)} />
              <Field label="Concluído em" value={formatDateTime(schedule.completedAt)} />
              <Field label="Cancelado em" value={formatDateTime(schedule.cancelledAt)} />
              <Field label="Criado em" value={formatDateTime(schedule.createdAt)} />
              <Field label="Atualizado em" value={formatDateTime(schedule.updatedAt)} />
            </dl>
          </details>
        </section>

        <section className="border-t border-gray-100 pt-4" aria-label="Registros desta coleta">
          <h4 className="mb-3 flex items-center gap-2 font-semibold text-gray-800">
            <Package className="h-4 w-4 text-green-700" />
            Dados registrados da coleta
          </h4>
          {records.length === 0 ? (
            <p className="rounded-lg border border-dashed border-gray-200 px-4 py-3 text-sm text-gray-500">
              Ainda não há registro de volume para esta coleta.
            </p>
          ) : (
            <div className="space-y-4">
              {records.map((record) => (
                <div key={record.id} className="rounded-lg border border-green-100 bg-green-50/50 p-4">
                  <dl className="grid min-w-0 grid-cols-1 gap-3 text-base sm:grid-cols-2">
                    <Field label="Data e hora da coleta" value={formatDateTime(record.collectionDate)} />
                    <Field label="Volume coletado" value={formatValue(record.volumeCollectedLiters, ' L')} />
                    <Field label="Volume efetivo" value={formatValue(record.actualVolumeLiters, ' L')} />
                    <Field label="Óleo coletado" value={record.oilType || 'Não informado'} />
                    <Field label="Recipientes" value={record.containerCount != null ? `${record.containerCount}${record.containerType ? ` — ${record.containerType}` : ''}` : 'Não informado'} />
                    <Field label="Qualidade" value={record.qualityRating != null ? `${record.qualityRating}/5` : 'Não avaliada'} />
                    <Field label="Confirmação do estabelecimento" value={record.establishmentConfirmed ? `Confirmada${record.establishmentConfirmedByName ? ` por ${record.establishmentConfirmedByName}` : ''}` : 'Pendente'} />
                    <Field label="Verificação" value={record.verifiedByManager ? `Verificada${record.verifiedByName ? ` por ${record.verifiedByName}` : ''}` : 'Pendente'} />
                    {record.discrepancyFlag && <Field label="Divergência" value={record.discrepancyDetails || 'Sinalizada'} />}
                  </dl>
                  <details className="mt-4 rounded-lg border border-green-100 px-4 py-3">
                    <summary className="cursor-pointer text-sm font-medium text-gray-700">Ver todos os dados do registro</summary>
                    <dl className="mt-4 grid min-w-0 grid-cols-1 gap-3 text-base sm:grid-cols-2">
                      <Field label="Código do registro" value={record.id} />
                      <Field label="Código do agendamento" value={record.scheduleId || 'Não vinculado'} />
                      <Field label="Coletor responsável" value={record.collectorName || record.collectorId} />
                      <Field label="Temperatura" value={formatValue(record.temperatureCelsius, ' °C')} />
                      <Field label="pH" value={formatValue(record.phLevel)} />
                      <Field label="Contaminação" value={formatValue(record.contaminationPercentage, '%')} />
                      <Field label="GPS" value={record.gpsLatitude != null && record.gpsLongitude != null ? `${record.gpsLatitude}, ${record.gpsLongitude}` : 'Não registrado'} />
                      <Field label="Confirmado em" value={formatDateTime(record.establishmentConfirmedAt)} />
                      <Field label="Verificado em" value={formatDateTime(record.verifiedAt)} />
                      <Field label="Agendamento concluído" value={record.scheduleCompleted ? 'Sim' : 'Não'} />
                      <Field label="Qualidade alta" value={record.isHighQuality ? 'Sim' : 'Não'} />
                      <Field label="Contaminação sinalizada" value={record.hasContamination ? 'Sim' : 'Não'} />
                      <Field label="Criado em" value={formatDateTime(record.createdAt)} />
                      <Field label="Atualizado em" value={formatDateTime(record.updatedAt)} />
                      {record.confirmationCode && <Field label="Código de confirmação" value={record.confirmationCode} />}
                      {record.certificateCode && <Field label="Certificado" value={record.certificateCode} />}
                    </dl>
                  </details>
                  {record.notes && (
                    <div className="mt-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Observações do registro</p>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">{record.notes}</p>
                    </div>
                  )}
                  {record.photos && (
                    <div className="mt-4">
                      <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Fotos</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {(Array.isArray(record.photos) ? record.photos : record.photos.split(','))
                          .map((photo) => photo.trim())
                          .filter(Boolean)
                          .map((photo, index) => (
                            <a
                              key={`${record.id}-photo-${index}`}
                              href={photo}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-sm font-medium text-green-800 underline"
                            >
                              Foto {index + 1}<ExternalLink className="h-3 w-3" />
                            </a>
                          ))}
                      </div>
                    </div>
                  )}
                  <div className="mt-4">
                    <Link href={`/records/${record.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-green-800 hover:text-green-900">
                      Abrir registro completo <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {mapUrl && (
          <div className="border-t border-gray-100 pt-4">
            <a href={mapUrl} target="_blank" rel="noreferrer" className="btn-outline min-h-10">
              <Route className="mr-2 h-4 w-4" />
              Abrir rota até o ponto
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

export default function CollectionsPage() {
  const { user } = useAuth();
  const isCollector = user?.role === 'COLLECTOR';

  const schedulesQuery = useQuery<CollectionSchedule[]>({
    queryKey: ['myCollections', 'schedules', user?.id],
    enabled: isCollector,
    queryFn: async () => (await schedulesApi.getMySchedules()).data,
  });

  const mySchedules = (schedulesQuery.data || []).filter(
    (schedule) => schedule.collectorId === user?.id,
  );
  const hasMySchedules = mySchedules.length > 0;

  const recordsQuery = useQuery<CollectionRecord[]>({
    queryKey: ['myCollections', 'records', user?.id, mySchedules.map(({ id }) => id)],
    enabled: isCollector && Boolean(user?.id) && schedulesQuery.isSuccess && hasMySchedules,
    queryFn: async () => {
      if (!user?.id) {
        throw new Error('Identificação do coletor indisponível');
      }
      return (
        await recordsApi.getByCollectorAndDateRange(
        user.id,
        '1900-01-01T00:00:00',
        format(new Date(), "yyyy-MM-dd'T'23:59:59"),
      )
      ).data;
    },
  });

  if (!isCollector) {
    return (
      <div className="card">
        <div className="card-body py-12 text-center">
          <AlertCircle className="mx-auto mb-4 h-12 w-12 text-yellow-500" />
          <h1 className="text-lg font-semibold text-gray-900">Acesso restrito</h1>
          <p className="mt-2 text-gray-500">Esta seção é exclusiva para coletores.</p>
        </div>
      </div>
    );
  }

  if (schedulesQuery.isLoading || (hasMySchedules && recordsQuery.isLoading)) {
    return <div className="flex h-64 items-center justify-center"><div className="spinner h-8 w-8" /></div>;
  }

  if (schedulesQuery.isError || (hasMySchedules && recordsQuery.isError)) {
    return (
      <div className="card">
        <div role="alert" className="card-body text-center text-red-800">
          <AlertCircle className="mx-auto mb-4 h-10 w-10 text-red-500" />
          <h1 className="text-lg font-semibold">Não foi possível carregar suas coletas</h1>
          <p className="mt-1 text-sm">Verifique sua conexão e tente novamente.</p>
          <button
            type="button"
            className="btn-primary mt-4"
            onClick={() => {
              schedulesQuery.refetch();
              recordsQuery.refetch();
            }}
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  const activeSchedules = mySchedules
    .filter((schedule) => ['PENDING', 'CONFIRMED', 'ASSIGNED', 'EN_ROUTE', 'IN_PROGRESS'].includes(schedule.status))
    .sort((a, b) => `${a.scheduledDate}T${a.startTime}`.localeCompare(`${b.scheduledDate}T${b.startTime}`));
  const historySchedules = mySchedules
    .filter((schedule) => HISTORY_STATUSES.includes(schedule.status as ScheduleStatus))
    .sort((a, b) => `${b.scheduledDate}T${b.startTime}`.localeCompare(`${a.scheduledDate}T${a.startTime}`));
  const records = recordsQuery.data || [];
  const recordsBySchedule = new Map<string, CollectionRecord[]>();
  records.forEach((record) => {
    if (!record.scheduleId) return;
    const linkedRecords = recordsBySchedule.get(record.scheduleId) || [];
    linkedRecords.push(record);
    recordsBySchedule.set(record.scheduleId, linkedRecords);
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="page-title">Minhas Coletas</h1>
        <p className="page-subtitle">Acompanhe atribuições, execução, dados registrados e histórico das suas coletas.</p>
      </header>

      <section aria-labelledby="active-collections-heading" className="card">
        <div className="card-header">
        <div className="flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-green-700" />
          <h2 id="active-collections-heading" className="text-lg font-semibold text-gray-900">Atribuídas e em andamento</h2>
        </div>
        </div>
        <div className="card-body space-y-4">
        {activeSchedules.length === 0 && (
          <div className="py-8 text-center text-gray-600">
            <Package className="mx-auto h-10 w-10 text-gray-300" />
            <p className="text-lg font-medium">Não há coletas atribuídas ou em andamento no momento.</p>
            <p className="mt-1 text-sm text-gray-500">As coletas aceitas por você aparecerão aqui com todos os detalhes.</p>
          </div>
        )}
        {activeSchedules.map((schedule) => (
          <CollectionCard
            key={schedule.id}
            schedule={schedule}
            records={recordsBySchedule.get(schedule.id) || []}
          />
        ))}
        </div>
      </section>

      <section aria-labelledby="collection-history-heading" className="card">
        <div className="card-header">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-yellow-600" />
          <h2 id="collection-history-heading" className="text-lg font-semibold text-gray-900">Histórico de coletas</h2>
        </div>
        </div>
        <div className="card-body space-y-4">
        {historySchedules.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-500">
            Ainda não há coletas anteriores no seu histórico.
          </p>
        ) : (
          historySchedules.map((schedule) => (
            <CollectionCard
              key={schedule.id}
              schedule={schedule}
              records={recordsBySchedule.get(schedule.id) || []}
            />
          ))
        )}
        </div>
      </section>
    </div>
  );
}
