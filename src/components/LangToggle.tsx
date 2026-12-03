import { useEffect, useState } from 'react';
import { Languages } from 'lucide-react';
import { cn } from '../lib/utils';

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: {
      translate: {
        TranslateElement: new (
          opts: { pageLanguage: string; includedLanguages: string; autoDisplay: boolean },
          id: string
        ) => void;
      };
    };
  }
}

export function LangToggle() {
  const [isEn, setIsEn] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // 初始化回调
    window.googleTranslateElementInit = () => {
      new window.google!.translate.TranslateElement(
        { pageLanguage: 'zh-CN', includedLanguages: 'en', autoDisplay: false },
        'gt-element',
      );
      setReady(true);
    };

    // 注入 Google Translate 脚本
    if (!document.getElementById('gt-script')) {
      const s = document.createElement('script');
      s.id  = 'gt-script';
      s.src = '//translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      s.async = true;
      document.body.appendChild(s);
    } else {
      // 脚本已存在（页面切换回来）
      const sel = document.querySelector('.goog-te-combo') as HTMLSelectElement | null;
      if (sel) setReady(true);
    }
  }, []);

  const toggle = () => {
    const sel = document.querySelector('.goog-te-combo') as HTMLSelectElement | null;
    if (!sel) return;
    const next = !isEn;
    sel.value = next ? 'en' : 'zh-CN';
    sel.dispatchEvent(new Event('change'));
    setIsEn(next);
  };

  return (
    <>
      {/* Google Translate 挂载点（隐藏） */}
      <div id="gt-element" className="hidden" />

      {/* 切换按钮 */}
      <button
        onClick={toggle}
        disabled={!ready}
        className={cn(
          'flex items-center gap-1 px-2.5 h-7 rounded-full text-xs font-bold border transition-all active:scale-95',
          isEn
            ? 'bg-slate-900 text-white border-slate-900'
            : 'bg-white text-slate-600 border-slate-200',
          !ready && 'opacity-40 cursor-not-allowed'
        )}
      >
        <Languages className="w-3.5 h-3.5" />
        {isEn ? 'EN' : 'EN'}
      </button>
    </>
  );
}
