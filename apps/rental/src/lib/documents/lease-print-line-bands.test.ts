import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { planLeasePdfPageSlices } from './pdf-lease-pagination';

describe('lease print line bands', () => {
  it('does not slice through a single text line band', () => {
    const line = { topPx: 100, bottomPx: 118 };
    const slices = planLeasePdfPageSlices({
      canvasHeightPx: 400,
      contentHeightPx: 105,
      noSplitBands: [line],
    });
    const end = slices[0]!.endPx;
    assert.ok(end <= line.topPx || end >= line.bottomPx, `slice end ${end} cut through line`);
  });

  it('keeps table row band intact on a page break', () => {
    const row = { topPx: 90, bottomPx: 130 };
    const slices = planLeasePdfPageSlices({
      canvasHeightPx: 300,
      contentHeightPx: 100,
      noSplitBands: [row],
    });
    assert.equal(slices[0]!.endPx, 90);
    assert.equal(slices[1]!.startPx, 90);
  });
});