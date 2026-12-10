'use client';

import { LANDLORD_ID_NUMBER_LABEL, LANDLORD_ID_NUMBER_PLACEHOLDER } from '@/lib/identity-labels';
import { SignatureField, type SignatureChange } from './SignatureField';
import type { AdminUserRow } from './UsersList';

export function UserFormDialog({
  mode,
  user,
  saving,
  error,
  onSignatureChange,
  onClose,
  onSubmit,
}: {
  mode: 'create' | 'edit';
  user?: AdminUserRow;
  saving: boolean;
  error: string;
  onSignatureChange: (next: SignatureChange | null) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  const isCreate = mode === 'create';
  const titleId = isCreate ? 'create-user-title' : 'edit-user-title';
  const title = isCreate ? '新增用戶' : '編輯用戶';
  const formKey = isCreate ? 'create' : user?.id ?? 'edit';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={() => !saving && onClose()}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.4)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
    >
      <div
        className="card"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '560px',
          margin: 0,
          maxHeight: '90vh',
          overflowY: 'auto',
        }}
      >
        <h2 id={titleId} style={{ marginBottom: '1rem' }}>
          {title}
        </h2>
        <form key={formKey} onSubmit={onSubmit}>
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
            <label htmlFor="user-email">電郵</label>
            <input
              id="user-email"
              name="email"
              type="email"
              required
              defaultValue={user?.email ?? ''}
            />
          </div>
          <div className="form-group">
            <label htmlFor="user-name">姓名</label>
            <input
              id="user-name"
              name="name"
              type="text"
              required
              defaultValue={user?.name ?? ''}
            />
          </div>
          <div className="form-group">
            <label htmlFor="user-role">角色</label>
            <select
              id="user-role"
              name="role"
              defaultValue={user?.role ?? 'OWNER'}
              required
            >
              <option value="OWNER">業主</option>
              <option value="ADMIN">管理員</option>
            </select>
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '0.5rem' }}>
            租約文件用業主資料（儲存於用戶帳戶）
          </p>
          <div className="lease-landlord-grid" style={{ marginBottom: '1rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="user-nameChinese">中文姓名</label>
              <input
                id="user-nameChinese"
                name="nameChinese"
                type="text"
                defaultValue={user?.nameChinese ?? ''}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="user-nameEnglish">英文姓名</label>
              <input
                id="user-nameEnglish"
                name="nameEnglish"
                type="text"
                defaultValue={user?.nameEnglish ?? ''}
              />
            </div>
            <div className="form-group lease-landlord-full" style={{ marginBottom: 0 }}>
              <label htmlFor="user-landlordAddress">聯絡地址</label>
              <input
                id="user-landlordAddress"
                name="landlordAddress"
                type="text"
                defaultValue={user?.landlordAddress ?? ''}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="user-hkid">{LANDLORD_ID_NUMBER_LABEL}</label>
              <input
                id="user-hkid"
                name="hkid"
                type="text"
                placeholder={LANDLORD_ID_NUMBER_PLACEHOLDER}
                defaultValue={user?.hkid ?? ''}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label htmlFor="user-contact">電話</label>
              <input id="user-contact" name="contact" type="text" defaultValue={user?.contact ?? ''} />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="user-password">
              {isCreate ? '密碼' : '新密碼（留空則不更改）'}
            </label>
            <input
              id="user-password"
              name="password"
              type="password"
              minLength={6}
              required={isCreate}
              autoComplete="new-password"
            />
          </div>
          <SignatureField
            key={formKey}
            userId={user?.id}
            hasSignature={user?.hasSignature ?? false}
            disabled={saving}
            onChange={onSignatureChange}
          />
          <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary"
              disabled={saving}
              onClick={onClose}
            >
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (isCreate ? '建立中…' : '儲存中…') : isCreate ? '建立' : '儲存'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}