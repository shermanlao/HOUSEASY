import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  A4_PORTRAIT_MM,
  LEASE_PDF_FOOTER_RESERVE_MM,
  LEASE_PDF_MARGIN_MM,
  leasePdfContentAreaMm,
  leasePdfContentHeightPx,
  leasePdfImageSizeMm,
  leasePdfPageCountFromSlices,
  leasePdfSliceContentHeightMm,
  planLeasePdfPageSlices,
} from './pdf-lease-pagination';

describe('lease PDF pagination layout', () => {
  it('uses ~180mm content width on A4 with 15mm margins', () => {
    const area = leasePdfContentAreaMm();
    assert.equal(area.widthMm, A4_PORTRAIT_MM.width - 2 * LEASE_PDF_MARGIN_MM);
    assert.equal(area.heightMm, A4_PORTRAIT_MM.height - 2 * LEASE_PDF_MARGIN_MM);
    assert.ok(Math.abs(area.widthMm - 180) < 0.01);
  });

  it('reserves footer strip without squashing slice aspect ratio', () => {
    const sliceH = leasePdfSliceContentHeightMm();
    assert.equal(
      sliceH,
      leasePdfContentAreaMm().heightMm - LEASE_PDF_FOOTER_RESERVE_MM
    );
    assert.ok(sliceH < leasePdfContentAreaMm().heightMm);
  });

  it('produces multiple pages for a tall lease canvas without shrinking width', () => {
    const canvasW = 800 * 2;
    const canvasH = 4200 * 2;
    const { widthMm, heightMm } = leasePdfImageSizeMm(canvasW, canvasH, 180);
    assert.equal(widthMm, 180);
    assert.ok(heightMm > leasePdfContentAreaMm().heightMm);

    const contentHpx = leasePdfContentHeightPx(canvasH, heightMm, leasePdfContentAreaMm().heightMm);
    const slices = planLeasePdfPageSlices({
      canvasHeightPx: canvasH,
      contentHeightPx: contentHpx,
    });
    assert.ok(leasePdfPageCountFromSlices(slices) >= 3);
    const totalPx = slices.reduce((sum, s) => sum + (s.endPx - s.startPx), 0);
    assert.equal(totalPx, canvasH);
  });

  it('avoids slicing through a table row when the naive break would cut the row', () => {
    const contentHpx = 1000;
    const row = { topPx: 950, bottomPx: 1100 };
    const slices = planLeasePdfPageSlices({
      canvasHeightPx: 2000,
      contentHeightPx: contentHpx,
      noSplitBands: [row],
    });
    assert.equal(slices[0].endPx, 950);
    assert.equal(slices[1].startPx, 950);
    assert.ok(slices[1].endPx > row.bottomPx);
  });
});