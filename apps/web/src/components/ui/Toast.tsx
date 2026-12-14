import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, ExternalLink, X } from 'lucide-react';
import clsx from 'clsx';
import { explorerTxUrl } from '@/lib/chain';

interface Toast {
  id: number;
  tone: 'success' | 'error';
  message: string;
  txHash?: string;
}

interface ToastApi {
  push: (toast: Omit<Toast, 'id'>) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const push = useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = Date.now() + Math.random();
      setToasts((all) => [...all.slice(-2), { ...toast, id }]);
      // Errors stay until dismissed so there is time to read the fix.
      if (toast.tone === 'success') setTimeout(() => dismiss(id), 5_000);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ push }), [push]);

  // Re-showing the popover moves it to the top of the top layer, above any dialog opened since.
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (toasts.length > 0) el.showPopover();
  }, [toasts]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        ref={layer}
        popover="manual"
        aria-live="polite"
        className="toast-layer pointer-events-none flex flex-col items-center gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-end"
      >
        {toasts.map((t) => {
          const url = t.txHash ? explorerTxUrl(t.txHash) : undefined;
          const Icon = t.tone === 'success' ? CircleCheck : CircleAlert;
          return (
            <div
              key={t.id}
              role={t.tone === 'error' ? 'alert' : 'status'}
              className={clsx(
                'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-surface p-3 pr-2 text-sm shadow-[0_8px_24px_rgb(20_22_26/0.14)]',
                t.tone === 'success' ? 'border-yes/40' : 'border-no/40',
              )}
            >
              <Icon className={clsx('mt-0.5 size-5 shrink-0', t.tone === 'success' ? 'text-yes' : 'text-no')} aria-hidden />
              <div className="flex-1">
                <p>{t.message}</p>
                {url && (
                  <a href={url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 font-semibold underline underline-offset-2">
                    View transaction <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                )}
              </div>
              <button type="button" onClick={() => dismiss(t.id)} className="grid size-8 cursor-pointer place-items-center rounded-md text-muted hover:text-ink" aria-label="Dismiss">
                <X className="size-4" aria-hidden />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
