'use client';

import { useState } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { roundCurrency } from '@/lib/format';
import { withBasePath } from '@/lib/base-path';

export function AddReceiptForm({ statementId, defaultAmountReceived = 0 }: { statementId: string; defaultAmountReceived?: number }) {
  const router = useRouter();
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const formData = new FormData(form);
    formData.set('statementId', statementId);
    const res = await fetch(withBasePath('/api/receipts'), {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '新增失敗');
      return;
    }
    form.reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} style={{ maxWidth: '400px', width: '100%' }}>
      {error && <ErrorMessage message={error} />}
      <div className="form-group">
        <label>繳款日期 *</label>
        <input name="paymentDate" type="date" required defaultValue={new Date().toISOString().split('T')[0]} />
      </div>
      <div className="form-group">
        <label>收款金額 *</label>
        <input name="amountReceived" type="number" step="0.01" min="0" required defaultValue={roundCurrency(defaultAmountReceived)} />
      </div>
      <button type="submit" className="btn btn-primary">新增收據</button>
    </form>
  );
}
