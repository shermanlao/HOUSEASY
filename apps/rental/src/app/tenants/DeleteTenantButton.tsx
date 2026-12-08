'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';

export function DeleteTenantButton({
  tenantId,
  tenantName,
}: {
  tenantId: string;
  tenantName: string;
}) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    if (!confirm(`確定要刪除租客「${tenantName}」嗎？`)) return;
    setDeleting(true);
    try {
      const res = await fetch(withBasePath(`/api/tenants/${tenantId}`), { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || '刪除失敗');
        return;
      }
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={deleting}
      className="btn"
      style={{
        padding: 0,
        background: 'none',
        border: 'none',
        color: 'var(--error)',
        cursor: deleting ? 'not-allowed' : 'pointer',
        textDecoration: 'underline',
        fontSize: 'inherit',
      }}
    >
      {deleting ? '刪除中...' : '刪除'}
    </button>
  );
}
