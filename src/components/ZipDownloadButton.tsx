import React, { useState } from 'react';
import { downloadProjectZip } from '../utils/downloadZip';
import { Download, Check, Loader2, FileArchive } from 'lucide-react';

interface ZipDownloadButtonProps {
  className?: string;
  variant?: 'header' | 'banner' | 'modal';
}

export const ZipDownloadButton: React.FC<ZipDownloadButtonProps> = ({
  className = '',
  variant = 'header',
}) => {
  const [status, setStatus] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle');

  const handleDownload = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await downloadProjectZip((newStatus) => {
      setStatus(newStatus);
      if (newStatus === 'done') {
        setTimeout(() => setStatus('idle'), 3500);
      }
    });
  };

  if (variant === 'banner') {
    return (
      <div className={`p-3 bg-gradient-to-r from-slate-800 to-slate-900 border border-slate-700/80 rounded-2xl text-white shadow-sm flex items-center justify-between ${className}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
            <FileArchive className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <p className="text-xs font-bold">ملف كود التطبيق المصدري (wusool-app.zip)</p>
            <p className="text-[11px] text-slate-300">جاهز للتحميل المباشر</p>
          </div>
        </div>
        <button
          onClick={handleDownload}
          disabled={status === 'downloading'}
          className="px-3.5 py-2 bg-white text-slate-900 font-bold rounded-xl text-xs shrink-0 shadow-sm hover:bg-slate-100 transition-all flex items-center gap-1.5 active:scale-95"
        >
          {status === 'downloading' ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>جاري التحميل...</span>
            </>
          ) : status === 'done' ? (
            <>
              <Check className="w-4 h-4 text-emerald-600" />
              <span>تم التنزيل</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4 text-blue-600" />
              <span>تحميل ZIP</span>
            </>
          )}
        </button>
      </div>
    );
  }

  // Header button variant
  return (
    <button
      onClick={handleDownload}
      disabled={status === 'downloading'}
      className={`flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700/80 rounded-xl text-xs font-bold active:scale-95 transition-all ${className}`}
      title="تحميل كود المشروع كملف ZIP"
    >
      {status === 'downloading' ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" />
          <span className="hidden sm:inline">جاري التنزيل...</span>
        </>
      ) : status === 'done' ? (
        <>
          <Check className="w-3.5 h-3.5 text-emerald-500" />
          <span className="hidden sm:inline">تم التنزيل</span>
        </>
      ) : (
        <>
          <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span className="hidden sm:inline">ملف ZIP</span>
        </>
      )}
    </button>
  );
};
