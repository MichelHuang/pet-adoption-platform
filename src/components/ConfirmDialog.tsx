import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';

interface Props {
  title: string;
  desc?: string;
  icon?: ReactNode;
  confirmText?: string;
  confirmClassName?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  desc,
  icon,
  confirmText = '确认',
  confirmClassName = 'bg-red-500 text-white',
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 px-8">
      <div className="bg-white rounded-2xl w-full max-w-xs shadow-xl overflow-hidden">
        <div className="px-6 pt-6 pb-4 text-center">
          {icon && (
            <div className="flex items-center justify-center w-11 h-11 rounded-full bg-red-50 mx-auto mb-3">
              <span className="text-red-500">{icon}</span>
            </div>
          )}
          <p className="text-[15px] font-semibold text-gray-900">{title}</p>
          {desc && <p className="text-sm text-gray-500 mt-1.5">{desc}</p>}
        </div>
        <div className="flex border-t border-gray-100">
          <button
            onClick={onCancel}
            className="flex-1 py-3.5 text-sm text-gray-500 border-r border-gray-100"
          >
            取消
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`flex-1 py-3.5 text-sm font-medium flex items-center justify-center ${confirmClassName}`}
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
