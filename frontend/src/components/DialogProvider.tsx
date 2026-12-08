'use client';

import { createContext, ReactNode, useContext, useState } from 'react';
import { AlertTriangle, XCircle } from 'lucide-react';

type DialogOptions = {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
};

type ActiveDialog =
  | (DialogOptions & { type: 'confirm'; resolve: (value: boolean) => void })
  | (DialogOptions & { type: 'prompt'; resolve: (value: string | null) => void; placeholder?: string })
  | { type: 'alert'; title: string; message: string; resolve: () => void };

interface DialogContextValue {
  confirm: (options: DialogOptions) => Promise<boolean>;
  prompt: (options: DialogOptions & { placeholder?: string }) => Promise<string | null>;
  alert: (options: { title: string; message: string }) => Promise<void>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<ActiveDialog | null>(null);
  const [promptValue, setPromptValue] = useState('');

  const confirm = (options: DialogOptions) =>
    new Promise<boolean>((resolve) => setDialog({ ...options, type: 'confirm', resolve }));

  const prompt = (options: DialogOptions & { placeholder?: string }) =>
    new Promise<string | null>((resolve) => {
      setPromptValue('');
      setDialog({ ...options, type: 'prompt', resolve });
    });

  const alert = (options: { title: string; message: string }) =>
    new Promise<void>((resolve) => setDialog({ ...options, type: 'alert', resolve }));

  const close = (result?: boolean | string | null) => {
    if (!dialog) return;
    if (dialog.type === 'confirm') dialog.resolve(result === true);
    if (dialog.type === 'prompt') dialog.resolve(typeof result === 'string' ? result : null);
    if (dialog.type === 'alert') dialog.resolve();
    setDialog(null);
  };

  return (
    <DialogContext.Provider value={{ confirm, prompt, alert }}>
      {children}
      {dialog && (
        <div
          className="modal-overlay"
          onKeyDown={(event) => {
            if (event.key === 'Escape') close(null);
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close(null);
          }}
        >
          <div
            className="modal-content max-w-md"
            role={dialog.type === 'alert' ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby="app-dialog-title"
            aria-describedby="app-dialog-message"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="modal-header">
              <div className="flex items-center gap-3">
                <div className={`rounded-full p-2 ${dialog.type === 'confirm' && dialog.destructive ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'}`}>
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <h2 id="app-dialog-title" className="text-lg font-semibold text-gray-900">
                  {dialog.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => close(null)}
                className="p-2 rounded-lg text-gray-500 hover:text-gray-700 hover:bg-gray-100"
                aria-label="Fechar"
              >
                <XCircle className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-5 p-6">
              <p id="app-dialog-message" className="whitespace-pre-line text-sm text-gray-600">
                {dialog.message}
              </p>
              {dialog.type === 'prompt' && (
                <textarea
                  autoFocus
                  value={promptValue}
                  onChange={(event) => setPromptValue(event.target.value)}
                  placeholder={dialog.placeholder}
                  className="input min-h-24"
                />
              )}
              <div className="flex justify-end gap-3">
                {dialog.type !== 'alert' && (
                  <button type="button" onClick={() => close(null)} className="btn-secondary">
                    Cancelar
                  </button>
                )}
                <button
                  type="button"
                  autoFocus={dialog.type !== 'prompt'}
                  onClick={() => close(dialog.type === 'prompt' ? promptValue : true)}
                  className={dialog.type !== 'alert' && dialog.destructive ? 'btn-danger' : 'btn-primary'}
                >
                  {dialog.type === 'alert' ? 'Entendi' : dialog.confirmLabel || (dialog.type === 'prompt' ? 'Continuar' : 'Confirmar')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useDialog must be used within DialogProvider');
  return context;
}
