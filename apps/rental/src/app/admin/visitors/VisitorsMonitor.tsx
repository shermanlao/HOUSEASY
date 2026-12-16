'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { withBasePath } from '@/lib/base-path';

type VisitRow = {
  id: string;
  visitedAt: string;
  app: string;
  path: string;
  deviceHint: string | null;
  typeLabel: string;
  channelLabel: string;
  sourceLabel: string;
  sourceTitle: string;
};

type VisitorsResponse = {
  filters: { rangeDays: number; app: string; device: string };
  totals: {
    views: number;
    uniqueVisitors: number;
    aiCrawlerRequests: number;
    scraperRequests: number;
    newVisitors: number;
    returningVisitors: number;
  };
  dailyTrend: { date: string; views: number; uniqueVisitors: number }[];
  topPages: { label: string; count: number }[];
  landingPages: { label: string; count: number }[];
  topReferrers: { label: string; count: number }[];
  channels: { channel: string; label: string; count: number }[];
  visits: VisitRow[];
};

type RangeDays = '1' | '7' | '30';
type AppFilter = 'all' | 'search' | 'rental';
type DeviceFilter = 'all' | 'mobile' | 'desktop';

function formatHkt(iso: string) {
  return new Date(iso).toLocaleString('zh-Hant', {
    timeZone: 'Asia/Hong_Kong',
    hour12: false,
  });
}

function appLabel(app: string) {
  return app === 'search' ? '搜尋' : app === 'rental' ? '租務' : app;
}

function formatHktDay(dateKey: string) {
  const [y, m, d] = dateKey.split('-');
  return `${y}/${m}/${d}`;
}

