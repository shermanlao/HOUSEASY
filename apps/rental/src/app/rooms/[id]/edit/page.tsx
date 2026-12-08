'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { ClientPageLayout } from '@/components/ClientPageLayout';
import { LoadingUI } from '@/components/LoadingUI';
import { ErrorMessage } from '@/components/ErrorMessage';
import { roundCurrency } from '@/lib/format';
import { withBasePath } from '@/lib/base-path';

type Room = {
  id: string;
  name: string;
  monthlyRent: number;
  property: { id: string; name: string; addressChinese: string };
};

export default function EditRoomPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [room, setRoom] = useState<Room | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const res = await fetch(withBasePath(`/api/rooms/${id}`));
      if (!res.ok) {
        setError('無法載入房間資料');
        setLoading(false);
        return;
      }
      const data = await res.json();
      setRoom(data);
      setLoading(false);
    }
    if (id) load();
  }, [id]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const name = (form.querySelector('[name="name"]') as HTMLInputElement)?.value?.trim();
    const monthlyRent = parseFloat((form.querySelector('[name="monthlyRent"]') as HTMLInputElement)?.value || '0') || 0;
    if (!name) {
      setError('請填寫房間名稱');
      return;
    }
    const res = await fetch(withBasePath(`/api/rooms/${id}`), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, monthlyRent }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '更新失敗');
      return;
    }
    router.push(`/rooms/${id}`);
    router.refresh();
  }

  if (loading) return <ClientPageLayout><LoadingUI variant="inline" /></ClientPageLayout>;
  if (!room) return <ClientPageLayout><ErrorMessage message={error || '房間不存在'} style={{ marginBottom: 0 }} /></ClientPageLayout>;

  return (
    <ClientPageLayout
      breadcrumb={
        <>
          <Link href={`/rooms/${id}`}>← 返回房間詳情</Link>
          {' | '}
          <Link href={`/properties/${room.property.id}/rooms`}>此物業的房間</Link>
        </>
      }
    >
      <div className="card" style={{ marginTop: '1rem', maxWidth: '500px' }}>
        <h1>編輯房間</h1>
        <form onSubmit={handleSubmit}>
          {error && <ErrorMessage message={error} style={{ marginBottom: '0.5rem' }} />}
          <div className="form-group">
            <label>物業</label>
            <p style={{ margin: 0, color: 'var(--muted)' }}>
              {room.property.name || room.property.addressChinese}
            </p>
          </div>
          <div className="form-group">
            <label>房間名稱 *</label>
            <input
              name="name"
              type="text"
              required
              defaultValue={room.name}
              placeholder="例如：A、B、C、全單位"
            />
          </div>
          <div className="form-group">
            <label>月租（港元）</label>
            <input
              name="monthlyRent"
              type="number"
              step="0.01"
              min="0"
              defaultValue={roundCurrency(room.monthlyRent)}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
            <button type="submit" className="btn btn-primary">
              儲存
            </button>
            <Link href={`/rooms/${id}`} className="btn">
              取消
            </Link>
          </div>
        </form>
      </div>
    </ClientPageLayout>
  );
}
