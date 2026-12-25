import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import * as esbuild from 'esbuild';

const TMP_DIR = '/tmp';
const CACHE_HTML_PATH = path.join(TMP_DIR, 'wusool-app-v2.html');
const CACHE_ZIP_PATH = path.join(TMP_DIR, 'wusool-app-v2.zip');
const CACHE_TTL_MS = 60_000;

let pendingZipBuild: Promise<string> | null = null;
let pendingHtmlBuild: Promise<string> | null = null;

function isFreshCache(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    return stat.size > 0 && Date.now() - stat.mtimeMs < CACHE_TTL_MS;
  } catch {
    return false;
  }
}

// Precomputed CRC32 table for pure-Node ZIP creation
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function collectProjectFiles(rootDir: string): string[] {
  const excludeDirs = new Set(['node_modules', 'dist', 'dev-dist', '.git', '.aistudio', '__pycache__', 'tmp']);
  const results: string[] = [];

  function walk(currentDir: string) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        if (!excludeDirs.has(entry.name)) {
          walk(path.join(currentDir, entry.name));
        }
      } else if (entry.isFile()) {
        const fullPath = path.join(currentDir, entry.name);
        const rel = path.relative(rootDir, fullPath).replace(/\\/g, '/');
        if (rel === 'public/wusool-app.html' || rel === 'public/wusool-app.zip') continue;
        results.push(rel);
      }
    }
  }

  walk(rootDir);
  return results;
}

export async function getOrBuildProjectZip(rootDir: string): Promise<string> {
  if (isFreshCache(CACHE_ZIP_PATH)) {
    return CACHE_ZIP_PATH;
  }
  if (pendingZipBuild) {
    return pendingZipBuild;
  }
  pendingZipBuild = (async () => {
    try {
      const files = collectProjectFiles(rootDir);
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const relPath of files) {
    const absPath = path.join(rootDir, relPath);
    const rawData = fs.readFileSync(absPath);
    const compressed = zlib.deflateRawSync(rawData);
    const fileCrc = crc32(rawData);
    const nameBuf = Buffer.from(relPath, 'utf8');

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate compression
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(fileCrc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(fileCrc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

      const zipBuffer = Buffer.concat([...localParts, ...centralParts, eocd]);
      fs.writeFileSync(CACHE_ZIP_PATH, zipBuffer);
      return CACHE_ZIP_PATH;
    } finally {
      pendingZipBuild = null;
    }
  })();
  return pendingZipBuild;
}

function findBuiltCss(rootDir: string): string {
  const assetsDir = path.join(rootDir, 'dist', 'assets');
  if (!fs.existsSync(assetsDir)) return '';
  const cssFile = fs.readdirSync(assetsDir).find((f) => f.endsWith('.css'));
  return cssFile ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8') : '';
}

export async function getOrBuildStandaloneHtml(rootDir: string): Promise<string> {
  if (isFreshCache(CACHE_HTML_PATH)) {
    return CACHE_HTML_PATH;
  }
  if (pendingHtmlBuild) {
    return pendingHtmlBuild;
  }
  pendingHtmlBuild = (async () => {
    try {
      let cssContent = findBuiltCss(rootDir);
  if (!cssContent) {
    const { build } = await import('vite');
    await build({ root: rootDir, logLevel: 'silent' });
    cssContent = findBuiltCss(rootDir);
  }

  const result = await esbuild.build({
    entryPoints: [path.join(rootDir, 'src', 'main.tsx')],
    bundle: true,
    minify: true,
    write: false,
    format: 'iife',
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.PROD': 'true',
      'import.meta.env.DEV': 'false',
      'import.meta.env.MODE': '"production"',
    },
    plugins: [
      {
        name: 'stub-virtual-pwa-register',
        setup(build) {
          build.onResolve({ filter: /^virtual:pwa-register$/ }, () => ({
            path: 'virtual:pwa-register',
            namespace: 'wusool-virtual',
          }));
          build.onLoad({ filter: /.*/, namespace: 'wusool-virtual' }, () => ({
            contents: 'export function registerSW() { return () => {}; }',
            loader: 'js',
          }));
        },
      },
    ],
    loader: {
      '.css': 'empty',
      '.png': 'dataurl',
      '.jpg': 'dataurl',
      '.jpeg': 'dataurl',
      '.svg': 'dataurl',
      '.webp': 'dataurl',
    },
  });

  const rawJs = result.outputFiles?.[0]?.text || '';
  const safeJs = rawJs.replace(/<\/script>/gi, '<\\/script>');

  const html = `<!doctype html>
<html lang="ar" dir="rtl" class="dark">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
    <title>Wusool | وصول</title>
    <meta name="theme-color" content="#000000" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <style>
      html, body { background-color: #000000; color: #ffffff; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
      ${cssContent}
    </style>
    <script>
      (function () {
        try {
          var t = "__wusool_ls_test__";
          window.localStorage.setItem(t, "1");
          window.localStorage.removeItem(t);
        } catch (e) {
          var mem = {};
          try {
            Object.defineProperty(window, "localStorage", {
              value: {
                getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
                setItem: function (k, v) { mem[k] = String(v); },
                removeItem: function (k) { delete mem[k]; },
                clear: function () { mem = {}; }
              }
            });
          } catch (_) {}
        }
        window.addEventListener("error", function (ev) {
          var root = document.getElementById("root");
          if (root && !root.innerHTML.trim()) {
            root.innerHTML = "<div style=\\"padding:24px;text-align:center;color:#f87171;font-family:sans-serif\\">حدث خطأ أثناء تشغيل الملف: " + (ev.message || "خطأ غير معروف") + "</div>";
          }
        });
      })();
    </script>
  </head>
  <body class="bg-black text-white">
    <div id="root"><div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:#000;color:#fff;font-family:sans-serif;">جاري تحميل تطبيق وصول...</div></div>
    <script>${safeJs}</script>
  </body>
</html>`;

      fs.writeFileSync(CACHE_HTML_PATH, html, 'utf8');
      return CACHE_HTML_PATH;
    } finally {
      pendingHtmlBuild = null;
    }
  })();
  return pendingHtmlBuild;
}
