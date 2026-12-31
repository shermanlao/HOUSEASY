/**
 * Optional manual check (not part of `npm run build`; `scripts/` is excluded from tsconfig).
 * Headless: lease print HTML → PDF has multiple pages at full width.
 * Run: npm install -D playwright pdf-lib && npx playwright install chromium && npx tsx scripts/verify-lease-pdf-download.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Lease, Property, Room, Tenant } from '@prisma/client';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright';
import { renderTenancyAgreementHTML } from '../src/lib/documents/tenancy-agreement-html';

function sampleLease(): Lease & {
  tenantRef: Tenant;
  room: Room & { property: Property & { owners: { user: { contact: null; name: string; payments: [] } }[] } };
} {
  const property: Property & { owners: { user: { contact: null; name: string; payments: [] } }[] } = {
    id: 'prop1',
    name: 'Test',
    addressChinese: '尖沙咀',
    addressEnglish: 'FLAT A, 10/F., 49 CARNARVON ROAD, TSIM SHA TSUI',
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    owners: [{ user: { contact: null, name: 'Owner', payments: [] } }],
  };
  const room: Room = {
    id: 'room1',
    name: 'ROOM 3',
    monthlyRent: 8000,
    propertyId: property.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const tenantRef: Tenant = {
    id: 'ten1',
    nameChinese: '陳廷芳',
    nameEnglish: 'Chan',
    phone: '63248986',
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
    id: 'lease-verify',
    tenantId: tenantRef.id,
    roomId: room.id,
    issueDate: null,
    signDate: new Date('2024-12-20'),
    startDate: new Date('2025-01-01'),
    endDate: new Date('2026-12-31'),
    duration: null,
    reading: null,
    equipment: null,
    landlord: {
      nameChinese: '業主',
      nameEnglish: '4 TECH ILLUMINATION LIMITED',
      address: 'San Po Kong',
      hkid: '77348423',
      phone: '90000000',
    },
    tenant: { address: 'HK', email: 't@example.com', hkid: 'A123456(7)' },
    rent: 8000,
    deposit: 16000,
    remarks: null,
    schedule2: {
      feeResponsibilities: {
        managementFee: 'landlord',
        governmentRate: 'landlord',
        governmentRent: 'landlord',
        electricity: 'tenant',
        water: 'tenant',
        gas: 'tenant',
      },
    },
    rentDueDay: 1,
    stampDutyStatus: null,
    cr109Status: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  return {
    ...base,
    tenantRef,
    room: { ...room, property },
  };
}

async function main() {
  const html = renderTenancyAgreementHTML(sampleLease());
  const htmlPath = path.join(os.tmpdir(), 'houseasy-lease-print-verify.html');
  fs.writeFileSync(htmlPath, html, 'utf8');

  const outPdf = path.join(os.tmpdir(), 'houseasy-lease-verify.pdf');
  if (fs.existsSync(outPdf)) fs.unlinkSync(outPdf);

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof (window as any).html2canvas !== 'undefined' && (window as any).jspdf);

  const downloadPromise = page.waitForEvent('download', { timeout: 120_000 });
  await page.click('#pdf-download-btn');
  const download = await downloadPromise;
  await download.saveAs(outPdf);
  await browser.close();

  const pdf = await PDFDocument.load(fs.readFileSync(outPdf));
  const pageCount = pdf.getPageCount();
  assert.ok(pageCount >= 2, `expected multiple pages, got ${pageCount}`);

  const { width, height } = pdf.getPage(0).getSize();
  assert.ok(Math.abs(width - 595.28) < 2, `unexpected page width ${width}`);

  // Copy artifact for PR evidence
  const artifact = '/opt/cursor/artifacts/houseasy-lease-verify.pdf';
  fs.mkdirSync(path.dirname(artifact), { recursive: true });
  fs.copyFileSync(outPdf, artifact);

  console.log(
    JSON.stringify({
      ok: true,
      pageCount,
      pdfPath: artifact,
      firstPagePoints: { width, height },
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});