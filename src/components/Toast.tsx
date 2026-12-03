import { useState, useCallback, useRef } from 'react';
import { CheckCircle, XCircle, AlertCircle, Info } from 'lucide-react';

type ToastType = 'success' | 'error' | 'warning' | 'info';

const CONFIG: Record<ToastType, { icon: typeof CheckCircle; color: string }> = {
  success: { icon: CheckCircle,   color: 'text-emerald-400' },
  error:   { icon: XCircle,       color: 'text-rose-400'    },
  warning: { icon: AlertCircle,   color: 'text-yellow-400'  },
  info:    { icon: Info,          color: 'text-sky-400'      },
};

interface ToastProps {
  message: string;
  type?: ToastType;
}

export function Toast({ message, type = 'success' }: ToastProps) {
  const { icon: Icon, color } = CONFIG[type];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none">
      <div className="bg-slate-900/90 text-white text-sm px-6 py-3.5 rounded-2xl shadow-xl flex items-center gap-2">
        <Icon className={`w-4 h-4 shrink-0 ${color}`} />
        <span className="font-medium">{message}</span>
      </div>
    </div>
  );
}

interface ToastState { message: string; type: ToastType }

export function useToast(duration = 1800) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((message: string, type: ToastType = 'success') => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, type });
    timerRef.current = setTimeout(() => setToast(null), duration);
  }, [duration]);

  const node = toast ? <Toast message={toast.message} type={toast.type} /> : null;

  return { show, node };
}
