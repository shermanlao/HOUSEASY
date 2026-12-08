'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { withBasePath } from '@/lib/base-path';
import { type SignatureChange } from './SignatureField';
import { UserFormDialog } from './UserFormDialog';

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  nameChinese?: string | null;
  nameEnglish?: string | null;
  contact?: string | null;
  landlordAddress?: string | null;
  hkid?: string | null;
  role: string;
  createdAt: string | Date;
  hasSignature: boolean;
};

type DialogState = null | { mode: 'create' } | { mode: 'edit'; user: AdminUserRow };

function formPayload(formData: FormData) {
  const password = (formData.get('password') as string) || '';
  return {
    email: formData.get('email'),
    name: formData.get('name'),
    role: formData.get('role'),
    password: password || undefined,
    nameChinese: formData.get('nameChinese'),
    nameEnglish: formData.get('nameEnglish'),
    contact: formData.get('contact'),
    landlordAddress: formData.get('landlordAddress'),
    hkid: formData.get('hkid'),
  };
}

export function UsersList({
  users,
  currentUserId,
}: {
  users: AdminUserRow[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [signatureChange, setSignatureChange] = useState<SignatureChange | null>(null);

  function openCreate() {
    setError('');
    setSignatureChange(null);
    setDialog({ mode: 'create' });
  }

  function openEdit(user: AdminUserRow) {
    setError('');
    setSignatureChange(null);
    setDialog({ mode: 'edit', user });
  }

  function closeDialog() {
    setDialog(null);
    setError('');
    setSignatureChange(null);
  }

  async function handleDelete(user: AdminUserRow) {
    setListError('');
    const ok = window.confirm(`確定刪除用戶 ${user.name}（${user.email}）？此操作無法復原。`);
    if (!ok) return;
    setDeletingId(user.id);
    const res = await fetch(withBasePath('/api/admin/users'), {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: user.id }),
    });
    const data = await res.json();
    setDeletingId(null);
    if (!res.ok) {
      setListError(data.error || '刪除失敗');
      return;
    }
    if (dialog?.mode === 'edit' && dialog.user.id === user.id) closeDialog();
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!dialog) return;
    setError('');
    setSaving(true);
    const formData = new FormData(e.currentTarget);

    if (dialog.mode === 'create') {
      const password = (formData.get('password') as string) || '';
      if (!password) {
        setSaving(false);
        setError('請填寫密碼');
        return;
      }
      const res = await fetch(withBasePath('/api/admin/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formPayload(formData),
          password,
          ...(signatureChange ?? {}),
        }),
      });
      const data = await res.json();
      setSaving(false);
      if (!res.ok) {
        setError(data.error || '新增失敗');
        return;
      }
    } else {
      const res = await fetch(withBasePath('/api/admin/users'), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: dialog.user.id,
          ...formPayload(formData),
          ...(signatureChange ?? {}),
        }),
      });
      const data = await res.json();
      setSaving(false);
      if (!res.ok) {
        setError(data.error || '更新失敗');
        return;
      }
    }

    closeDialog();
    router.refresh();
  }

  return (
    <>
      <div style={{ marginBottom: '1rem' }}>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          新增用戶
        </button>
      </div>

      {listError && (
        <div
          style={{
            padding: '0.5rem',
            marginBottom: '0.75rem',
            background: '#fef2f2',
            color: 'var(--error)',
            borderRadius: '6px',
          }}
        >
          {listError}
        </div>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>電郵</th>
            <th>姓名</th>
            <th>角色</th>
            <th>簽署</th>
            <th>建立時間</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const isSelf = u.id === currentUserId;
            return (
              <tr
                key={u.id}
                onClick={() => openEdit(u)}
                style={{ cursor: 'pointer' }}
                title="點擊編輯"
              >
                <td style={{ color: 'var(--primary)' }}>{u.email}</td>
                <td>{u.name}</td>
                <td>{u.role === 'ADMIN' ? '管理員' : '業主'}</td>
                <td>{u.hasSignature ? '已設定' : '—'}</td>
                <td>{new Date(u.createdAt).toLocaleDateString('zh-Hant')}</td>
                <td>
                  <button
                    type="button"
                    className="btn btn-danger"
                    style={{ padding: '0.25rem 0.65rem' }}
                    disabled={isSelf || deletingId === u.id}
                    title={isSelf ? '不能刪除目前登入的帳號' : '刪除此用戶'}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleDelete(u);
                    }}
                  >
                    {deletingId === u.id ? '刪除中…' : '刪除'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {dialog && (
        <UserFormDialog
          mode={dialog.mode}
          user={dialog.mode === 'edit' ? dialog.user : undefined}
          saving={saving}
          error={error}
          onSignatureChange={setSignatureChange}
          onClose={closeDialog}
          onSubmit={handleSubmit}
        />
      )}
    </>
  );
}