import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);
let counter = 0;

const STYLES = {
  success: { icon: CheckCircle2, ring: 'border-emerald-500/30 bg-surface/95 backdrop-blur-xl', text: 'text-ink-900', iconColor: 'text-emerald-500' },
  error: { icon: AlertTriangle, ring: 'border-rose-500/30 bg-surface/95 backdrop-blur-xl', text: 'text-ink-900', iconColor: 'text-rose-500' },
  info: { icon: Info, ring: 'border-brand-500/25 bg-surface/95 backdrop-blur-xl', text: 'text-ink-900', iconColor: 'text-brand-500' }
};

export const ToastProvider = ({ children }) => {
  const [items, setItems] = useState([]);

  const dismiss = useCallback((id) => setItems((list) => list.filter((item) => item.id !== id)), []);

  const push = useCallback((message, tone = 'info', title) => {
    const id = ++counter;
    setItems((list) => [...list.slice(-3), { id, message, tone, title }]);
    setTimeout(() => dismiss(id), 4800);
  }, [dismiss]);

  const toast = {
    success: (message, title) => push(message, 'success', title),
    error: (message, title) => push(message, 'error', title),
    info: (message, title) => push(message, 'info', title)
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6">
        {items.map((item) => {
          const style = STYLES[item.tone] || STYLES.info;
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              role="status"
              className={`animate-in pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 shadow-lift ${style.ring}`}
            >
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconColor}`} />
              <div className={`flex-1 text-[13px] leading-5 ${style.text}`}>
                {item.title && <p className="font-semibold">{item.title}</p>}
                <p>{item.message}</p>
              </div>
              <button onClick={() => dismiss(item.id)} className="rounded p-1 text-ink-400 hover:bg-ink-100 hover:text-ink-700" aria-label="Dismiss">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
};
