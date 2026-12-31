import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Lease, Property, Room, Tenant } from '@prisma/client';
import { renderTenancyAgreementHTML } from '@/lib/documents/tenancy-agreement-html';
import { PRINT_UNDERLINE_HTML } from '@/lib/documents/tenancy-print-format';

function minimalLease(overrides: Partial<Lease> = {}): Lease & {
  tenantRef: Tenant;
  room: Room & { property: Property & { owners: { user: { contact: null; name: string; payments: [] } }[] } };
} {
  const property: Property & { owners: { user: { contact: null; name: string; payments: [] } }[] } = {
    id: 'prop1',
    name: 'Test',
    addressChinese: '中環',
    addressEnglish: 'Central',
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    owners: [{ user: { contact: null, name: 'Owner', payments: [] } }],
  };
  const room: Room = {
    id: 'room1',
    name: 'A',
    monthlyRent: 15000,
    propertyId: property.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const tenantRef: Tenant = {
    id: 'ten1',
    nameChinese: '陳大文',
    nameEnglish: 'Chan',
    phone: '',
    passportOrHkid: null,
    isWholeUnit: false,
    isActive: true,
    startDate: null,
    monthlyRent: null,
    roomId: room.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const base: Lease = {
    id: 'lease-test-id',
    tenantId: tenantRef.id,
    roomId: room.id,
    issueDate: null,
    signDate: null,
    startDate: null,
    endDate: null,
    duration: null,
    reading: null,
    equipment: null,
    landlord: null,
    tenant: null,
    rent: null,
    deposit: null,
    remarks: null,
    schedule2: null,
    rentDueDay: null,
    stampDutyStatus: null,
    cr109Status: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  return {
    ...base,
    ...overrides,
    tenantRef,
    room: { ...room, property },
  };
}

describe('tenancy agreement print', () => {
  it('shows underlines for blank optional fields', () => {
    const html = renderTenancyAgreementHTML(minimalLease());
    assert.ok(html.includes(PRINT_UNDERLINE_HTML));
    assert.ok(!html.includes('15000'), 'must not fall back to room monthly rent');
    assert.ok(!html.includes('—'), 'must not use em dash placeholders');
  });

  it('shows filled rent and dates', () => {
    const lease = minimalLease({
      rent: 12000,
      deposit: 24000,
      startDate: new Date('2026-01-15'),
      endDate: new Date('2028-01-14'),
      signDate: new Date('2026-01-10'),
      rentDueDay: 5,
      landlord: { nameChinese: '李業主', nameEnglish: 'Lee', address: 'HK', hkid: 'A123', phone: '91234567' },
      tenant: { address: 'Kln', email: 'a@b.com' },
    });
    lease.room.property.owners = [{ user: { contact: null, name: 'Owner Display', payments: [] } }];
    const html = renderTenancyAgreementHTML(lease);
    assert.ok(html.includes('12,000') || html.includes('12000'));
    assert.ok(html.includes('24,000') || html.includes('24000'));
    assert.ok(html.includes('15/1/2026'));
    assert.ok(html.includes('5 號或以前'));
    assert.ok(html.includes('Owner Display'));
    assert.ok(!html.includes('李業主'), 'Schedule I must not print lease JSON Chinese name');
  });

  it('prints owner bank account from property owner payments', () => {
    const lease = minimalLease();
    lease.room.property.owners = [
      {
        user: {
          contact: null,
          name: 'Owner',
          payments: [
            {
              bank: 'HSBC',
              account: '123-456',
              beneficiaryNameChinese: '李業主',
              beneficiaryNameEnglish: 'Lee',
            },
          ],
        },
      },
    ];
    const html = renderTenancyAgreementHTML(lease);
    assert.ok(html.includes('HSBC'));
    assert.ok(html.includes('123-456'));
    assert.ok(html.includes('李業主'));
    assert.ok(html.includes('Lee'));
    assert.ok(html.includes('銀行 Bank：'));
    assert.ok(html.includes('業主收租之銀行戶口'));
  });

  it('prints saved 抽氣扇 in Schedule II appliance table', () => {
    const html = renderTenancyAgreementHTML(
      minimalLease({
        equipment: { items: [{ name: '抽氣扇', quantity: 1 }, { name: '床褥', quantity: 2 }] },
      })
    );
    assert.ok(html.includes('抽氣扇 Exhaust Fan'));
    assert.ok(html.includes('>1 部</td>'), '抽氣扇 count');
    assert.ok(html.includes('床褥 Mattress'));
    assert.ok(html.includes('>2 部</td>'));
  });

  it('embeds lease number for PDF and browser print footers', () => {
    const html = renderTenancyAgreementHTML(minimalLease({ id: 'lease-test-id' }));
    assert.ok(html.includes('<body data-lease-no="LEASE-TE">'));
    assert.ok(html.includes('buildPdfFromCanvas'));
    assert.ok(html.includes('buildLeasePrintSheets'));
    assert.ok(html.includes('lease-print-sheets'));
    assert.ok(html.includes('pdf-print-btn'));
    assert.ok(html.includes('captureFooterStrip'));
    assert.ok(html.includes('lease-no-split'));
  });
});