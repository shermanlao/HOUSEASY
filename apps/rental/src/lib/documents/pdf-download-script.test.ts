import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getPdfDownloadScript } from './pdf-download-script';

describe('lease PDF download script', () => {
  it('uses canvas slices at print width with line-aware bands', () => {
    const script = getPdfDownloadScript('test.pdf');
    assert.ok(script.includes('buildPdfFromCanvas'));
    assert.ok(script.includes('addSlicePage'));
    assert.ok(script.includes('withPrintWidth'));
    assert.ok(script.includes('getClientRects'));
    assert.ok(!script.includes('buildPdfFromSheets'));
    assert.ok(!script.includes('maxSliceHmm'));
  });

  it('builds 180mm print sheets for Ctrl+P only', () => {
    const script = getPdfDownloadScript('x.pdf');
    assert.ok(script.includes('buildLeasePrintSheets'));
    assert.ok(script.includes('createPrintWidthClone'));
    assert.ok(script.includes("removeAttribute('id')"));
    assert.ok(script.includes('lease-print-doc-clone'));
    assert.ok(script.includes('beforeprint'));
    assert.ok(script.includes('captureFooterStrip'));
  });

  it('embeds lease number and print controls', () => {
    const script = getPdfDownloadScript('x.pdf', 'LEASE-AB');
    assert.ok(script.includes("DEFAULT_LEASE_NO = 'LEASE-AB'"));
    assert.ok(script.includes('pdf-print-btn'));
    assert.ok(script.includes('租約編號 Lease No.:'));
  });
});