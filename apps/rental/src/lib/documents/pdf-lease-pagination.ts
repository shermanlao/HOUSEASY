/** A4 portrait layout used by lease PDF download (mm). */
export const LEASE_PDF_MARGIN_MM = 15;

/** Reserved strip at bottom of each PDF page for bilingual footer (not squashed into slice). */
export const LEASE_PDF_FOOTER_RESERVE_MM = 12;

export const A4_PORTRAIT_MM = { width: 210, height: 297 } as const;

export function leasePdfContentAreaMm(
  page = A4_PORTRAIT_MM,
  marginMm = LEASE_PDF_MARGIN_MM
): { widthMm: number; heightMm: number } {
  return {
    widthMm: page.width - 2 * marginMm,
    heightMm: page.height - 2 * marginMm,
  };
}

/** Canvas slice height budget per PDF page (footer reserve excluded). */
export function leasePdfSliceContentHeightMm(
  footerReserveMm = LEASE_PDF_FOOTER_RESERVE_MM,
  marginMm = LEASE_PDF_MARGIN_MM,
  page = A4_PORTRAIT_MM
): number {
  return leasePdfContentAreaMm(page, marginMm).heightMm - footerReserveMm;
}

/** Image dimensions on PDF when the canvas is fit to content width. */
export function leasePdfImageSizeMm(
  canvasWidthPx: number,
  canvasHeightPx: number,
  contentWidthMm: number
): { widthMm: number; heightMm: number } {
  const widthMm = contentWidthMm;
  const heightMm = (canvasHeightPx * widthMm) / canvasWidthPx;
  return { widthMm, heightMm };
}

export function leasePdfContentHeightPx(
  canvasHeightPx: number,
  imageHeightMm: number,
  contentHeightMm: number
): number {
  if (imageHeightMm <= 0) return canvasHeightPx;
  return (contentHeightMm / imageHeightMm) * canvasHeightPx;
}

export interface PdfSliceBand {
  topPx: number;
  bottomPx: number;
}

/** Vertical bands that must not be split (table rows, signature blocks). */
export function collectNoSplitBands(topBottomPx: PdfSliceBand[]): PdfSliceBand[] {
  return topBottomPx
    .filter((b) => b.bottomPx > b.topPx)
    .sort((a, b) => a.topPx - b.topPx);
}

/**
 * Page slices in canvas pixel space. Keeps full content width; avoids cutting through `noSplit` bands.
 */
export function planLeasePdfPageSlices(params: {
  canvasHeightPx: number;
  contentHeightPx: number;
  noSplitBands?: PdfSliceBand[];
}): Array<{ startPx: number; endPx: number }> {
  const { canvasHeightPx, contentHeightPx, noSplitBands = [] } = params;
  if (canvasHeightPx <= 0 || contentHeightPx <= 0) {
    return [{ startPx: 0, endPx: Math.max(0, canvasHeightPx) }];
  }

  const slices: Array<{ startPx: number; endPx: number }> = [];
  let y = 0;

  while (y < canvasHeightPx - 0.5) {
    let end = Math.min(y + contentHeightPx, canvasHeightPx);
    end = adjustSliceEndForBands(y, end, noSplitBands, canvasHeightPx);
    if (end <= y) {
      end = Math.min(y + contentHeightPx, canvasHeightPx);
    }
    slices.push({ startPx: y, endPx: end });
    y = end;
  }

  return slices;
}

function adjustSliceEndForBands(
  startPx: number,
  idealEndPx: number,
  bands: PdfSliceBand[],
  canvasHeightPx: number
): number {
  let end = idealEndPx;

  for (const band of bands) {
    if (startPx < band.topPx && end > band.topPx && end < band.bottomPx) {
      end = band.topPx;
    }
    if (startPx > band.topPx && startPx < band.bottomPx) {
      end = Math.min(band.bottomPx, canvasHeightPx);
    }
  }

  return end;
}

export function leasePdfPageCountFromSlices(slices: Array<{ startPx: number; endPx: number }>): number {
  return Math.max(1, slices.length);
}