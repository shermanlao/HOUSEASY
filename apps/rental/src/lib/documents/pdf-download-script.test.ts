import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getPdfDownloadScript } from './pdf-download-script';

describe('lease PDF download script', () => {
  it('uses print sheets at full content width instead of shrinking to one page', () => {
    const script = getPdfDownloadScript('test.pdf');
    assert.ok(script.includes('buildPdfFromSheets'));
    assert.ok(script.includes('PDF_CONTENT_W_MM'));
    assert.ok(!script.includes('imgH = pageH - 2 * margin'));
    assert.ok(!script.includes('maxSliceHmm'));
  });

  it('collects line rects and row bands for pagination', () => {
    const script = getPdfDownloadScript('x.pdf');
    assert.ok(script.includes('getClientRects'));
    assert.ok(script.includes('ROW_SELECTORS'));
    assert.ok(script.includes('LINE_SELECTORS'));
    assert.ok(script.includes('.lease-no-split'));
  });

  it('paginates line-aware print sheets for PDF and Ctrl+P', () => {
    const script = getPdfDownloadScript('x.pdf', 'LEASE-AB');
    assert.ok(script.includes('buildLeasePrintSheets'));
    assert.ok(script.includes("DEFAULT_LEASE_NO = 'LEASE-AB'"));
    assert.ok(script.includes('lease-print-sheet-footer'));
    assert.ok(script.includes('beforeprint'));
    assert.ok(!script.includes('captureFooterStrip'));
    assert.ok(script.includes('pdf-print-btn'));
  });
});