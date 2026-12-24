'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';
import { LANDLORD_ID_NUMBER_LABEL, LANDLORD_ID_NUMBER_PLACEHOLDER } from '@/lib/identity-labels';

export type AccountFormUser = {
  email: string;
  name: string;
  nameChinese?: string | null;
  nameEnglish?: string | null;
  contact?: string | null;
  landlordAddress?: string | null;
  hkid?: string | null;
  bank?: string | null;
  account?: string | null;
  beneficiaryNameChinese?: string | null;
  beneficiaryNameEnglish?: string | null;
};

export function AccountForm({ user }: { user: AccountFormUser }) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setSaving(true);
    const form = e.currentTarget;
    const formData = new FormData(form);
    const password = (formData.get('password') as string) || '';
    const res = await fetch(withBasePath('/api/account'), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: formData.get('email'),
        name: formData.get('name'),
        nameChinese: formData.get('nameChinese'),
        nameEnglish: formData.get('nameEnglish'),
        contact: formData.get('contact'),
        landlordAddress: formData.get('landlordAddress'),
        hkid: formData.get('hkid'),
        bank: formData.get('bank'),
        account: formData.get('account'),
        beneficiaryNameChinese: formData.get('beneficiaryNameChinese'),
        beneficiaryNameEnglish: formData.get('beneficiaryNameEnglish'),
        password: password || undefined,
      }),
    });
    const data = await res.json();
    setSaving(false);
    if (!res.ok) {
      setError(data.error || '更新失敗');
      return;
    }
    router.push('/account');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="lease-form" style={{ maxWidth: '36rem' }}>
      {error && (
        <div
          style={{
            padding: '0.5rem',
            marginBottom: '1rem',
            background: '#fef2f2',
            color: 'var(--error)',
            borderRadius: '6px',
          }}
        >
          {error}
        </div>
      )}
      <div className="form-group">
        <label htmlFor="email">電郵</label>
        <input id="email" name="email" type="email" required defaultValue={user.email} />
      </div>
      <div className="form-group">
        <label htmlFor="name">顯示姓名</label>
        <input id="name" name="name" type="text" required defaultValue={user.name} />
      </div>
      <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '0.75rem' }}>
        以下資料用於租約文件「業主」欄位自動帶入，儲存於業主帳戶。
      </p>
      <div className="lease-landlord-grid">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="nameChinese">中文姓名</label>
          <input id="nameChinese" name="nameChinese" type="text" defaultValue={user.nameChinese ?? ''} />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="nameEnglish">英文姓名</label>
          <input id="nameEnglish" name="nameEnglish" type="text" defaultValue={user.nameEnglish ?? ''} />
        </div>
        <div className="form-group lease-landlord-full" style={{ marginBottom: 0 }}>
          <label htmlFor="landlordAddress">聯絡地址</label>
          <input
            id="landlordAddress"
            name="landlordAddress"
            type="text"
            defaultValue={user.landlordAddress ?? ''}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="hkid">{LANDLORD_ID_NUMBER_LABEL}</label>
          <input
            id="hkid"
            name="hkid"
            type="text"
            placeholder={LANDLORD_ID_NUMBER_PLACEHOLDER}
            defaultValue={user.hkid ?? ''}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="contact">電話</label>
          <input id="contact" name="contact" type="text" defaultValue={user.contact ?? ''} />
        </div>
      </div>
      <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginTop: '1.25rem', marginBottom: '0.75rem' }}>
        以下銀行戶口資料用於租約文件「業主收租之銀行戶口」自動帶入，可預先填寫或留空。
      </p>
      <div className="lease-landlord-grid">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="bank">銀行</label>
          <input id="bank" name="bank" type="text" defaultValue={user.bank ?? ''} />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="account">戶口號碼</label>
          <input id="account" name="account" type="text" defaultValue={user.account ?? ''} />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="beneficiaryNameChinese">收款人中文姓名</label>
          <input
            id="beneficiaryNameChinese"
            name="beneficiaryNameChinese"
            type="text"
            defaultValue={user.beneficiaryNameChinese ?? ''}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label htmlFor="beneficiaryNameEnglish">收款人英文姓名</label>
          <input
            id="beneficiaryNameEnglish"
            name="beneficiaryNameEnglish"
            type="text"
            defaultValue={user.beneficiaryNameEnglish ?? ''}
          />
        </div>
      </div>
      <div className="form-group" style={{ marginTop: '1rem' }}>
        <label htmlFor="role">角色</label>
        <input id="role" value="業主" readOnly />
      </div>
      <div className="form-group">
        <label htmlFor="password">新密碼（留空則不更改）</label>
        <input id="password" name="password" type="password" minLength={6} autoComplete="new-password" />
      </div>
      <button type="submit" className="btn btn-primary" disabled={saving}>
        {saving ? '儲存中…' : '儲存'}
      </button>
    </form>
  );
}