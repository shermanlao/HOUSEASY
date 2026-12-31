import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getPdfDownloadScript } from './pdf-download-script';

describe('lease PDF download script', () => {
  it('paginates at full content width instead of shrinking to one page', () => {
    const script = getPdfDownloadScript('test.pdf');
    assert.ok(script.includes('planPageSlices'));
    assert.ok(script.includes('addSlicePage'));
    assert.ok(!script.includes('imgH = pageH - 2 * margin'));
    assert.ok(!script.includes('imgW = (canvas.width * imgH) / canvas.height'));
  });

  it('collects table rows and signature blocks as no-split bands', () => {
    const script = getPdfDownloadScript('x.pdf');
    assert.ok(script.includes("'tr, .sign-block, .lease-no-split'"));
  });

  it('draws bilingual footer via html2canvas on every PDF page', () => {
    const script = getPdfDownloadScript('x.pdf', 'LEASE-AB');
    assert.ok(script.includes('captureFooterStrip'));
    assert.ok(script.includes("DEFAULT_LEASE_NO = 'LEASE-AB'"));
    assert.ok(script.includes('租約編號 Lease No.:'));
    assert.ok(script.includes('PDF_SLICE_CONTENT_H_MM'));
    assert.ok(script.includes('.lease-no-split'));
    assert.ok(!script.includes('maxSliceHmm'));
    assert.ok(!script.includes("doc.text('租約編號"));
    assert.ok(script.includes('pdf-print-btn'));
    assert.ok(script.includes('printPdfBlob'));
  });
});