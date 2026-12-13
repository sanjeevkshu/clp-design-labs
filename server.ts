import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const DRIVE_FILE_ID_PATTERN = /^[a-zA-Z0-9_-]{10,128}$/;
const RANGE_HEADER_PATTERN = /^bytes=\d*-\d*$/;

const EXT_MIME_MAP: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  opus: 'audio/ogg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  wav: 'audio/wav',
  flac: 'audio/flac',
};

function isAllowedGoogleMediaHost(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'drive.google.com' ||
      host === 'drive.usercontent.google.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch {
    return false;
  }
}

function isStreamableContentType(contentType: string): boolean {
  const lower = contentType.toLowerCase();
  if (lower.includes('text/html') || lower.includes('application/xhtml')) return false;
  return (
    lower.startsWith('video/') ||
    lower.startsWith('audio/') ||
    lower.startsWith('application/ogg') ||
    lower.startsWith('application/octet-stream') ||
    lower.startsWith('binary/octet-stream')
  );
}

function resolveResponseContentType(upstreamType: string, extHint: string): string {
  const cleanUpstream = upstreamType.split(';')[0].trim().toLowerCase();
  if (
    cleanUpstream &&
    !cleanUpstream.startsWith('application/octet-stream') &&
    !cleanUpstream.startsWith('binary/octet-stream')
  ) {
    return upstreamType;
  }
  const safeExt = extHint.toLowerCase().replace(/[^a-z0-9]/g, '');
  return EXT_MIME_MAP[safeExt] || upstreamType || 'application/octet-stream';
}

async function fetchDriveStream(
  fileId: string,
  rangeHeader: string | undefined,
  signal: AbortSignal
): Promise<globalThis.Response | null> {
  const encodedId = encodeURIComponent(fileId);
  const candidates = [
    `https://drive.usercontent.google.com/download?id=${encodedId}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${encodedId}`,
  ];

  for (const candidateUrl of candidates) {
    const headers: Record<string, string> = {
      'User-Agent': 'CLP-Design-Labs-Media-Stream/1.0',
    };
    if (rangeHeader) {
      headers.Range = rangeHeader;
    }

    let upstream: globalThis.Response;
    try {
      upstream = await fetch(candidateUrl, {
        method: 'GET',
        headers,
        redirect: 'follow',
        signal,
      });
    } catch {
      continue;
    }

    if (!isAllowedGoogleMediaHost(upstream.url || candidateUrl)) {
      await upstream.body?.cancel().catch(() => undefined);
      continue;
    }

    const contentType = upstream.headers.get('content-type') || '';
    if ((upstream.status === 200 || upstream.status === 206) && isStreamableContentType(contentType)) {
      return upstream;
    }

    await upstream.body?.cancel().catch(() => undefined);
  }

  return null;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');

  // Same-origin range-capable proxy for publicly shared Google Drive video & audio files
  // so HTML5 <video> and <audio> play seamlessly in-place with zero cross-origin blocks or modals.
  app.get('/api/drive-media/:fileId', async (req: Request, res: Response) => {
    const rawFileId = String(req.params.fileId || '').trim();
    if (!DRIVE_FILE_ID_PATTERN.test(rawFileId)) {
      res.status(400).json({ error: 'Invalid Google Drive file ID.' });
      return;
    }

    const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
    const safeRange = rawRange && RANGE_HEADER_PATTERN.test(rawRange) ? rawRange : undefined;
    const extHint = typeof req.query.ext === 'string' ? req.query.ext.trim() : '';

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000);
    req.on('close', () => {
      clearTimeout(timeoutId);
      controller.abort();
    });

    try {
      const upstream = await fetchDriveStream(rawFileId, safeRange, controller.signal);
      clearTimeout(timeoutId);

      if (!upstream || !upstream.body) {
        if (!res.headersSent) {
          res.status(404).json({
            error:
              'Drive media stream unavailable. Confirm the file is shared as Anyone with the link.',
          });
        }
        return;
      }

      const contentType = resolveResponseContentType(
        upstream.headers.get('content-type') || '',
        extHint
      );
      const contentLength = upstream.headers.get('content-length');
      const contentRange = upstream.headers.get('content-range');

      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (contentLength) res.setHeader('Content-Length', contentLength);
      if (contentRange) res.setHeader('Content-Range', contentRange);

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as NodeWebReadableStream<Uint8Array>
      );
      nodeStream.on('error', () => {
        if (!res.writableEnded) {
          res.end();
        }
      });
      res.on('close', () => {
        nodeStream.destroy();
      });
      nodeStream.pipe(res);
    } catch {
      clearTimeout(timeoutId);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Unable to stream media from Google Drive.' });
      }
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
    }
    app.get(/^(?!\/api\/).*/, (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[CLP Design Labs] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[CLP Design Labs] Fatal server startup error:', err);
  process.exit(1);
});
