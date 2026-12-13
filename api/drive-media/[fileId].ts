import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeWebReadableStream } from 'node:stream/web';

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

type VercelLikeRequest = IncomingMessage & {
  query?: Record<string, string | string[] | undefined>;
};

export default async function handler(
  req: VercelLikeRequest,
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('Allow', 'GET, HEAD');
    res.end('Method Not Allowed');
    return;
  }

  const parsedUrl = new URL(req.url || '/', 'https://localhost');
  const queryFileId = Array.isArray(req.query?.fileId)
    ? req.query?.fileId[0]
    : req.query?.fileId;
  const pathFileId = parsedUrl.pathname.split('/').filter(Boolean).pop() || '';
  const rawFileId = (queryFileId || pathFileId).trim();

  if (!DRIVE_FILE_ID_PATTERN.test(rawFileId)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'Invalid Google Drive file ID.' }));
    return;
  }

  const rawRange = typeof req.headers.range === 'string' ? req.headers.range.trim() : '';
  const safeRange = rawRange && RANGE_HEADER_PATTERN.test(rawRange) ? rawRange : undefined;
  const extHint = parsedUrl.searchParams.get('ext') || '';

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
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json');
        res.end(
          JSON.stringify({
            error:
              'Drive media stream unavailable. Confirm the file is shared as Anyone with the link.',
          })
        );
      }
      return;
    }

    const contentType = resolveResponseContentType(
      upstream.headers.get('content-type') || '',
      extHint
    );
    const contentLength = upstream.headers.get('content-length');
    const contentRange = upstream.headers.get('content-range');

    res.statusCode = upstream.status;
    res.setHeader('Content-Type', contentType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.method === 'HEAD') {
      await upstream.body.cancel().catch(() => undefined);
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(
      upstream.body as unknown as NodeWebReadableStream<Uint8Array>
    );
    await new Promise<void>((resolve) => {
      nodeStream.on('end', resolve);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
        resolve();
      });
      res.on('close', () => {
        nodeStream.destroy();
        resolve();
      });
      nodeStream.pipe(res);
    });
  } catch {
    clearTimeout(timeoutId);
    if (!res.headersSent) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Unable to stream media from Google Drive.' }));
    }
  }
}
