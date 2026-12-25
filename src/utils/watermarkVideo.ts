// Utility to add a dynamic social watermark (like Instagram Reels & TikTok) to downloaded videos
export interface WatermarkExportOptions {
  videoUrl: string;
  authorName: string;
  authorHandle: string;
  signal?: AbortSignal;
  onProgress?: (progress: number, statusText: string) => void;
}

export interface WatermarkExportResult {
  blob: Blob;
  downloadUrl: string;
  fileName: string;
}

/**
 * Downloads a video with an authentic burned-in watermark overlay:
 * - Dynamic moving badge (alternates corners to prevent easy cropping, like TikTok/Instagram)
 * - Official "وصول | Wusool" branding
 * - Creator handle
 * - Audio preservation via Web Audio API + MediaStreamDestination
 */
export async function exportVideoWithWatermark(
  options: WatermarkExportOptions
): Promise<WatermarkExportResult> {
  const { videoUrl, authorHandle, signal, onProgress } = options;
  const cleanHandle = authorHandle.startsWith('@') ? authorHandle : `@${authorHandle}`;

  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  onProgress?.(5, 'جاري تحضير وتجهيز الفيديو...');

  // Create offscreen video element
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.src = videoUrl;
  video.muted = false; // Routed through AudioContext destination without speaker blast
  video.volume = 1;
  video.playsInline = true;
  video.preload = 'auto';

  const cleanupVideo = () => {
    try {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } catch {
      // ignore cleanup error
    }
  };

  // Wait for first frame data
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      cleanupVideo();
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }

    const onAbort = () => {
      cleanupVideo();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    const done = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    };

    video.onloadeddata = done;
    video.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      cleanupVideo();
      reject(new Error('فشل تحميل بيانات الفيديو المصدر'));
    };
    video.load();
  });

  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  const width = video.videoWidth || 720;
  const height = video.videoHeight || 1280;

  // Offscreen Canvas
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    cleanupVideo();
    throw new Error('Canvas 2D context not available');
  }

  // Audio setup (silently routed into recorded MediaStreamDestination)
  let audioStream: MediaStream | null = null;
  let audioContext: AudioContext | null = null;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      audioContext = new AudioCtx();
      if (audioContext.state === 'suspended') {
        await audioContext.resume().catch(() => {});
      }
      const source = audioContext.createMediaElementSource(video);
      const destination = audioContext.createMediaStreamDestination();
      source.connect(destination);
      audioStream = destination.stream;
    }
  } catch (err) {
    console.warn('Audio context initialization skipped (silent or CORS restriction):', err);
  }

  // Canvas Stream at 30 FPS
  const canvasStream = (canvas as any).captureStream ? (canvas as any).captureStream(30) : null;
  if (!canvasStream) {
    cleanupVideo();
    if (audioContext && audioContext.state !== 'closed') {
      audioContext.close().catch(() => {});
    }
    throw new Error('Canvas captureStream not supported in this browser');
  }

  // Combined tracks
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
  const hasAudio = Boolean(audioStream && audioStream.getAudioTracks().length > 0);
  if (hasAudio && audioStream) {
    tracks.push(...audioStream.getAudioTracks());
  }
  const combinedStream = new MediaStream(tracks);

  if (typeof MediaRecorder === 'undefined') {
    combinedStream.getTracks().forEach((t) => t.stop());
    cleanupVideo();
    if (audioContext && audioContext.state !== 'closed') {
      audioContext.close().catch(() => {});
    }
    throw new Error('MediaRecorder is not supported in this browser');
  }

  const candidateMimeTypes = hasAudio
    ? [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/webm',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/mp4;codecs=avc1',
        'video/webm',
        'video/mp4',
      ];

  let recorder: MediaRecorder | null = null;
  let mimeType = 'video/webm';

  for (const candidate of candidateMimeTypes) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        recorder = new MediaRecorder(combinedStream, {
          mimeType: candidate,
          videoBitsPerSecond: 3500000,
        });
        mimeType = candidate;
        break;
      }
    } catch {
      recorder = null;
    }
  }

  if (!recorder) {
    try {
      recorder = new MediaRecorder(combinedStream);
      mimeType = recorder.mimeType || 'video/webm';
    } catch {
      combinedStream.getTracks().forEach((t) => t.stop());
      cleanupVideo();
      if (audioContext && audioContext.state !== 'closed') {
        audioContext.close().catch(() => {});
      }
      throw new Error('MediaRecorder initialization failed in this browser');
    }
  }

  const recordedChunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) {
      recordedChunks.push(event.data);
    }
  };

  const scale = Math.max(0.7, Math.min(width, height) / 600);

  // Drawing function
  const drawFrame = (currentTime: number) => {
    try {
      ctx.drawImage(video, 0, 0, width, height);
    } catch {
      throw new Error('CORS_RESTRICTION');
    }

    // Dynamic watermark badge (alternates between top-right and bottom-left every 3.5 seconds)
    const cycle = Math.floor(currentTime / 3.5) % 2;
    const badgeW = 230 * scale;
    const badgeH = 68 * scale;
    const padding = 28 * scale;

    let posX = width - badgeW - padding;
    let posY = padding + 20 * scale;

    if (cycle === 1) {
      posX = padding;
      posY = height - badgeH - padding - 60 * scale;
    }

    ctx.save();

    // Semi-transparent pill
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.6)';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(posX, posY, badgeW, badgeH, 16 * scale);
    } else {
      ctx.rect(posX, posY, badgeW, badgeH);
    }
    ctx.fill();
    ctx.stroke();

    // App Logo Square on right inside pill
    const logoSize = 42 * scale;
    const logoX = posX + badgeW - logoSize - 12 * scale;
    const logoY = posY + (badgeH - logoSize) / 2;

    const grad = ctx.createLinearGradient(logoX, logoY, logoX + logoSize, logoY + logoSize);
    grad.addColorStop(0, '#6366f1');
    grad.addColorStop(1, '#a855f7');
    ctx.fillStyle = grad;
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(logoX, logoY, logoSize, logoSize, 10 * scale);
    } else {
      ctx.rect(logoX, logoY, logoSize, logoSize);
    }
    ctx.fill();

    // Logo icon / text
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${20 * scale}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('وصول', logoX + logoSize / 2, logoY + logoSize / 2);

    // Text details (Title & Handle)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${14 * scale}px sans-serif`;
    ctx.fillText('منصة وصول', logoX - 10 * scale, posY + 26 * scale);

    ctx.fillStyle = '#38bdf8';
    ctx.font = `600 ${12 * scale}px sans-serif`;
    const displayHandle = cleanHandle.length > 16 ? cleanHandle.substring(0, 15) + '…' : cleanHandle;
    ctx.fillText(displayHandle, logoX - 10 * scale, posY + 46 * scale);

    ctx.restore();
  };

  // Recording loop
  return new Promise<WatermarkExportResult>((resolve, reject) => {
    let animId = 0;
    let settled = false;

    const teardown = () => {
      cancelAnimationFrame(animId);
      combinedStream.getTracks().forEach((t) => t.stop());
      cleanupVideo();
      if (audioContext && audioContext.state !== 'closed') {
        audioContext.close().catch(() => {});
      }
    };

    const onAbort = () => {
      if (settled) return;
      settled = true;
      try {
        if (recorder.state === 'recording') recorder.stop();
      } catch {
        // ignore
      }
      teardown();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });

    recorder.onstop = () => {
      signal?.removeEventListener('abort', onAbort);
      if (settled) return;
      settled = true;
      teardown();

      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const outputBlob = new Blob(recordedChunks, { type: mimeType });
      if (outputBlob.size === 0) {
        reject(new Error('Generated watermarked video was empty'));
        return;
      }
      const downloadUrl = URL.createObjectURL(outputBlob);
      const fileName = `wusool_reel_${Date.now()}_watermarked.${ext}`;

      onProgress?.(100, 'تمت إضافة العلامة المائية بنجاح!');
      resolve({
        blob: outputBlob,
        downloadUrl,
        fileName,
      });
    };

    recorder.onerror = (e) => {
      signal?.removeEventListener('abort', onAbort);
      if (settled) return;
      settled = true;
      teardown();
      reject(e);
    };

    // Draw initial frame immediately, start recording & playback
    video.currentTime = 0;
    try {
      drawFrame(0);
    } catch (err) {
      signal?.removeEventListener('abort', onAbort);
      settled = true;
      teardown();
      reject(err);
      return;
    }

    recorder.start(100);

    const onPlay = () => {
      const render = () => {
        if (settled || video.paused || video.ended) return;

        try {
          drawFrame(video.currentTime);
        } catch (err: any) {
          signal?.removeEventListener('abort', onAbort);
          settled = true;
          try {
            if (recorder.state === 'recording') recorder.stop();
          } catch {
            // ignore
          }
          teardown();
          reject(err);
          return;
        }

        const percent = Math.min(99, Math.round((video.currentTime / duration) * 100));
        onProgress?.(percent, `جاري معالجة ودمج العلامة المائية (${percent}%)...`);

        animId = requestAnimationFrame(render);
      };
      animId = requestAnimationFrame(render);
    };

    video.onplay = onPlay;

    video.onended = () => {
      onProgress?.(99, 'جاري إنهاء الملف وتجهيز الرابط...');
      setTimeout(() => {
        if (!settled && recorder.state === 'recording') {
          recorder.stop();
        }
      }, 250);
    };

    const failPlayback = (err: unknown) => {
      signal?.removeEventListener('abort', onAbort);
      if (settled) return;
      settled = true;
      try {
        if (recorder.state === 'recording') recorder.stop();
      } catch {
        // ignore
      }
      teardown();
      reject(err);
    };

    video.play().catch((err) => {
      if (settled) return;
      // Chrome blocks async unmuted play() if transient user gesture expired; retry muted
      if (!video.muted) {
        video.muted = true;
        video.play().catch(failPlayback);
        return;
      }
      failPlayback(err);
    });
  });
}
