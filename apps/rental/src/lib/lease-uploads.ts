import fs from 'fs';
import path from 'path';

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function leaseUploadRoot(): string {
  return process.env.LEASE_UPLOAD_DIR ?? path.join(process.cwd(), 'data', 'lease-uploads');
}

function safeSegment(seg: string): string {
  return seg.replace(/[^a-zA-Z0-9._-]/g, '_');
}

/** Relative storage key (no leading slash), e.g. `pending/userId/abc.jpg` */
export function buildPendingStorageKey(userId: string, fileName: string): string {
  return `pending/${safeSegment(userId)}/${safeSegment(fileName)}`;
}

export function resolveStoragePath(storageKey: string): string | null {
  const normalized = storageKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!normalized || normalized.includes('..')) return null;
  const root = path.resolve(leaseUploadRoot());
  const full = path.resolve(root, normalized);
  if (!full.startsWith(root + path.sep) && full !== root) return null;
  return full;
}

export function saveLeaseUpload(params: {
  userId: string;
  leaseId?: string | null;
  buffer: Buffer;
  mimeType: string;
}): { storageKey: string } | { error: string } {
  if (!ALLOWED_MIME.has(params.mimeType)) {
    return { error: '只接受 JPEG、PNG 或 WebP 圖片' };
  }
  if (params.buffer.length > MAX_BYTES) {
    return { error: '圖片不得超過 2MB' };
  }
  const ext =
    params.mimeType === 'image/png'
      ? 'png'
      : params.mimeType === 'image/webp'
        ? 'webp'
        : 'jpg';
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const fileName = `${id}.${ext}`;
  const storageKey = params.leaseId
    ? `leases/${safeSegment(params.leaseId)}/${fileName}`
    : buildPendingStorageKey(params.userId, fileName);
  const fullPath = resolveStoragePath(storageKey);
  if (!fullPath) return { error: '儲存路徑無效' };
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, params.buffer);
  return { storageKey };
}

export function readLeaseUpload(storageKey: string): Buffer | null {
  const fullPath = resolveStoragePath(storageKey);
  if (!fullPath || !fs.existsSync(fullPath)) return null;
  return fs.readFileSync(fullPath);
}

export function mimeFromStorageKey(storageKey: string): string {
  const lower = storageKey.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}