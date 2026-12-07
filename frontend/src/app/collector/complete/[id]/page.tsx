'use client';

import { useCallback, useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { schedulesApi, recordsApi, collectionPointsApi, systemConfigApi } from '@/lib/api';
import { CollectionSchedule, CollectionRecord, CollectionPoint, SCHEDULE_STATUS_LABELS, SCHEDULE_STATUS_COLORS } from '@/types';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';
import {
  Package,
  Calendar,
  Clock,
  Truck,
  MapPin,
  AlertTriangle,
  CheckCircle,
  XCircle,
  ArrowLeft,
  AlertCircle,
  Save,
  ChevronDown,
  ChevronUp,
  Droplets,
  Weight,
  Shield,
  Navigation,
  Phone,
} from 'lucide-react';
import { format, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale';

// Helper para parsear data YYYY-MM-DD como data local (evita bug de fuso UTC)
function parseLocalDate(dateString: string): Date {
  return parse(dateString, 'yyyy-MM-dd', new Date());
}
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';

interface CompletionFormData {
  volumeCollectedLiters: number;
  oilType: string;
  containerCount: number;
  containerType: string;
  qualityRating: number;
  temperatureCelsius?: number;
  phLevel?: number;
  contaminationPercentage?: number;
  photos?: string;
  notes?: string;
}

interface CreateRecordRequest extends Omit<CompletionFormData, 'photos'> {
  collectionPointId: string;
  collectorId: string;
  scheduleId: string;
  collectionDate: string;
  photos?: string[];
}

const completionSchema = z.object({
  volumeCollectedLiters: z.number().min(0.1, 'Volume deve ser maior que 0'),
  oilType: z.string().min(1, 'Tipo de óleo é obrigatório'),
  containerCount: z.number().int().min(1, 'Quantidade de recipientes deve ser pelo menos 1'),
  containerType: z.string().min(1, 'Tipo de recipiente é obrigatório'),
  qualityRating: z.number().min(1, 'Avaliação de qualidade é obrigatória').max(5),
  temperatureCelsius: z.number().min(-50).max(200).optional(),
  phLevel: z.number().min(0).max(14).optional(),
  contaminationPercentage: z.number().min(0).max(100).optional(),
  photos: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

const OIL_TYPES = [
  { value: 'vegetal', label: 'Vegetal' },
  { value: 'animal', label: 'Animal' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'misto', label: 'Misto' },
];

export default function CollectionCompletePage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const id = params?.id as string;

  const [showDiscrepancyWarning, setShowDiscrepancyWarning] = useState(false);
  const [discrepancyWarningMessage, setDiscrepancyWarningMessage] = useState('');
  const [pendingConfirmation, setPendingConfirmation] = useState<{ code: string } | null>(null);

  const { data: scheduleData, isLoading: scheduleLoading, error: scheduleError } = useQuery({
    queryKey: ['schedule', id],
    queryFn: () => schedulesApi.getById(id),
    enabled: !!id,
  });

  const { data: pointData } = useQuery({
    queryKey: ['collectionPoint', scheduleData?.data?.collectionPointId],
    queryFn: () => collectionPointsApi.getById(scheduleData?.data?.collectionPointId || ''),
    enabled: !!scheduleData?.data?.collectionPointId,
  });

  const schedule = scheduleData?.data;
  const point = pointData?.data;

  const { data: discrepancyThresholdData } = useQuery({
    queryKey: ['discrepancyThreshold'],
    queryFn: () => systemConfigApi.getDiscrepancyThreshold(),
    enabled: user?.role === 'COLLECTOR',
  });
  const discrepancyThreshold = discrepancyThresholdData?.data ?? 20;

  const createMutation = useMutation({
    mutationFn: (data: CreateRecordRequest) => recordsApi.create(data),
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['collectorSchedules'] });
      queryClient.invalidateQueries({ queryKey: ['schedule', id] });
      queryClient.invalidateQueries({ queryKey: ['collectionPoints'] });
      if (!response.data?.confirmationCode) {
        toast.error('Registro salvo, mas o código de confirmação não foi retornado. Contate o suporte antes de encerrar.');
        return;
      }
      setPendingConfirmation({ code: response.data.confirmationCode });
      toast.success('Coleta registrada e enviada para confirmação do estabelecimento.');
    },
    onError: (error: any) => {
      // Debug completo do erro
      console.error('=== ERRO COMPLETO ===');
      console.error('error:', error);
      console.error('error.response:', error.response);
      console.error('error.response?.data:', error.response?.data);
      console.error('error.response?.status:', error.response?.status);
      console.error('error.message:', error.message);
      console.error('error.config:', error.config);

      const validationErrors = error.response?.data?.validationErrors;
      const errorMessage = error.response?.data?.message;
      const errorCode = error.response?.data?.errorCode;

      if (validationErrors) {
        const messages = Object.entries(validationErrors).map(([field, msg]) => `${field}: ${msg}`).join('; ');
        toast.error(`Erro de validação: ${messages}`);
        console.error('Validation errors:', validationErrors);
      } else if (errorMessage) {
        toast.error(errorMessage);
      } else if (error.response?.data) {
        // Se tem response.data mas não tem message, mostra o objeto
        toast.error(JSON.stringify(error.response.data));
      } else {
        toast.error('Erro ao registrar coleta');
      }
    },
  });

  // Check for discrepancy
  const checkDiscrepancy = useCallback((actualVolume: number) => {
    if (!schedule || !schedule.estimatedVolumeLiters) return;
    const estimated = schedule.estimatedVolumeLiters;
    const diffPercent = Math.abs((actualVolume - estimated) / estimated) * 100;
    if (diffPercent > discrepancyThreshold) {
      setShowDiscrepancyWarning(true);
      setDiscrepancyWarningMessage(
        `Atenção: O volume coletado (${actualVolume.toLocaleString('pt-BR')} L) difere em ${diffPercent.toFixed(1)}% ` +
        `do volume estimado (${estimated.toLocaleString('pt-BR')} L). ` +
        `Isso pode indicar um problema na medição ou no registro.`
      );
    } else {
      setShowDiscrepancyWarning(false);
      setDiscrepancyWarningMessage('');
    }
  }, [discrepancyThreshold, schedule]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CompletionFormData>({
    resolver: zodResolver(completionSchema),
    defaultValues: {
      volumeCollectedLiters: undefined,
      oilType: 'vegetal',
      containerCount: undefined,
      containerType: undefined,
      qualityRating: undefined,
      temperatureCelsius: undefined,
      phLevel: undefined,
      contaminationPercentage: undefined,
      photos: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (schedule?.oilType === 'vegetal' || schedule?.oilType === 'animal') {
      setValue('oilType', schedule.oilType);
    }
  }, [schedule?.oilType, setValue]);

  const handleVolumeChange = (value: number) => {
    setValue('volumeCollectedLiters', value, { shouldValidate: true });
    checkDiscrepancy(value);
  }

  const volume = watch('volumeCollectedLiters');

  // Auto-check discrepancy when volume changes
  useEffect(() => {
    if (volume > 0) {
      checkDiscrepancy(volume);
    }
  }, [volume, checkDiscrepancy]);

  const onSubmit = async (data: CompletionFormData) => {
    if (!schedule) return;

    // Use local date-time string (without timezone) to avoid "future date" validation errors
    // due to timezone differences between client and server
    const now = new Date();
    const localDateTime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

    // Convert comma-separated photos string to array for backend
    const photosArray = data.photos
      ? data.photos.split(',').map(p => p.trim()).filter(p => p.length > 0)
      : [];

    const recordData: CreateRecordRequest = {
      ...data,
      collectionPointId: schedule.collectionPointId,
      collectorId: user?.id || '',
      scheduleId: schedule.id,
      collectionDate: localDateTime,
      volumeCollectedLiters: data.volumeCollectedLiters,
      oilType: data.oilType,
      containerCount: data.containerCount,
      containerType: data.containerType,
      qualityRating: data.qualityRating,
      temperatureCelsius: data.temperatureCelsius,
      phLevel: data.phLevel,
      contaminationPercentage: data.contaminationPercentage,
      photos: photosArray,
      notes: data.notes,
    };

    createMutation.mutate(recordData);
  };

  if (!id) {
    return null;
  }

  if (scheduleLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner w-8 h-8"></div>
      </div>
    );
  }

  if (scheduleError || !schedule) {
    return (
      <div className="card">
        <div className="card-body text-center py-12">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
          <h3 className="text-lg font-semibold text-gray-900">Agendamento não encontrado</h3>
          <p className="text-gray-500 mt-2">O agendamento solicitado não existe ou foi removido.</p>
          <button onClick={() => router.push('/collector')} className="btn-primary mt-4 inline-flex">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar para o painel
          </button>
        </div>
      </div>
    );
  }

  if (pendingConfirmation) {
    return (
      <div className="card max-w-2xl mx-auto">
        <div className="card-body text-center py-10 space-y-4">
          <CheckCircle className="w-14 h-14 mx-auto text-green-600" />
          <h1 className="text-2xl font-semibold">Coleta registrada</h1>
          <p className="text-gray-600">
            Mostre este código ao responsável do estabelecimento. A coleta só será concluída após ele confirmar o volume na conta do estabelecimento.
          </p>
          <p className="inline-block rounded-lg bg-gray-100 px-6 py-3 font-mono text-2xl font-bold tracking-widest">
            {pendingConfirmation.code}
          </p>
          <div>
            <button onClick={() => router.push('/collector')} className="btn-primary">
              Voltar ao painel do coletor
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (schedule.status !== 'IN_PROGRESS') {
    return (
      <div className="card">
        <div className="card-body text-center py-12">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-yellow-500" />
          <h3 className="text-lg font-semibold text-gray-900">Agendamento não pode ser finalizado</h3>
          <p className="text-gray-500 mt-2">
            Este agendamento está com status <strong>{SCHEDULE_STATUS_LABELS[schedule.status as keyof typeof SCHEDULE_STATUS_LABELS]}</strong>.
            A coleta só pode ser registrada depois que o coletor chegar ao ponto.
          </p>
          <button onClick={() => router.push(`/schedules/${id}`)} className="btn-primary mt-4 inline-flex">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar para detalhes
          </button>
        </div>
      </div>
    );
  }

  const discrepancyPercent = schedule.estimatedVolumeLiters && volume > 0
    ? Math.abs((volume - schedule.estimatedVolumeLiters) / schedule.estimatedVolumeLiters) * 100
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button onClick={() => router.back()} className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="page-title">Finalizar Coleta</h1>
            <p className="page-subtitle">{schedule.collectionPointName} - {format(new Date(), 'dd/MM/yyyy HH:mm', { locale: ptBR })}</p>
          </div>
        </div>
        <span className={`badge ${SCHEDULE_STATUS_COLORS[schedule.status as keyof typeof SCHEDULE_STATUS_COLORS]}`}>
          {SCHEDULE_STATUS_LABELS[schedule.status as keyof typeof SCHEDULE_STATUS_LABELS]}
        </span>
      </div>

      {/* Discrepancy Warning Modal */}
      {showDiscrepancyWarning && (
        <div className="modal-overlay" onClick={() => setShowDiscrepancyWarning(false)}>
          <div className="modal-content max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header border-red-200">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                <AlertTriangle className="w-5 h-5 text-yellow-600" />
                <span>Discrepância Detectada</span>
              </h3>
            </div>
            <div className="modal-body p-6">
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
                <p className="text-sm text-yellow-800">{discrepancyWarningMessage}</p>
              </div>
              <div className="modal-footer mt-4">
                <button
                  onClick={() => setShowDiscrepancyWarning(false)}
                  className="btn-primary"
                >
                  Entendi, continuar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <div className="lg:col-span-2 space-y-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
            {/* Volume & Basic Info */}
            <div className="card">
              <div className="card-header">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                  <Package className="w-5 h-5 text-primary-600" />
                  <span>Informações da Coleta</span>
                </h3>
              </div>
              <div className="card-body space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Volume Coletado (L) *</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        {...register('volumeCollectedLiters', { valueAsNumber: true })}
                        className={`input ${errors.volumeCollectedLiters ? 'input-error' : ''} text-2xl font-bold text-center`}
                        placeholder="0.0"
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-lg">L</span>
                    </div>
                    {errors.volumeCollectedLiters && <p className="error-message">{errors.volumeCollectedLiters.message}</p>}

                    {schedule.estimatedVolumeLiters && (
                      <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                        <p className="text-xs text-gray-500">Volume Estimado: {schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L</p>
                        <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden mt-2">
                          <div
                            className={`h-full rounded-full transition-all ${
                              discrepancyPercent > discrepancyThreshold ? 'bg-red-500' : discrepancyPercent > discrepancyThreshold / 2 ? 'bg-yellow-500' : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min((volume / schedule.estimatedVolumeLiters) * 100, 100)}%` }}
                          />
                        </div>
                        <p className="text-xs text-gray-500 mt-1 text-right">
                          {((volume / schedule.estimatedVolumeLiters) * 100).toFixed(1)}% do estimado
                          {discrepancyPercent > discrepancyThreshold && (
                            <span className="text-red-600 ml-2">
                              {'⚠ Diferença acima do limite de '}{discrepancyThreshold}%
                            </span>
                          )}
                        </p>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="label">Tipo de Óleo *</label>
                    <select {...register('oilType')} className={`input ${errors.oilType ? 'input-error' : ''}`}>
                      {OIL_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>{type.label}</option>
                      ))}
                    </select>
                    {errors.oilType && <p className="error-message">{errors.oilType.message}</p>}
                  </div>

                  <div>
                    <label className="label">Quantidade de Recipientes *</label>
                    <input
                      type="number"
                      min="1"
                      {...register('containerCount', {
                        setValueAs: (value: string) => value === '' ? undefined : Number(value),
                      })}
                      className="input"
                      placeholder="Ex: 5"
                    />
                  </div>

                  <div>
                    <label className="label">Tipo de Recipiente *</label>
                    <input
                      {...register('containerType', {
                        setValueAs: (value: string) => value?.trim() === '' ? undefined : value?.trim(),
                      })}
                      className="input"
                      placeholder="Ex: Tambor 200L, IBC 1000L"
                    />
                  </div>

                  <div>
                    <label className="label">Avaliação de Qualidade (1-5) *</label>
                    <select
                      {...register('qualityRating', {
                        setValueAs: (value: string) => value === '' ? undefined : Number(value),
                      })}
                      className="input"
                    >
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
                      {...register('temperatureCelsius', {
                        setValueAs: (value: string) => value === '' ? undefined : Number(value),
                      })}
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
                      {...register('phLevel', {
                        setValueAs: (value: string) => value === '' ? undefined : Number(value),
                      })}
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
                      {...register('contaminationPercentage', {
                        setValueAs: (value: string) => value === '' ? undefined : Number(value),
                      })}
                      className="input"
                      placeholder="Ex: 5"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Quality Indicators */}
            <div className="card">
              <div className="card-header">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                  <Shield className="w-5 h-5 text-primary-600" />
                  <span>Indicadores de Qualidade</span>
                </h3>
              </div>
              <div className="card-body">
                <QualityIndicator
                  label="Qualidade"
                  value={watch('qualityRating') ? `${watch('qualityRating')}/5` : 'Não avaliado'}
                  icon={<Shield className="w-5 h-5" />}
                  color="text-yellow-600"
                  threshold={3}
                  current={watch('qualityRating') || 0}
                />
                <QualityIndicator
                  label="Temperatura"
                  value={watch('temperatureCelsius') !== undefined ? `${watch('temperatureCelsius')}°C` : 'Não informado'}
                  icon={<Droplets className="w-5 h-5" />}
                  color="text-orange-600"
                  threshold={30}
                  current={watch('temperatureCelsius') || 0}
                />
                <QualityIndicator
                  label="pH"
                  value={watch('phLevel') != null ? watch('phLevel')!.toFixed(1) : 'Não informado'}
                  icon={<Weight className="w-5 h-5" />}
                  color="text-blue-600"
                  threshold={7}
                  current={watch('phLevel') || 0}
                  isPh={true}
                />
                <QualityIndicator
                  label="Contaminação"
                  value={watch('contaminationPercentage') !== undefined ? `${watch('contaminationPercentage')}%` : 'Não informado'}
                  icon={<AlertTriangle className="w-5 h-5" />}
                  color="text-red-600"
                  threshold={10}
                  current={watch('contaminationPercentage') || 0}
                  inverse={true}
                />
              </div>
            </div>

            {/* Establishment confirmation */}
            <div className="card border-blue-200">
              <div className="card-header bg-blue-50 border-blue-200">
                <h3 className="text-lg font-semibold text-gray-900 flex items-center space-x-2">
                  <CheckCircle className="w-5 h-5 text-blue-600" />
                  <span>Confirmação do Estabelecimento</span>
                </h3>
              </div>
              <div className="card-body space-y-4">
                <p className="text-sm text-gray-600">
                  Após registrar o volume, o sistema gerará um código. Informe-o ao estabelecimento para que confirme a coleta na própria conta.
                  O agendamento só será concluído depois dessa confirmação.
                </p>
              </div>
            </div>

            {/* Additional Info */}
            <div className="card">
              <div className="card-header">
                <h3 className="text-lg font-semibold text-gray-900">Informações Adicionais</h3>
              </div>
              <div className="card-body space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label">Fotos (URLs separadas por vírgula)</label>
                    <input
                      {...register('photos', {
                        setValueAs: (value: string) => value?.trim() === '' ? undefined : value?.trim(),
                      })}
                      className="input"
                      placeholder="https://exemplo.com/foto1.jpg, https://exemplo.com/foto2.jpg"
                    />
                  </div>
                  <div>
                    <label className="label">Observações</label>
                    <textarea
                      {...register('notes', {
                        setValueAs: (value: string) => value?.trim() === '' ? undefined : value?.trim(),
                      })}
                      className="input"
                      rows={3}
                      placeholder="Observações adicionais sobre a coleta..."
                    />
                  </div>
                </div>

              </div>
            </div>

            {/* Submit */}
            <div className="flex justify-end space-x-3">
              <button
                type="button"
                onClick={() => router.push(`/schedules/${id}`)}
                className="btn-outline"
              >
                <XCircle className="w-4 h-4 mr-2" />
                Cancelar
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending}
                className="btn-success"
              >
                <Save className="w-4 h-4 mr-2" />
                {createMutation.isPending ? 'Registrando...' : 'Registrar Coleta e Finalizar'}
              </button>
            </div>
          </form>
        </div>

        {/* Sidebar - Schedule Info */}
        <div className="space-y-6">
          <div className="card">
            <div className="card-header">
              <h3 className="text-lg font-semibold text-gray-900">Detalhes do Agendamento</h3>
            </div>
            <div className="card-body space-y-4">
              <InfoRow label="Ponto de Coleta" value={schedule.collectionPointName} icon={<MapPin className="w-5 h-5" />} color="text-blue-600" />
              <InfoRow label="Data" value={format(parseLocalDate(schedule.scheduledDate), 'dd/MM/yyyy', { locale: ptBR })} icon={<Calendar className="w-5 h-5" />} color="text-blue-600" />
              <InfoRow label="Horário" value={`${schedule.startTime}${schedule.endTime ? ` - ${schedule.endTime}` : ''}`} icon={<Clock className="w-5 h-5" />} color="text-blue-600" />
              <InfoRow label="Volume Estimado" value={schedule.estimatedVolumeLiters ? `${schedule.estimatedVolumeLiters.toLocaleString('pt-BR')} L` : 'Não informado'} icon={<Package className="w-5 h-5" />} color="text-blue-600" />
              <InfoRow label="Status" value={SCHEDULE_STATUS_LABELS[schedule.status as keyof typeof SCHEDULE_STATUS_LABELS]} icon={<Truck className="w-5 h-5" />} color="text-blue-600" badgeClass={SCHEDULE_STATUS_COLORS[schedule.status as keyof typeof SCHEDULE_STATUS_COLORS]} />

              {point && (
                <div className="pt-4 border-t border-gray-200">
                  <p className="font-medium text-gray-900 mb-2">Endereço do Ponto</p>
                  <p className="text-sm text-gray-600">{point.address}</p>
                  <p className="text-sm text-gray-600">{point.neighborhood}, {point.city}/{point.state}</p>
                  {point.contactName && (
                    <p className="text-sm text-gray-600 mt-1">Contato: {point.contactName} - {point.contactPhone || 'N/A'}</p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="card">
            <div className="card-header">
              <h3 className="text-lg font-semibold text-gray-900">Ações Rápidas</h3>
            </div>
            <div className="card-body space-y-2">
              <button
                onClick={() => {
                  if (point?.latitude != null && point.longitude != null) {
                    window.open(`https://www.google.com/maps/dir/?api=1&destination=${point.latitude},${point.longitude}`, '_blank');
                  } else if (point) {
                    const address = [point.address, point.neighborhood, point.city, point.state]
                      .filter(Boolean)
                      .join(', ');
                    window.open(
                      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
                      '_blank',
                    );
                  } else {
                    const address = [
                      schedule.collectionPointAddress,
                      schedule.collectionPointNeighborhood,
                      schedule.collectionPointCity,
                      schedule.collectionPointState,
                    ].filter(Boolean).join(', ');
                    window.open(
                      `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`,
                      '_blank',
                    );
                  }
                }}
                className="btn-outline w-full justify-start"
              >
                <Navigation className="w-4 h-4 mr-2" />
                Abrir Rota no Maps
              </button>
              <button
                onClick={() => {
                  if (point?.contactPhone) {
                    window.open(`tel:${point.contactPhone.replace(/\D/g, '')}`, '_self');
                  }
                }}
                disabled={!point?.contactPhone}
                className="btn-outline w-full justify-start"
              >
                <Phone className="w-4 h-4 mr-2" />
                Ligar para Contato
              </button>
              <button
                onClick={() => router.push(`/incidents/new?pointId=${schedule.collectionPointId}&scheduleId=${id}`)}
                className="btn-outline w-full justify-start text-yellow-600 border-yellow-300 hover:bg-yellow-50"
              >
                <AlertTriangle className="w-4 h-4 mr-2" />
                Reportar Incidente
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ label, value, icon, color, badgeClass }: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
  badgeClass?: string;
}) {
  return (
    <div className="flex items-center space-x-3">
      <div className={`p-2 rounded-lg bg-white ${color}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-gray-500 truncate">{label}</p>
        {badgeClass ? (
          <span className={`badge ${badgeClass}`}>{value}</span>
        ) : (
          <p className="text-sm font-semibold text-gray-900 truncate">{value}</p>
        )}
      </div>
    </div>
  );
}

function QualityIndicator({
  label,
  value,
  icon,
  color,
  threshold,
  current,
  isPh = false,
  inverse = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
  threshold: number;
  current: number;
  isPh?: boolean;
  inverse?: boolean;
}) {
  let isGood = false;
  if (isPh) {
    isGood = current >= 6.5 && current <= 7.5;
  } else if (inverse) {
    isGood = current <= threshold;
  } else {
    isGood = current >= threshold;
  }

  return (
    <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded-lg">
      <div className={`p-2 rounded-lg bg-white ${color}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-gray-500 truncate">{label}</p>
        <p className="text-sm font-semibold text-gray-900 truncate">{value}</p>
      </div>
      <span className={`badge ${isGood ? 'badge-success' : 'badge-danger'}`}>
        {isGood ? 'OK' : 'Atenção'}
      </span>
    </div>
  );
}