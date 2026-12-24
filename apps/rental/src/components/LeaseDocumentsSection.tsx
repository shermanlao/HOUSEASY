'use client';

import { useCallback, useEffect, useState } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { withBasePath } from '@/lib/base-path';

type LeaseDocumentRow = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  storageKey: string;
};

function attachmentUrl(storageKey: string, download?: boolean): string {
  const encoded = storageKey.split('/').map(encodeURIComponent).join('/');
  const base = withBasePath(`/api/leases/attachments/${encoded}`);
  return download ? `${base}?download=1` : base;
}

function kindLabel(mimeType: string): string {
  return mimeType === 'application/pdf' ? 'PDF' : '圖片';
}

export function LeaseDocumentsSection({ leaseId }: { leaseId: string }) {
  const [documents, setDocuments] = useState<LeaseDocumentRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(withBasePath(`/api/leases/${leaseId}/documents`));
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '載入文件失敗');
      setDocuments([]);
    } else {
      setError('');
      setDocuments(data.documents ?? []);
    }
    setLoading(false);
  }, [leaseId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    const formData = new FormData();
    formData.set('file', file);
    const res = await fetch(withBasePath(`/api/leases/${leaseId}/documents`), {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    setUploading(false);
    if (!res.ok) {
      setError(data.error || '上傳失敗');
      return;
    }
    await load();
  }

  async function onDelete(id: string) {
    if (!confirm('確定刪除此文件？')) return;
    setError('');
    const res = await fetch(withBasePath(`/api/leases/${leaseId}/documents/${id}`), {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '刪除失敗');
      return;
    }
    await load();
  }

  return (
    <div id="lease-documents" className="form-group" style={{ marginTop: '1.5rem' }}>
      <label>租約文件</label>
      <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginBottom: '0.5rem' }}>
        支援圖片（JPEG、PNG、WebP）或 PDF。文件僅供查閱及下載，不會列印於租約上。
      </p>
      {error && <ErrorMessage message={error} />}
      {loading ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>載入中…</p>
      ) : documents.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>尚未上載文件</p>
      ) : (
        <table className="table" style={{ marginTop: '0.5rem', fontSize: '0.875rem' }}>
          <thead>
            <tr>
              <th>檔名</th>
              <th>類型</th>
              <th>上載日期</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {documents.map((doc) => (
              <tr key={doc.id}>
                <td>{doc.originalName}</td>
                <td>{kindLabel(doc.mimeType)}</td>
                <td>{new Date(doc.createdAt).toLocaleString('zh-Hant')}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <a
                    href={attachmentUrl(doc.storageKey)}
                    className="btn"
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem' }}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    查看
                  </a>
                  <a
                    href={attachmentUrl(doc.storageKey, true)}
                    className="btn"
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', marginLeft: '0.25rem' }}
                  >
                    下載
                  </a>
                  <button
                    type="button"
                    className="btn"
                    style={{ padding: '0.2rem 0.5rem', fontSize: '0.8125rem', marginLeft: '0.25rem' }}
                    onClick={() => void onDelete(doc.id)}
                  >
                    刪除
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div style={{ marginTop: '0.75rem' }}>
        <label className="btn btn-secondary" style={{ cursor: uploading ? 'wait' : 'pointer' }}>
          {uploading ? '上載中…' : '上載文件'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            style={{ display: 'none' }}
            disabled={uploading}
            onChange={onUpload}
          />
        </label>
      </div>
    </div>
  );
}