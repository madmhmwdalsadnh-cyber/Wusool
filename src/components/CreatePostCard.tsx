import React, { useState, useRef } from 'react';
import { useSocial } from '../context/SocialContext';
import { translations } from '../utils/translations';
import { DEFAULT_AVATAR } from '../utils/defaultAssets';
import { Image as ImageIcon, Send, X } from 'lucide-react';

function resizePostImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1080;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read error'));
    reader.readAsDataURL(file);
  });
}

export const CreatePostCard: React.FC = () => {
  const { lang, user, addPost } = useSocial();
  const t = translations[lang];

  const [content, setContent] = useState('');
  const [selectedTag, setSelectedTag] = useState('عام');
  const [uploadedImage, setUploadedImage] = useState<string>('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizePostImage(file);
      setUploadedImage(dataUrl);
      setPublishError(null);
    } catch {
      setPublishError('تعذر قراءة الصورة المختارة، جرّب صورة أخرى.');
    }
    e.target.value = '';
  };

  const handlePublish = async () => {
    if (!content.trim() || isPublishing) return;
    setIsPublishing(true);
    setPublishError(null);
    try {
      await addPost(content, uploadedImage || undefined, [selectedTag]);
      setContent('');
      setUploadedImage('');
    } catch {
      setPublishError('تعذر نشر المنشور حالياً. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="w-full bg-white dark:bg-[#0d0d10] border border-slate-200/80 dark:border-zinc-800/80 rounded-2xl p-4 shadow-sm mb-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex gap-3">
        <img
          src={user?.avatar || DEFAULT_AVATAR}
          alt={user?.name || 'User avatar'}
          referrerPolicy="no-referrer"
          onError={(e) => {
            if (e.currentTarget.src !== DEFAULT_AVATAR) {
              e.currentTarget.src = DEFAULT_AVATAR;
            }
          }}
          className="w-10 h-10 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-zinc-700"
        />
        <div className="flex-1 space-y-3">
          <textarea
            dir="auto"
            value={content}
            onChange={(e) => {
              setContent(e.target.value);
              if (publishError) setPublishError(null);
            }}
            placeholder={t.createPost}
            rows={2}
            className="w-full text-xs sm:text-sm bg-transparent border-none resize-none focus:outline-none text-slate-900 dark:text-white placeholder-slate-400"
          />

          {publishError && (
            <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {publishError}
            </div>
          )}

          {uploadedImage && (
            <div className="relative rounded-xl overflow-hidden max-h-56 w-full max-w-sm border border-slate-200 dark:border-zinc-800">
              <img src={uploadedImage} alt="Uploaded preview" className="w-full h-full object-cover" />
              <button
                type="button"
                onClick={() => setUploadedImage('')}
                className="absolute top-2 end-2 bg-black/75 text-white rounded-full p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800/80">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`p-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  uploadedImage
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-900'
                }`}
              >
                <ImageIcon className="w-4 h-4 text-emerald-500" />
                <span className="hidden sm:inline">صورة من جهازك</span>
              </button>

              <div className="flex items-center gap-1 flex-wrap">
                {['عام', 'الذكاء_الاصطناعي', 'تقنية', 'تصميم', 'ريادة'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className={`text-[11px] px-2 py-1 rounded-lg transition-colors ${
                      selectedTag === tag
                        ? 'bg-blue-600 text-white font-bold'
                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-900'
                    }`}
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handlePublish}
              disabled={!content.trim() || isPublishing}
              className="min-h-[38px] px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isPublishing ? 'جاري النشر...' : t.publish}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
