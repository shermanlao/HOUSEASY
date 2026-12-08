'use client';

import { useState } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { withBasePath } from '@/lib/base-path';

type Tenant = {
  id: string;
  nameChinese: string;
  nameEnglish: string;
  room: { name: string; property: { name: string; addressChinese: string } } | null;
};

export function ReassignTenantForm({
  roomId,
  currentTenantId,
  availableTenants,
}: {
  roomId: string;
  currentTenantId: string | null;
  availableTenants: Tenant[];
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const form = e.currentTarget;
    const tenantId = (form.querySelector('[name="tenantId"]') as HTMLSelectElement)?.value;

    try {
      const res = await fetch(withBasePath(`/api/rooms/${roomId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: tenantId || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '指派失敗');
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} style={{ marginBottom: '1rem' }}>
{error && <ErrorMessage message={error} style={{ marginBottom: '0.5rem' }} />}
      <div className="form-row form-row-inline" style={{ gap: '1rem' }}>
        <div className="form-group" style={{ marginBottom: 0, minWidth: '220px' }}>
          <label>指派租客</label>
          <select name="tenantId" defaultValue={currentTenantId ?? ''}>
            <option value="">（無／移除租客）</option>
            {availableTenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nameChinese} {t.nameEnglish}
                {t.room
                  ? `（${t.room.property.name || t.room.property.addressChinese} / ${t.room.name}）`
                  : '（未指派）'}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? '處理中...' : '儲存'}
        </button>
        <Link href="/tenants" className="btn" style={{ fontSize: '0.875rem' }}>
          新增租客
        </Link>
      </div>
    </form>
  );
}
