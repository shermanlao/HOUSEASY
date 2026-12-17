'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  CONTACT_HONEYPOT_FIELD,
  CONTACT_MESSAGE_MAX,
  CONTACT_MESSAGE_MIN,
  CONTACT_NAME_MAX,
  CONTACT_TOPIC_MAX,
  CONTACT_VISITOR_CONTACT_MAX,
} from '@/lib/contact-message-constants';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function ContactUsDialog({ open, onClose }: Props) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [visitorName, setVisitorName] = useState('');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [visitorContact, setVisitorContact] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setStatus('idle');
      setFeedback(null);
    }
  }, [open]);

  async function submit() {
    setStatus('sending');
    setFeedback(null);
    try {
      const res = await fetch('/api/contact-messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorName: visitorName.trim() || undefined,
          topic,
          message,
          visitorContact: visitorContact.trim() || undefined,
          [CONTACT_HONEYPOT_FIELD]: honeypot,
        }),
      });
      const json = (await res.json()) as { success?: boolean; error?: string; message?: string };
      if (!res.ok || !json.success) {
        setStatus('error');
        setFeedback(json.error ?? '提交失敗');
        return;
      }
      setStatus('done');
      setFeedback(json.message ?? '已收到您的留言');
      setVisitorName('');
      setTopic('');
      setMessage('');
      setVisitorContact('');
      setHoneypot('');
    } catch {
      setStatus('error');
      setFeedback('網絡錯誤，請稍後再試');
    }
  }

  if (!open) return null;

  const canSubmit =
    status !== 'sending' &&
    topic.trim().length >= 2 &&
    message.trim().length >= CONTACT_MESSAGE_MIN;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <h2 id={titleId} className="text-lg font-semibold text-slate-900">
          聯絡我們
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          如有平台使用、樓盤資料或刊登相關查詢，請留下訊息，Houseasy 會由內部跟進處理。
        </p>

        {status === 'done' ? (
          <p className="mt-4 text-sm text-green-700">{feedback}</p>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-sm text-slate-700">
              稱呼（選填）
              <input
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                maxLength={CONTACT_NAME_MAX}
                autoComplete="name"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm text-slate-700">
              主題 *
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={CONTACT_TOPIC_MAX}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="例如：樓盤資料疑問"
              />
            </label>
            <label className="block text-sm text-slate-700">
              訊息 *
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={5}
                maxLength={CONTACT_MESSAGE_MAX}
                minLength={CONTACT_MESSAGE_MIN}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder={`請描述您的查詢（至少 ${CONTACT_MESSAGE_MIN} 字）`}
              />
            </label>
            <label className="block text-sm text-slate-700">
              方便回覆的聯絡方式（選填）
              <input
                value={visitorContact}
                onChange={(e) => setVisitorContact(e.target.value)}
                maxLength={CONTACT_VISITOR_CONTACT_MAX}
                autoComplete="tel"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="電話、電郵或其他您方便接聽／回覆的方式"
              />
            </label>
            <input
              type="text"
              name={CONTACT_HONEYPOT_FIELD}
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
            />
            {feedback && status === 'error' && (
              <p className="text-sm text-red-600">{feedback}</p>
            )}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            關閉
          </button>
          {status !== 'done' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canSubmit}
              onClick={submit}
            >
              {status === 'sending' ? '提交中…' : '送出留言'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}