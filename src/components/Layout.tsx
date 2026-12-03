import { useNavigate, Outlet } from 'react-router-dom';
import { ChevronLeft, MoreHorizontal } from 'lucide-react';
import { cn } from '../lib/utils';
import { ReactNode } from 'react';
import BottomNav from './BottomNav';

interface HeaderProps {
  title: string;
  showBack?: boolean;
  showMore?: boolean;
  rightNode?: ReactNode;
  className?: string;
}

export function Header({ title, showBack = true, showMore = false, rightNode, className }: HeaderProps) {
  const navigate = useNavigate();

  return (
    <header className={cn(
      "shrink-0 flex items-center justify-between px-4 py-3 bg-white z-20 relative border-b border-slate-100",
      className
    )}>
      <div className="flex items-center gap-1">
        {showBack && (
          <button 
            onClick={() => navigate(-1)}
            className="flex size-8 items-center justify-center transition-colors active:scale-95 -ml-2 text-slate-900"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}
        <h2 className="text-lg font-bold text-slate-900 whitespace-nowrap">
          {title}
        </h2>
      </div>
      
      <div className="flex items-center justify-end min-w-[32px]">
        {rightNode ? rightNode : showMore && (
          <button className="flex size-8 items-center justify-center transition-colors text-slate-900">
            <MoreHorizontal className="w-5 h-5" />
          </button>
        )}
      </div>
    </header>
  );
}

export function AppLayout({ withBottomNav }: { withBottomNav?: boolean }) {
  return (
    <div className="relative mx-auto flex h-[100dvh] max-w-[480px] flex-col bg-white font-sans antialiased overflow-hidden sm:border-x sm:border-slate-100 shadow-2xl">
      <div className="flex-1 overflow-hidden flex flex-col relative bg-[#fdfcf9]">
        <Outlet />
      </div>
      {withBottomNav && <BottomNav />}
    </div>
  );
}
