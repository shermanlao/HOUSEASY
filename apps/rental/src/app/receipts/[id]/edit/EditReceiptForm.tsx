'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';

export function EditReceiptForm({
  receiptId,
  paymentDate,
  amountReceived,
}: {
  receiptId: string;
  paymentDate: string;
  amountReceived: number;
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setLoading(true);
  const form = e.currentTarget;
    const fd = new FormData(form);
    try {
      const res = await fetch(withBasePath('/api/receipts'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: receiptId,
          paymentDate: fd.get('paymentDate'),
          amountReceived: parseFloat(String(fd.get('amountReceived') ?? '')),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || '更新失敗');
        return;
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      {error && <p style={{ color: 'var(--error)' }}>{error}</p>}
      <div className="form-group">
        <label>繳款日期</label>
        <input name="paymentDate" type="date" defaultValue={paymentDate} required />
      </div>
      <div className="form-group">
        <label>實收金額</label>
        <input name="amountReceived" type="number" step="0.01" defaultValue={amountReceived} required />
      </div>
      <button type="submit" className="btn btn-primary" disabled={loading}>
        {loading ? '儲存中...' : '儲存'}
      </button>
    </form>
  );
}