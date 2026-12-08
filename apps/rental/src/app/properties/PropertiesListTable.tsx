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
    <span className="action-links">
      {children}
    </span>
  );
}

function Sep() {
  return <span aria-hidden className="action-sep">|</span>;
}

function PropertyActions({ propertyId }: { propertyId: string }) {
  return (
    <ActionLinks>
      <Link href={`/properties/${propertyId}`}>檢視</Link>
      <Sep />
      <Link href={`/properties/${propertyId}/edit`}>編輯</Link>
    </ActionLinks>
  );
}

function RoomActions({
  propertyId,
  room,
  canEdit,
}: {
  propertyId: string;
  room: PropertyListRoom;
  canEdit: boolean;
}) {
  return (
    <ActionLinks>
      <Link href={`/rooms/${room.id}`}>檢視</Link>
      <Sep />
      <Link href={`/rooms/${room.id}/edit`}>編輯</Link>
      <Sep />
      <Link href={`/rooms/${room.id}#statements`}>檢視租單</Link>
      {canEdit && (
        <>
          <Sep />
          <Link href={`/leases/new?propertyId=${propertyId}&roomId=${room.id}`}>新增租約</Link>
        </>
      )}
      {canEdit && room.hasLease && (
        <>
          <Sep />
          <Link href={`/properties/${propertyId}/statements/new?roomId=${room.id}`}>新增租單</Link>
        </>
      )}
    </ActionLinks>
  );
}

function RoomList({
  property,
  variant,
}: {
  property: PropertyListRow;
  variant: 'table' | 'cards';
}) {
  if (variant === 'table') {
    return (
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
          {property.rooms.map((r) => (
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
                <RoomActions propertyId={property.id} room={r} canEdit={property.canEdit} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <ul className="property-room-card-list">
      {property.rooms.map((r) => (
        <li key={r.id} className="property-room-card">
          <div className="property-room-card-head">
            <span className="property-room-card-name">{r.name}</span>
            <span className="property-room-card-rent">{formatMonthlyRent(r.monthlyRent)}</span>
          </div>
          <dl className="property-room-card-meta">
            <div>
              <dt>租客</dt>
              <dd>
                {r.activeTenant ? (
                  <Link href={`/tenants/${r.activeTenant.id}/edit`}>
                    {r.activeTenant.nameChinese}
                    {r.activeTenant.nameEnglish ? ` ${r.activeTenant.nameEnglish}` : ''}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
            </div>
            <div>
              <dt>租單數</dt>
              <dd>{r.statementCount}</dd>
            </div>
          </dl>
          <div className="property-room-card-actions">
            <RoomActions propertyId={property.id} room={r} canEdit={property.canEdit} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RoomsExpandPanel({
  property,
  variant,
}: {
  property: PropertyListRow;
  variant: 'table' | 'cards';
}) {
  return (
    <div className={`property-rooms-expand-panel property-rooms-expand-panel--${variant}`}>
      <p className="property-rooms-expand-title">房間</p>
      <RoomList property={property} variant={variant} />
      {property.canEdit && (
        <p className="property-rooms-manage-link">
          <Link href={`/properties/${property.id}/rooms`}>房間管理</Link>
        </p>
      )}
    </div>
  );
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
    <>
    <div className="properties-list-desktop">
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
                    <PropertyActions propertyId={p.id} />
                  </td>
                </tr>
                {expandable && isExpanded && (
                  <tr className="property-rooms-expand-row">
                    <td colSpan={colCount} style={{ padding: 0, background: '#f9fafb' }}>
                      <div style={{ padding: '0.75rem 1rem 1rem 2.75rem' }}>
                        <RoomsExpandPanel property={p} variant="table" />
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>

    <div className="properties-list-mobile">
      {properties.map((p) => {
        const expandable = p.roomCount > 0;
        const isExpanded = expandedIds.has(p.id);
        return (
          <article key={p.id} className="property-list-card">
            <div className="property-list-card-header">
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
              <h2 className="property-list-card-title">{p.displayName}</h2>
            </div>

            <dl className="property-list-card-fields">
              {showOwnerColumn && (
                <div className="property-list-card-field">
                  <dt>業主</dt>
                  <dd>{p.ownerNames}</dd>
                </div>
              )}
              <div className="property-list-card-field">
                <dt>地址（中文）</dt>
                <dd>{p.addressChinese}</dd>
              </div>
              <div className="property-list-card-field">
                <dt>地址（英文）</dt>
                <dd>{p.addressEnglish}</dd>
              </div>
            </dl>

            <dl className="property-list-card-stats">
              <div>
                <dt>房間數</dt>
                <dd>
                  {p.roomCount === 0 ? (
                    <Link href={`/properties/${p.id}/rooms`} title="新增房間">
                      0 · 新增房間
                    </Link>
                  ) : (
                    p.roomCount
                  )}
                </dd>
              </div>
              <div>
                <dt>租客數</dt>
                <dd>{p.tenantCount}</dd>
              </div>
              <div>
                <dt>租單數</dt>
                <dd>{p.statementCount}</dd>
              </div>
            </dl>

            <div className="property-list-card-actions">
              <PropertyActions propertyId={p.id} />
            </div>

            {expandable && isExpanded && (
              <RoomsExpandPanel property={p} variant="cards" />
            )}
          </article>
        );
      })}
    </div>
    </>
  );
}