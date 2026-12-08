'use client';

import { useState } from 'react';
import { Link } from '@/components/NavLink';

const COLLAPSE_THRESHOLD = 3;

type Statement = {
  id: string;
  tenant: { nameChinese: string; nameEnglish: string };
  lease: { startDate: string | null; endDate: string | null; duration: string | null } | null;
  periodStart: string | Date;
  periodEnd: string | Date;
};

export function StatementsTable({ statements }: { statements: Statement[] }) {
  const [expanded, setExpanded] = useState(false);
  const shouldCollapse = statements.length > COLLAPSE_THRESHOLD;
  const displayed = shouldCollapse && !expanded
    ? statements.slice(0, COLLAPSE_THRESHOLD)
    : statements;

  return (
    <>
      <table className="table table-mobile-cards">
        <thead>
          <tr>
            <th>租客</th>
            <th>租約</th>
            <th>開始日期</th>
            <th>結束日期</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          {displayed.map((s) => (
            <tr key={s.id}>
              <td data-label="租客">{s.tenant.nameChinese} {s.tenant.nameEnglish}</td>
              <td data-label="租約">
                {s.lease
                  ? `${s.lease.startDate ? new Date(s.lease.startDate).toLocaleDateString('zh-Hant') : '—'} 至 ${s.lease.endDate ? new Date(s.lease.endDate).toLocaleDateString('zh-Hant') : '—'}${s.lease.duration ? `（${s.lease.duration}）` : ''}`
                  : '—'}
              </td>
              <td data-label="開始日期">{new Date(s.periodStart).toLocaleDateString('zh-Hant')}</td>
              <td data-label="結束日期">{new Date(s.periodEnd).toLocaleDateString('zh-Hant')}</td>
              <td data-label="操作">
                <Link href={`/statements/${s.id}`}>檢視</Link>
                {' | '}
                <Link href={`/statements/${s.id}/print`} target="_blank">列印租單</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {shouldCollapse && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="btn"
          style={{
            marginTop: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
            fontSize: '0.875rem',
            color: 'var(--primary)',
            border: 'none',
            background: 'none',
            padding: '0.25rem 0',
          }}
          aria-expanded={expanded}
        >
          {expanded ? <>▲ 收合</> : <>▼ 顯示更多 ({statements.length - COLLAPSE_THRESHOLD} 筆)</>}
        </button>
      )}
    </>
  );
}
