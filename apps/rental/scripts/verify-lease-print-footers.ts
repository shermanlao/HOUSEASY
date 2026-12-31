/**
 * Headless checks for lease print footers (optional; not part of npm test).
 * npx tsx scripts/verify-lease-print-footers.ts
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

function cmyLikeLease(): Lease & {
  tenantRef: Tenant;
  room: Room & {
    property: Property & {
      owners: {
        userId: string;
        user: {
          contact: null;
          name: string;
          payments: {
            bank: string;
            account: string;
            beneficiaryNameChinese: string | null;
            beneficiaryNameEnglish: string;
          }[];
        };
      }[];
    };
  };
} {
  const property = {
    id: 'prop1',
    name: 'Test',
    addressChinese: '香港九龍尖沙咀加拿分道49號10樓A室3房',
    addressEnglish: 'FLAT A, 10/F., 49 CARNARVON ROAD, TSIM SHA TSUI, KLN, HK ROOM 3',
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    owners: [
      {
        userId: 'owner1',
        user: {
          contact: null,
          name: '4 TECH ILLUMINATION LIMITED',
          payments: [
            {
              bank: 'The Hongkong and Shanghai Banking Corporation Limited',
              account: '656655941833',
              beneficiaryNameChinese: null,
              beneficiaryNameEnglish: '4 TECH ILLUMINATION LIMITED',
            },
          ],
        },
      },
    ],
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
    passportOrHkid: 'A123456(7)',
    isWholeUnit: false,
    isActive: true,
    startDate: null,
    monthlyRent: null,
    roomId: room.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const base: Lease = {
    id: 'cmy14y20u00cigzeoyp96r29p',
    tenantId: tenantRef.id,
    roomId: room.id,
    issueDate: null,
    signDate: new Date('2024-12-20'),
    startDate: new Date('2025-01-01'),
    endDate: new Date('2026-12-31'),
    duration: null,
    reading: null,
    equipment: {
      items: [
        { name: '抽氣扇', quantity: 1 },
        { name: '熱水爐', quantity: 1 },
        { name: '床褥', quantity: 2 },
        { name: '冷氣機', quantity: 2, condition: '良好' },
      ],
    },
    landlord: {
      nameChinese: 'Sherman',
      nameEnglish: '4 TECH ILLUMINATION LIMITED',
      address: 'Unit 2112, 21/F., 32 Tai Yau Street, San Po Kong',
      hkid: '77348423',
      phone: '31145311',
    },
    tenant: { address: 'HK', email: 't@example.com' },
    rent: 8000,
    deposit: 16000,
    remarks: '測試備註',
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
  return { ...base, tenantRef, room: { ...room, property } };
}

async function main() {
  const html = renderTenancyAgreementHTML(cmyLikeLease());
  const htmlPath = path.join(os.tmpdir(), 'houseasy-lease-cmy-like.html');
  fs.writeFileSync(htmlPath, html, 'utf8');

  const outPdf = path.join(os.tmpdir(), 'houseasy-lease-cmy-like.pdf');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 1400 } });
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof (window as any).html2canvas !== 'undefined' && (window as any).jspdf);

  const downloadPromise = page.waitForEvent('download', { timeout: 180_000 });
  await page.click('#pdf-download-btn');
  const download = await downloadPromise;
  await download.saveAs(outPdf);

  await page.emulateMedia({ media: 'print' });
  const artifactDir = '/opt/cursor/artifacts';
  fs.mkdirSync(artifactDir, { recursive: true });
  const printPdfPath = path.join(artifactDir, 'lease-cmy-browser-print.pdf');
  await page.pdf({
    path: printPdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '12mm', right: '15mm', bottom: '26mm', left: '15mm' },
  });
  const printShot = path.join(artifactDir, 'lease-cmy-print-footer.png');
  await page.screenshot({ path: printShot, fullPage: false });

  await browser.close();

  const pdfBytes = fs.readFileSync(outPdf);
  const pdf = await PDFDocument.load(pdfBytes);
  const pageCount = pdf.getPageCount();
  assert.ok(pageCount >= 4, `expected 4+ pages, got ${pageCount}`);

  const artifactPdf = '/opt/cursor/artifacts/lease-cmy-like-footers-fixed.pdf';
  fs.copyFileSync(outPdf, artifactPdf);

  console.log(
    JSON.stringify({
      ok: true,
      pageCount,
      pdfPath: artifactPdf,
      browserPrintPdf: printPdfPath,
      printScreenshot: printShot,
      pdfBytes: pdfBytes.length,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});