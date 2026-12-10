'use client';

import { useState, useEffect } from 'react';
import { ErrorMessage } from '@/components/ErrorMessage';
import { useRouter } from 'next/navigation';
import { Link } from '@/components/NavLink';
import { withBasePath } from '@/lib/base-path';
import { TENANT_ID_NUMBER_LABEL } from '@/lib/identity-labels';

type Property = {
  id: string;
  name: string;
  rooms: { id: string; name: string; monthlyRent: number }[];
};

export function AddTenantFormForTenantsPage({
  properties,
  defaultPropertyId,
}: {
  properties: Property[];
  defaultPropertyId?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [selectedPropertyId, setSelectedPropertyId] = useState(defaultPropertyId ?? '');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [monthlyRent, setMonthlyRent] = useState<string>('');

  const selectedProperty = properties.find((p) => p.id === selectedPropertyId);
  const roomsToShow = selectedProperty?.rooms ?? [];

  useEffect(() => {
    if (defaultPropertyId && properties.some((p) => p.id === defaultPropertyId)) {
      setSelectedPropertyId(defaultPropertyId);
    }
  }, [defaultPropertyId, properties]);

  const handlePropertyChange = (value: string) => {
    setSelectedPropertyId(value);
    setSelectedRoomId('');
    setMonthlyRent('');
  };

  const handleRoomChange = (value: string) => {
    setSelectedRoomId(value);
    const room = roomsToShow.find((r) => r.id === value);
    setMonthlyRent(room && room.monthlyRent > 0 ? String(room.monthlyRent) : '');
  };

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = e.currentTarget;
    const nameChinese = (form.querySelector('[name="nameChinese"]') as HTMLInputElement)?.value?.trim() ?? '';
    const nameEnglish = (form.querySelector('[name="nameEnglish"]') as HTMLInputElement)?.value?.trim() ?? '';
    if (!nameChinese && !nameEnglish) {
      setError('請填寫中文或英文姓名其中一項');
      return;
    }
    const formData = new FormData(form);
    formData.set('isWholeUnit', (form.querySelector('[name="isWholeUnit"]') as HTMLInputElement)?.checked ? '1' : '0');
    const res = await fetch(withBasePath('/api/tenants'), {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || '新增失敗');
      return;
    }
    router.push('/tenants');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit}>
{error && <ErrorMessage message={error} />}
      <div className="form-group">
        <label>物業 *</label>
        <select
          name="propertyId"
          required
          value={selectedPropertyId}
          onChange={(e) => handlePropertyChange(e.target.value)}
        >
          <option value="">請選擇物業</option>
          {properties.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label>房間 *</label>
        <select
          name="roomId"
          required
          value={selectedRoomId}
          onChange={(e) => handleRoomChange(e.target.value)}
        >
          <option value="">
            {!selectedPropertyId
              ? '請先選擇物業'
              : roomsToShow.length === 0
                ? '此物業尚無房間'
                : '請選擇房間'}
          </option>
          {roomsToShow.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
      </div>
      <div className="form-group">
        <label>姓名（中文）</label>
        <input name="nameChinese" type="text" placeholder="中文或英文至少填一項" />
      </div>
      <div className="form-group">
        <label>姓名（英文）</label>
        <input name="nameEnglish" type="text" placeholder="中文或英文至少填一項" />
      </div>
      <div className="form-group">
        <label>電話 *</label>
        <input name="phone" type="text" required />
      </div>
      <div className="form-group">
        <label>{TENANT_ID_NUMBER_LABEL}</label>
        <input name="passportOrHkid" type="text" />
      </div>
      <div className="form-group">
        <label>入住日期</label>
        <input name="startDate" type="date" />
      </div>
      <div className="form-group">
        <label>月租 (HK$)</label>
        <input
          name="monthlyRent"
          type="number"
          step="0.01"
          min="0"
          placeholder="選填（選擇房間後自動帶入）"
          value={monthlyRent}
          onChange={(e) => setMonthlyRent(e.target.value)}
        />
      </div>
      <div className="form-group">
        <label style={{ display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
          <input name="isWholeUnit" type="checkbox" style={{ marginRight: '0.5rem' }} />
          全單位
        </label>
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
          表示此租客租住整個單位（只有 1 位租客）
        </p>
      </div>
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
        <button type="submit" className="btn btn-primary">新增租客</button>
        <Link href="/tenants" className="btn">取消</Link>
      </div>
    </form>
  );
}
