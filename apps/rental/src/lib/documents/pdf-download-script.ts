import {
  LEASE_PDF_MARGIN_MM,
  LEASE_PDF_FOOTER_RESERVE_MM,
  A4_PORTRAIT_MM,
  leasePdfContentAreaMm,
  leasePdfSliceContentHeightMm,
} from './pdf-lease-pagination';

/**
 * Inline script for PDF download / print. Embeds html2canvas + jspdf from CDN.
 * Paginates into `.lease-print-sheet` windows (line-aware) for Ctrl+P and PDF.
 */
export function getPdfDownloadScript(filename: string, leaseNo = ''): string {
  const margin = LEASE_PDF_MARGIN_MM;
  const pageW = A4_PORTRAIT_MM.width;
  const pageH = A4_PORTRAIT_MM.height;
  const content = leasePdfContentAreaMm();
  const sliceContentHmm = leasePdfSliceContentHeightMm();
  const footerReserve = LEASE_PDF_FOOTER_RESERVE_MM;
  const escapedLeaseNo = leaseNo.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  return `
<div id="pdf-toolbar" style="margin-bottom:16px;padding:8px;background:#f5f5f5;border-radius:6px;display:flex;gap:8px;flex-wrap:wrap;">
  <button type="button" id="pdf-download-btn" data-filename="${filename}" style="padding:8px 16px;cursor:pointer;background:#2563eb;color:white;border:none;border-radius:6px;font-size:14px;">下載 Download</button>
  <button type="button" id="pdf-print-btn" style="padding:8px 16px;cursor:pointer;background:#e5e7eb;color:#1a1a1a;border:none;border-radius:6px;font-size:14px;">列印 Print</button>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js" crossorigin="anonymous"><\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" crossorigin="anonymous"><\/script>
<script>
(function() {
  var PDF_MARGIN_MM = ${margin};
  var PDF_PAGE_W_MM = ${pageW};
  var PDF_PAGE_H_MM = ${pageH};
  var PDF_CONTENT_W_MM = ${content.widthMm};
  var PDF_SLICE_CONTENT_H_MM = ${sliceContentHmm};
  var PDF_FOOTER_RESERVE_MM = ${footerReserve};
  var CANVAS_SCALE = 2;
  var DEFAULT_LEASE_NO = '${escapedLeaseNo}';
  var LINE_SELECTORS = 'p, h1, h2, h3, .section-title, li, .lease-no-split';
  var ROW_SELECTORS = 'tr, .sign-block';

  function resolveLeaseNo(el) {
    if (el && el.getAttribute('data-lease-no')) return el.getAttribute('data-lease-no');
    var bodyNo = document.body && document.body.getAttribute('data-lease-no');
    if (bodyNo) return bodyNo;
    return DEFAULT_LEASE_NO || '';
  }

  function collectLineBands(el, scale) {
    var root = el.getBoundingClientRect();
    var bands = [];
    el.querySelectorAll(ROW_SELECTORS).forEach(function(node) {
      var r = node.getBoundingClientRect();
      if (r.height < 0.5) return;
      bands.push({
        topPx: (r.top - root.top) * scale,
        bottomPx: (r.bottom - root.top) * scale
      });
    });
    el.querySelectorAll(LINE_SELECTORS).forEach(function(node) {
      if (node.closest('tr') || node.closest('.sign-block')) return;
      var rects = node.getClientRects();
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        if (r.height < 0.5) continue;
        bands.push({
          topPx: (r.top - root.top) * scale,
          bottomPx: (r.bottom - root.top) * scale
        });
      }
    });
    bands.sort(function(a, b) { return a.topPx - b.topPx; });
    return bands;
  }

  function adjustSliceEndForBands(startPx, idealEndPx, bands, canvasHeightPx) {
    var end = idealEndPx;
    for (var i = 0; i < bands.length; i++) {
      var band = bands[i];
      if (startPx < band.topPx && end > band.topPx && end < band.bottomPx) {
        end = band.topPx;
      }
      if (startPx > band.topPx && startPx < band.bottomPx) {
        end = Math.min(band.bottomPx, canvasHeightPx);
      }
    }
    return end;
  }

  function planPageSlices(canvasHeightPx, contentHeightPx, bands) {
    var slices = [];
    var y = 0;
    while (y < canvasHeightPx - 0.5) {
      var end = Math.min(y + contentHeightPx, canvasHeightPx);
      end = adjustSliceEndForBands(y, end, bands, canvasHeightPx);
      if (end <= y) {
        end = Math.min(y + contentHeightPx, canvasHeightPx);
      }
      slices.push({ startPx: y, endPx: end });
      y = end;
    }
    return slices;
  }

  function contentHeightPxAtWidth(widthPx) {
    return (PDF_SLICE_CONTENT_H_MM / PDF_CONTENT_W_MM) * widthPx;
  }

  function buildLeasePrintSheets() {
    var source = document.getElementById('doc-content');
    var sheetsRoot = document.getElementById('lease-print-sheets');
    if (!source || !sheetsRoot) return false;

    var host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-14000px;top:0;width:' + PDF_CONTENT_W_MM + 'mm;visibility:hidden;pointer-events:none';
    var measureRoot = source.cloneNode(true);
    host.appendChild(measureRoot);
    document.body.appendChild(host);

    var widthPx = measureRoot.offsetWidth || host.offsetWidth;
    var totalH = measureRoot.scrollHeight;
    var bands = collectLineBands(measureRoot, 1);
    var sliceHeightPx = contentHeightPxAtWidth(widthPx);
    var slices = planPageSlices(totalH, sliceHeightPx, bands);
    var leaseNo = resolveLeaseNo(source);

    sheetsRoot.innerHTML = '';
    for (var p = 0; p < slices.length; p++) {
      var slice = slices[p];
      var sheet = document.createElement('div');
      sheet.className = 'lease-print-sheet';
      var clip = document.createElement('div');
      clip.className = 'lease-print-sheet-clip';
      clip.style.height = PDF_SLICE_CONTENT_H_MM + 'mm';
      var inner = document.createElement('div');
      inner.className = 'lease-print-sheet-inner';
      inner.style.marginTop = (-slice.startPx) + 'px';
      inner.appendChild(source.cloneNode(true));
      clip.appendChild(inner);
      var footer = document.createElement('div');
      footer.className = 'lease-print-sheet-footer';
      footer.innerHTML =
        '<span class="lease-sheet-footer-left">租約編號 Lease No.: ' + leaseNo + '</span>' +
        '<span class="lease-sheet-footer-right">頁 Page ' + (p + 1) + ' / ' + slices.length + '</span>';
      sheet.appendChild(clip);
      sheet.appendChild(footer);
      sheetsRoot.appendChild(sheet);
    }

    document.body.removeChild(host);
    document.body.setAttribute('data-lease-sheet-pages', String(slices.length));
    return true;
  }

  function buildPdfFromSheets() {
    var sheets = document.querySelectorAll('.lease-print-sheet');
    if (!sheets.length) return Promise.reject(new Error('no sheets'));
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF('p', 'mm');
    var imgWMm = PDF_CONTENT_W_MM;
    var pageImgMaxHmm = PDF_PAGE_H_MM - 2 * PDF_MARGIN_MM;

    function renderSheet(i) {
      if (i >= sheets.length) return Promise.resolve(doc);
      return html2canvas(sheets[i], { scale: CANVAS_SCALE, useCORS: true, backgroundColor: '#ffffff' }).then(function(canvas) {
        var imgHMm = (canvas.height * imgWMm) / canvas.width;
        if (imgHMm > pageImgMaxHmm) imgHMm = pageImgMaxHmm;
        if (i > 0) doc.addPage();
        doc.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', PDF_MARGIN_MM, PDF_MARGIN_MM, imgWMm, imgHMm);
        return renderSheet(i + 1);
      });
    }
    return renderSheet(0);
  }

  function runLeasePdfJob(done) {
    if (typeof html2canvas === 'undefined') return Promise.reject(new Error('html2canvas'));
    buildLeasePrintSheets();
    return buildPdfFromSheets().then(function(doc) {
      return done({ doc: doc });
    });
  }

  function setToolbarBusy(busy, downloadLabel, printLabel) {
    var downloadBtn = document.getElementById('pdf-download-btn');
    var printBtn = document.getElementById('pdf-print-btn');
    if (downloadBtn) {
      downloadBtn.disabled = busy;
      if (downloadLabel) downloadBtn.textContent = downloadLabel;
    }
    if (printBtn) {
      printBtn.disabled = busy;
      if (printLabel) printBtn.textContent = printLabel;
    }
  }

  function printPdfBlob(blob) {
    var url = URL.createObjectURL(blob);
    var frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    frame.src = url;
    document.body.appendChild(frame);
    frame.onload = function() {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } catch (e) {
        console.error(e);
        alert('列印失敗，請使用「下載 Download」');
      }
      setTimeout(function() {
        URL.revokeObjectURL(url);
        document.body.removeChild(frame);
      }, 60000);
    };
  }

  function init() {
    var btn = document.getElementById('pdf-download-btn');
    var printBtn = document.getElementById('pdf-print-btn');
    if (!btn) return;

    function scheduleSheetBuild() {
      try { buildLeasePrintSheets(); } catch (e) { console.error(e); }
    }

    window.addEventListener('beforeprint', scheduleSheetBuild);
    window.addEventListener('load', scheduleSheetBuild);
    scheduleSheetBuild();

    btn.onclick = function() {
      setToolbarBusy(true, '生成中...', null);
      runLeasePdfJob(function(result) {
        result.doc.save(btn.getAttribute('data-filename') || 'document.pdf');
        setToolbarBusy(false, '下載 Download', '列印 Print');
      }).catch(function(e) {
        console.error(e);
        alert('下載失敗，請稍後再試');
        setToolbarBusy(false, '下載 Download', '列印 Print');
      });
    };

    if (printBtn) {
      printBtn.onclick = function() {
        setToolbarBusy(true, null, '生成中...');
        runLeasePdfJob(function(result) {
          printPdfBlob(result.doc.output('blob'));
          setToolbarBusy(false, '下載 Download', '列印 Print');
        }).catch(function(e) {
          console.error(e);
          alert('列印失敗，請稍後再試');
          setToolbarBusy(false, '下載 Download', '列印 Print');
        });
      };
    }

    if (typeof html2canvas === 'undefined') {
      setTimeout(init, 500);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
<\/script>`;
}