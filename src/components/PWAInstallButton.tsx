import React, { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallModal } from './PWAInstallModal';
import { Download, Check } from 'lucide-react';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'banner' | 'pill';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = '',
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);

  // If already installed, show a subtle check indicator in sidebar or nothing in header
  if (isInstalled && variant === 'header') {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') return;
    }
    setModalOpen(true);
  };

  if (variant === 'sidebar') {
    return (
      <>
        <button
          onClick={handleClick}
          className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${
            isInstalled
              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
              : 'bg-blue-500/10 hover:bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-200/80 dark:border-blue-500/25 shadow-sm'
          } ${className}`}
        >
          <span className="flex items-center gap-2">
            {isInstalled ? (
              <Check className="w-4 h-4 text-emerald-500" />
            ) : (
              <Download className="w-4 h-4 text-blue-500" />
            )}
            <span>{isInstalled ? 'التطبيق مثبت' : 'تنزيل التطبيق'}</span>
          </span>
          {!isInstalled && (
            <span className="text-[10px] bg-blue-600 text-white px-2 py-0.5 rounded-full font-bold shadow-sm">
              مجاني
            </span>
          )}
        </button>

        <PWAInstallModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  if (variant === 'banner') {
    if (isInstalled) return null;
    return (
      <>
        <div
          onClick={handleClick}
          className="mx-4 my-2 p-3 bg-gradient-to-r from-blue-600 to-sky-600 rounded-2xl text-white shadow-md shadow-blue-600/20 flex items-center justify-between cursor-pointer hover:opacity-95 transition-all animate-in fade-in"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-md flex items-center justify-center">
              <Download className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-xs font-bold">تنزيل تطبيق «وصول» على هاتفك</p>
              <p className="text-[11px] text-white/85">تجربة شاشة كاملة وسرعة فائقة</p>
            </div>
          </div>
          <span className="px-3 py-1.5 bg-white text-blue-700 font-bold rounded-xl text-xs shrink-0 shadow-sm">
            تثبيت
          </span>
        </div>

        <PWAInstallModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  // Header Variant (default)
  return (
    <>
      <button
        onClick={handleClick}
        className={`flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm active:scale-95 transition-all ${className}`}
        title="تنزيل التطبيق على هاتفك أو حاسوبك"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">تنزيل التطبيق</span>
      </button>

      <PWAInstallModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
};
