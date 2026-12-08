'use client';

import { useEffect } from 'react';
import { CalendarDays, CheckCircle2, Clock3, MapPin, X } from 'lucide-react';
import { format, parse } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CollectionSchedule } from '@/types';

interface AcceptCollectionModalProps {
  schedule: CollectionSchedule | null;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function AcceptCollectionModal({
  schedule,
  isLoading,
  onClose,
  onConfirm,
}: AcceptCollectionModalProps) {
  useEffect(() => {
    if (!schedule) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isLoading) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [schedule, isLoading, onClose]);

  if (!schedule) return null;

  const formattedDate = format(
    parse(schedule.scheduledDate.slice(0, 10), 'yyyy-MM-dd', new Date()),
    "EEEE, dd 'de' MMMM",
    { locale: ptBR },
  );
  const address = [
    schedule.collectionPointAddress,
    schedule.collectionPointNeighborhood,
    [schedule.collectionPointCity, schedule.collectionPointState].filter(Boolean).join('/'),
  ].filter(Boolean).join(', ');

  return (
    <div
      className="modal-overlay z-[80]"
      onClick={() => {
        if (!isLoading) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="accept-collection-title"
        aria-describedby="accept-collection-description"
        className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative bg-gradient-to-br from-green-700 to-green-900 px-6 pb-7 pt-6 text-white">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Fechar confirmação"
            className="absolute right-4 top-4 rounded-full p-2 text-white/80 transition hover:bg-white/15 hover:text-white disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-yellow-400 text-green-950 shadow-lg shadow-black/10">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h2 id="accept-collection-title" className="text-xl font-bold">
            Confirmar coleta
          </h2>
          <p id="accept-collection-description" className="mt-2 max-w-sm text-sm leading-relaxed text-green-50">
            Aceitar esta coleta? Você será atribuído como coletor responsável.
          </p>
        </div>

        <div className="space-y-4 p-6">
          <div className="rounded-xl border border-green-100 bg-green-50/70 p-4">
            <p className="font-semibold text-gray-900">{schedule.collectionPointName || 'Ponto de coleta'}</p>
            {address && (
              <p className="mt-2 flex items-start gap-2 text-sm text-gray-600">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-green-700" />
                <span>{address}</span>
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm text-gray-700">
              <span className="inline-flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-green-700" />
                <span className="capitalize">{formattedDate}</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock3 className="h-4 w-4 text-green-700" />
                {schedule.startTime.slice(0, 5)}
                {schedule.endTime ? ` – ${schedule.endTime.slice(0, 5)}` : ''}
              </span>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-gray-600">
            Ao aceitar, esta coleta será vinculada ao seu perfil e ficará atribuída a você.
          </p>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-gray-100 bg-gray-50 px-6 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onClose} disabled={isLoading} className="btn-outline justify-center">
            Voltar
          </button>
          <button type="button" onClick={onConfirm} disabled={isLoading} className="btn-success justify-center">
            <CheckCircle2 className="mr-2 h-4 w-4" />
            {isLoading ? 'Aceitando...' : 'Aceitar coleta'}
          </button>
        </div>
      </section>
    </div>
  );
}
