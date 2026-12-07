'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, Clock, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { recordsApi } from '@/lib/api';
import { CollectionRecord } from '@/types';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function CollectionConfirmationsPage() {
  const queryClient = useQueryClient();
  const [codes, setCodes] = useState<Record<string, string>>({});
  const { data, isLoading, error } = useQuery({
    queryKey: ['establishmentPendingConfirmations'],
    queryFn: () => recordsApi.getPendingEstablishmentConfirmations(),
    refetchInterval: 3000,
  });

  const confirmMutation = useMutation({
    mutationFn: ({ id, code }: { id: string; code: string }) =>
      recordsApi.confirmCollection(id, code.trim().toUpperCase()),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['establishmentPendingConfirmations'] });
      queryClient.invalidateQueries({ queryKey: ['records'] });
      queryClient.invalidateQueries({ queryKey: ['record', variables.id] });
      toast.success('Coleta confirmada. O agendamento foi concluído.');
    },
    onError: (requestError: any) => {
      toast.error(requestError.response?.data?.message || 'Não foi possível confirmar a coleta');
    },
  });

  const records: CollectionRecord[] = data?.data || [];

  if (isLoading) {
    return <div className="flex items-center justify-center h-64"><div className="spinner w-8 h-8" /></div>;
  }

  if (error) {
    return (
      <div className="card">
        <div className="card-body text-center py-12">
          <AlertCircle className="w-12 h-12 mx-auto mb-4 text-red-500" />
          <h1 className="text-lg font-semibold">Não foi possível carregar as confirmações</h1>
          <p className="text-gray-500 mt-2">Tente atualizar a página.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">Confirmar coletas</h1>
        <p className="page-subtitle">Confira o volume informado e insira o código fornecido pelo coletor para concluir.</p>
      </div>
      {records.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-12">
            <CheckCircle className="w-12 h-12 mx-auto mb-4 text-green-500" />
            <p className="text-lg text-gray-700">Nenhuma coleta aguardando confirmação</p>
          </div>
        </div>
      ) : records.map((record) => (
        <section className="card" key={record.id}>
          <div className="card-header flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">{record.collectionPointName}</h2>
              <p className="text-sm text-gray-500">
                {format(new Date(record.collectionDate), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
              </p>
            </div>
            <span className="badge bg-yellow-100 text-yellow-800"><Clock className="w-3 h-3 mr-1" />Aguardando confirmação</span>
          </div>
          <div className="card-body space-y-4">
            <p>Volume registrado pelo coletor: <strong>{record.actualVolumeLiters ?? record.volumeCollectedLiters} L</strong></p>
            {record.discrepancyFlag && (
              <div className="rounded-lg border border-yellow-300 bg-yellow-50 p-3 text-sm text-yellow-900">
                <strong>Volume sinalizado para revisão.</strong> {record.discrepancyDetails}
              </div>
            )}
            <form
              className="flex flex-col sm:flex-row gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const code = codes[record.id]?.trim();
                if (!code) {
                  toast.error('Informe o código fornecido pelo coletor');
                  return;
                }
                confirmMutation.mutate({ id: record.id, code });
              }}
            >
              <label className="sr-only" htmlFor={`code-${record.id}`}>Código de confirmação</label>
              <input
                id={`code-${record.id}`}
                value={codes[record.id] || ''}
                onChange={(event) => setCodes((current) => ({ ...current, [record.id]: event.target.value.toUpperCase() }))}
                className="input font-mono uppercase"
                placeholder="Código fornecido pelo coletor"
                maxLength={8}
                autoComplete="off"
              />
              <button
                type="submit"
                disabled={confirmMutation.isPending || !codes[record.id]?.trim()}
                className="btn-primary whitespace-nowrap"
              >
                <CheckCircle className="w-4 h-4 mr-2" />
                Confirmar coleta
              </button>
            </form>
          </div>
        </section>
      ))}
    </div>
  );
}
