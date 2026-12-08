'use client';

import Link from 'next/link';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { formatMonthlyRent } from '@/lib/rent';

export type PropertyListRoom = {
  id: string;
  name: string;
  monthlyRent: number | null;
  activeTenant: { id: string; nameChinese: string; nameEnglish: string } | null;
  statementCount: number;
  hasLease: boolean;
};

export type PropertyListRow = {
  id: string;
  displayName: string;
  ownerNames: string;
  addressChinese: string;
  addressEnglish: string;
  roomCount: number;
  tenantCount: number;
  statementCount: number;
  canEdit: boolean;
  rooms: PropertyListRoom[];
};

function ActionLinks({ children }: { children: ReactNode }) {
  return (
    <span style={{ display: 'inline-flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
      {children}
    </span>
  );
}

function Sep() {
  return <span aria-hidden>|</span>;
}

export function PropertiesListTable({
  properties,
  showOwnerColumn,
}: {
  properties: PropertyListRow[];
  showOwnerColumn: boolean;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const toggle = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const colCount = showOwnerColumn ? 9 : 8;

  return (
    <table className="table">
      <thead>
        <tr>
          <th style={{ width: '2.5rem' }} aria-label="展開" />
          <th>物業名稱</th>
          {showOwnerColumn && <th>業主</th>}
          <th>地址（中文）</th>
          <th>地址（英文）</th>
          <th>房間數</th>
          <th>租客數</th>
          <th>租單數</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        {properties.map((p) => {
          const expandable = p.roomCount > 0;
          const isExpanded = expandedIds.has(p.id);
          return (
            <Fragment key={p.id}>
              <tr>
                <td>
                  {expandable ? (
                    <button
                      type="button"
                      className="btn-expand"
                      onClick={() => toggle(p.id)}
                      aria-expanded={isExpanded}
                      aria-label={isExpanded ? '收合房間列表' : '展開房間列表'}
                    >
                      {isExpanded ? '▼' : '▶'}
                    </button>
                  ) : (
                    <span className="btn-expand-placeholder" aria-hidden />
                  )}
                </td>
                <td>{p.displayName}</td>
                {showOwnerColumn && <td>{p.ownerNames}</td>}
                <td>{p.addressChinese}</td>
                <td>{p.addressEnglish}</td>
                <td>
                  {p.roomCount === 0 ? (
                    <Link href={`/properties/${p.id}/rooms`} title="新增房間">
                      0 · 新增房間
                    </Link>
                  ) : (
                    p.roomCount
                  )}
                </td>
                <td>{p.tenantCount}</td>
                <td>{p.statementCount}</td>
                <td>
                  <ActionLinks>
                    <Link href={`/properties/${p.id}`}>檢視</Link>
                    <Sep />
                    <Link href={`/properties/${p.id}/edit`}>編輯</Link>
                  </ActionLinks>
                </td>
              </tr>
              {expandable && isExpanded && (
                <tr className="property-rooms-expand-row">
                  <td colSpan={colCount} style={{ padding: 0, background: '#f9fafb' }}>
                    <div style={{ padding: '0.75rem 1rem 1rem 2.75rem' }}>
                      <p
                        style={{
                          margin: '0 0 0.5rem',
                          fontSize: '0.8125rem',
                          fontWeight: 600,
                          color: 'var(--muted)',
                        }}
                      >
                        房間
                      </p>
                      <table className="table property-rooms-nested-table">
                        <thead>
                          <tr>
                            <th>房間名稱</th>
                            <th>月租</th>
                            <th>租客</th>
                            <th>租單數</th>
                            <th>操作</th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.rooms.map((r) => (
                            <tr key={r.id}>
                              <td>{r.name}</td>
                              <td>{formatMonthlyRent(r.monthlyRent)}</td>
                              <td>
                                {r.activeTenant ? (
                                  <Link href={`/tenants/${r.activeTenant.id}/edit`}>
                                    {r.activeTenant.nameChinese}
                                    {r.activeTenant.nameEnglish ? ` ${r.activeTenant.nameEnglish}` : ''}
                                  </Link>
                                ) : (
                                  <span style={{ color: 'var(--muted)' }}>—</span>
                                )}
                              </td>
                              <td>{r.statementCount}</td>
                              <td>
                                <ActionLinks>
                                  <Link href={`/rooms/${r.id}`}>檢視</Link>
                                  <Sep />
                                  <Link href={`/rooms/${r.id}/edit`}>編輯</Link>
                                  <Sep />
                                  <Link href={`/rooms/${r.id}#statements`}>檢視租單</Link>
                                  {p.canEdit && (
                                    <>
                                      <Sep />
                                      <Link
                                        href={`/leases/new?propertyId=${p.id}&roomId=${r.id}`}
                                      >
                                        新增租約
                                      </Link>
                                    </>
                                  )}
                                  {p.canEdit && r.hasLease && (
                                    <>
                                      <Sep />
                                      <Link
                                        href={`/properties/${p.id}/statements/new?roomId=${r.id}`}
                                      >
                                        新增租單
                                      </Link>
                                    </>
                                  )}
                                </ActionLinks>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {p.canEdit && (
                        <p style={{ margin: '0.75rem 0 0', fontSize: '0.875rem' }}>
                          <Link href={`/properties/${p.id}/rooms`}>房間管理</Link>
                        </p>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}