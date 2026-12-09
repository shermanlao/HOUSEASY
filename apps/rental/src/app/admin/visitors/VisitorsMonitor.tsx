'use client';

import { useCallback, useEffect, useState } from 'react';
import { withBasePath } from '@/lib/base-path';

type VisitRow = {
  id: string;
  visitedAt: string;
  app: string;
  path: string;
  referrer: string | null;
  deviceHint: string | null;
  isBot: boolean;
};

type VisitorsResponse = {
  totals: {
    visitsToday: number;
    uniqueVisitorsToday: number;
    botsToday: number;
  };
  visits: VisitRow[];
};

function formatHkt(iso: string) {
  return new Date(iso).toLocaleString('zh-Hant', {
    timeZone: 'Asia/Hong_Kong',
    hour12: false,
  });
}

function appLabel(app: string) {
  return app === 'search' ? '搜尋' : app === 'rental' ? '租務' : app;
}

export function VisitorsMonitor() {
  const [data, setData] = useState<VisitorsResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const res = await fetch(withBasePath('/api/admin/visitors'));
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || '讀取失敗');
      setData(null);
      return;
    }
    setError('');
    setData(json);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await load();
      if (!cancelled) setLoading(false);
    })();
    const interval = window.setInterval(load, 30_000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [load]);

  const totals = data?.totals;

  return (
    <>
      {error ? (
        <p style={{ color: 'var(--error)', marginBottom: '1rem' }}>{error}</p>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>今日瀏覽（非機器人）</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {loading && !totals ? '…' : (totals?.visitsToday ?? 0)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>今日不重複訪客</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {loading && !totals ? '…' : (totals?.uniqueVisitorsToday ?? 0)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>今日機器人請求</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {loading && !totals ? '…' : (totals?.botsToday ?? 0)}
          </div>
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginBottom: '0.75rem' }}>最近訪問</h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '1rem' }}>
          時間為香港時區。不記錄 Cookie、表單內容或完整 IP（仅以雜湊識別不重複訪客）。
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>時間 (HKT)</th>
                <th>應用</th>
                <th>路徑</th>
                <th>來源</th>
                <th>裝置</th>
                <th>類型</th>
              </tr>
            </thead>
            <tbody>
              {!data?.visits?.length ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--muted)' }}>
                    {loading ? '載入中…' : '暫無記錄'}
                  </td>
                </tr>
              ) : (
                data.visits.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatHkt(row.visitedAt)}</td>
                    <td>{appLabel(row.app)}</td>
                    <td>
                      <code style={{ fontSize: '0.8125rem' }}>{row.path}</code>
                    </td>
                    <td style={{ maxWidth: '14rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {row.referrer ? (
                        <span title={row.referrer}>{row.referrer}</span>
                      ) : (
                        <span style={{ color: 'var(--muted)' }}>—</span>
                      )}
                    </td>
                    <td>{row.deviceHint ?? '—'}</td>
                    <td>{row.isBot ? '機器人' : '訪客'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}