function TrendChart({
  trend,
  totalViews,
  totalUniqueVisitors,
}: {
  trend: VisitorsResponse['dailyTrend'];
  totalViews?: number;
  totalUniqueVisitors?: number;
}) {
  const maxViews = Math.max(1, ...trend.map((t) => t.views));
  const maxUnique = Math.max(1, ...trend.map((t) => t.uniqueVisitors));
  const chartH = 120;

  if (trend.length <= 1) {
    const sumViews = trend.reduce((sum, t) => sum + t.views, 0);
    const sumUnique = trend.reduce((sum, t) => sum + t.uniqueVisitors, 0);
    const views = totalViews ?? sumViews;
    const unique = totalUniqueVisitors ?? sumUnique;
    return (
      <p style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>
        瀏覽 {views} · 不重複訪客 {unique}
      </p>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', gap: '1rem', fontSize: '0.8125rem', marginBottom: '0.5rem' }}>
        <span>
          <span
            style={{
              display: 'inline-block',
              width: '0.75rem',
              height: '0.75rem',
              background: 'var(--primary, #2563eb)',
              marginRight: '0.35rem',
              verticalAlign: 'middle',
            }}
          />
          瀏覽
        </span>
        <span>
          <span
            style={{
              display: 'inline-block',
              width: '0.75rem',
              height: '0.75rem',
              background: '#16a34a',
              marginRight: '0.35rem',
              verticalAlign: 'middle',
            }}
          />
          不重複訪客
        </span>
      </div>
      <svg width="100%" height={chartH + 28} viewBox={`0 0 ${trend.length * 48} ${chartH + 28}`} role="img">
        {trend.map((point, i) => {
          const barW = 14;
          const gap = 34;
          const x = i * 48 + 8;
          const viewH = (point.views / maxViews) * (chartH - 8);
          const uniqH = (point.uniqueVisitors / maxUnique) * (chartH - 8);
          return (
            <g key={point.date}>
              <rect
                x={x}
                y={chartH - viewH}
                width={barW}
                height={viewH}
                fill="var(--primary, #2563eb)"
                rx={2}
              />
              <rect
                x={x + barW + 4}
                y={chartH - uniqH}
                width={barW}
                height={uniqH}
                fill="#16a34a"
                rx={2}
              />
              <text x={x} y={chartH + 18} fontSize={9} fill="var(--muted)">
                {formatHktDay(point.date).slice(5)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function RankingList({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: { label: string; count: number }[];
  emptyLabel: string;
}) {
  return (
    <div className="card" style={{ minHeight: '12rem' }}>
      <h3 style={{ marginBottom: '0.75rem', fontSize: '1rem' }}>{title}</h3>
      {!items.length ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.875rem' }}>{emptyLabel}</p>
      ) : (
        <ol style={{ margin: 0, paddingLeft: '1.25rem', fontSize: '0.875rem' }}>
          {items.map((item) => (
            <li key={item.label} style={{ marginBottom: '0.35rem' }}>
              <code style={{ fontSize: '0.8125rem' }}>{item.label}</code>
              <span style={{ color: 'var(--muted)', marginLeft: '0.5rem' }}>{item.count}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function filterBtnStyle(active: boolean): CSSProperties {
  return {
    padding: '0.35rem 0.75rem',
    borderRadius: '6px',
    border: active ? '1px solid var(--primary, #2563eb)' : '1px solid var(--border, #ddd)',
    background: active ? 'rgba(37, 99, 235, 0.08)' : 'transparent',
    cursor: 'pointer',
    fontSize: '0.875rem',
  };
}

export function VisitorsMonitor() {
  const [data, setData] = useState<VisitorsResponse | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeDays>('1');
  const [app, setApp] = useState<AppFilter>('all');
  const [device, setDevice] = useState<DeviceFilter>('all');

  const query = useMemo(() => {
    const p = new URLSearchParams();
    p.set('range', range);
    if (app !== 'all') p.set('app', app);
    if (device !== 'all') p.set('device', device);
    return p.toString();
  }, [range, app, device]);

  const fetchGeneration = useRef(0);
  const loadInFlight = useRef(false);

  const load = useCallback(async () => {
    const generation = ++fetchGeneration.current;
    const res = await fetch(withBasePath(`/api/admin/visitors?${query}`), {
      signal: AbortSignal.timeout(120_000),
    });
    const json = await res.json().catch(() => ({}));
    if (generation !== fetchGeneration.current) return;
    if (!res.ok) {
      setError(json.error || '讀取失敗');
      setData(null);
      return false;
    }
    setError('');
    setData(json);
    return true;
  }, [query]);

  useEffect(() => {
    setLoading(true);
    setData(null);
    setError('');
    let cancelled = false;
    (async () => {
      loadInFlight.current = true;
      try {
        await load();
      } finally {
        loadInFlight.current = false;
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
      fetchGeneration.current += 1;
    };
  }, [load]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (loadInFlight.current) return;
      loadInFlight.current = true;
      void load().finally(() => {
        loadInFlight.current = false;
      });
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [load]);

  const totals = data?.totals;
  const rangeLabel = range === '1' ? '今日' : range === '7' ? '近 7 日' : '近 30 日';
  const metricText = (value: number | undefined) =>
    loading ? '載入中…' : String(value ?? 0);

  return (
    <>
      {error ? (
        <p style={{ color: 'var(--error)', marginBottom: '1rem' }}>{error}</p>
      ) : null}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.5rem',
          marginBottom: '1rem',
          alignItems: 'center',
        }}
      >
        <span style={{ fontSize: '0.875rem', color: 'var(--muted)', marginRight: '0.25rem' }}>期間</span>
        {(['1', '7', '30'] as const).map((r) => (
          <button
            key={r}
            type="button"
            style={filterBtnStyle(range === r)}
            onClick={() => setRange(r)}
          >
            {r === '1' ? '今日' : r === '7' ? '7 日' : '30 日'}
          </button>
        ))}
        <span style={{ width: '0.5rem' }} />
        <span style={{ fontSize: '0.875rem', color: 'var(--muted)', marginRight: '0.25rem' }}>應用</span>
        {(
          [
            ['all', '全部'],
            ['search', '搜尋'],
            ['rental', '租務'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            style={filterBtnStyle(app === value)}
            onClick={() => setApp(value)}
          >
            {label}
          </button>
        ))}
        <span style={{ width: '0.5rem' }} />
        <span style={{ fontSize: '0.875rem', color: 'var(--muted)', marginRight: '0.25rem' }}>裝置</span>
        {(
          [
            ['all', '全部'],
            ['mobile', '手機'],
            ['desktop', '電腦'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            style={filterBtnStyle(device === value)}
            onClick={() => setDevice(value as DeviceFilter)}
          >
            {label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(9rem, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>{rangeLabel}瀏覽（真人）</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.views)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>{rangeLabel}不重複訪客</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.uniqueVisitors)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>新訪客</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.15rem' }}>
            期內首次（相對期間起點）
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.newVisitors)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>回訪客</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--muted)', marginTop: '0.15rem' }}>
            期間前已出現的訪客
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.returningVisitors)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>AI crawler</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.aiCrawlerRequests)}
          </div>
        </div>
        <div className="card">
          <div style={{ fontSize: '0.875rem', color: 'var(--muted)' }}>Scraper</div>
          <div style={{ fontSize: '1.75rem', fontWeight: 600, marginTop: '0.25rem' }}>
            {metricText(totals?.scraperRequests)}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <h2 style={{ marginBottom: '0.75rem' }}>每日趨勢（香港時間）</h2>
        {loading ? (
          <p style={{ color: 'var(--muted)' }}>載入中…</p>
        ) : (
          <TrendChart
            trend={data?.dailyTrend ?? []}
            totalViews={totals?.views}
            totalUniqueVisitors={totals?.uniqueVisitors}
          />
        )}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(14rem, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <RankingList
          title="熱門頁面"
          items={loading ? [] : (data?.topPages ?? [])}
          emptyLabel={loading ? '載入中…' : '暫無資料'}
        />
        <RankingList
          title="登陸頁"
          items={loading ? [] : (data?.landingPages ?? [])}
          emptyLabel={loading ? '載入中…' : '暫無資料'}
        />
        <RankingList
          title="外部來源"
          items={loading ? [] : (data?.topReferrers ?? [])}
          emptyLabel={loading ? '載入中…' : '暫無資料'}
        />
      </div>

      {!loading && data?.channels?.length ? (
        <div className="card" style={{ marginBottom: '1.5rem' }}>
          <h2 style={{ marginBottom: '0.75rem' }}>渠道分佈</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
            {data.channels.map((ch) => (
              <div
                key={ch.channel}
                style={{
                  padding: '0.5rem 0.75rem',
                  border: '1px solid var(--border, #e5e7eb)',
                  borderRadius: '8px',
                  fontSize: '0.875rem',
                }}
              >
                <strong>{ch.label}</strong>
                <span style={{ marginLeft: '0.5rem', color: 'var(--muted)' }}>{ch.count}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="card">
        <h2 style={{ marginBottom: '0.75rem' }}>最近訪問</h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--muted)', marginBottom: '1rem' }}>
          時間為香港時區。不記錄 Cookie、表單內容或完整 IP（僅以雜湊識別不重複訪客）。站內跳轉不視為新來源。
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th>時間 (HKT)</th>
                <th>應用</th>
                <th>路徑</th>
                <th>渠道</th>
                <th>來源</th>
                <th>裝置</th>
                <th>類型</th>
              </tr>
            </thead>
            <tbody>
              {!data?.visits?.length ? (
                <tr>
                  <td colSpan={7} style={{ color: 'var(--muted)' }}>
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
                    <td>{row.channelLabel}</td>
                    <td style={{ maxWidth: '14rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <span title={row.sourceTitle}>{row.sourceLabel}</span>
                    </td>
                    <td>{row.deviceHint ?? '—'}</td>
                    <td>{row.typeLabel}</td>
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