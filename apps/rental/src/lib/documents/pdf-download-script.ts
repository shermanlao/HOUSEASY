import {
  LEASE_PDF_MARGIN_MM,
  LEASE_PDF_FOOTER_RESERVE_MM,
  A4_PORTRAIT_MM,
  leasePdfContentAreaMm,
  leasePdfSliceContentHeightMm,
} from './pdf-lease-pagination';

/**
 * Inline script: PDF via line-aware canvas slices + bilingual footer images.
 * Ctrl+P uses #lease-print-sheets built at 180mm with matching clip windows.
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

  function applyPrintWidth(node) {
    node.style.maxWidth = 'none';
    node.style.width = PDF_CONTENT_W_MM + 'mm';
    node.style.boxSizing = 'border-box';
  }

  function withPrintWidth(el, fn) {
    var prev = { maxWidth: el.style.maxWidth, width: el.style.width, boxSizing: el.style.boxSizing };
    applyPrintWidth(el);
    try {
      return fn(el);
    } finally {
      el.style.maxWidth = prev.maxWidth;
      el.style.width = prev.width;
      el.style.boxSizing = prev.boxSizing;
    }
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

  function captureFooterStrip(leaseNo, pageNum, totalPages, widthCssPx) {
    var div = document.createElement('div');
    div.style.cssText =
      'width:' + widthCssPx + 'px;font-family:Microsoft JhengHei,PingFang TC,Arial,sans-serif;' +
      'font-size:11px;line-height:1.45;color:#444;display:flex;justify-content:space-between;' +
      'align-items:flex-start;padding:6px 0 2px;border-top:1px solid #ccc;box-sizing:border-box;background:#fff;';
    var left = document.createElement('span');
    left.textContent = '租約編號 Lease No.: ' + leaseNo;
    var right = document.createElement('span');
    right.textContent = '頁 Page ' + pageNum + ' / ' + totalPages;
    div.appendChild(left);
    div.appendChild(right);
    document.body.appendChild(div);
    return html2canvas(div, { scale: CANVAS_SCALE, backgroundColor: '#ffffff' }).then(function(footerCanvas) {
      document.body.removeChild(div);
      return footerCanvas;
    });
  }

  function addSlicePage(doc, canvas, slice, imgWMm, firstPage) {
    var slicePx = slice.endPx - slice.startPx;
    if (slicePx <= 0) return;
    if (!firstPage) doc.addPage();
    var sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = slicePx;
    var ctx = sliceCanvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      canvas,
      0, slice.startPx, canvas.width, slicePx,
      0, 0, canvas.width, slicePx
    );
    var sliceHmm = (slicePx * imgWMm) / canvas.width;
    var imgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
    doc.addImage(imgData, 'JPEG', PDF_MARGIN_MM, PDF_MARGIN_MM, imgWMm, sliceHmm);
  }

  function addFooterImage(doc, footerCanvas) {
    var footerHmm = (footerCanvas.height * PDF_CONTENT_W_MM) / footerCanvas.width;
    var footerY = PDF_PAGE_H_MM - PDF_MARGIN_MM - footerHmm;
    var imgData = footerCanvas.toDataURL('image/png');
    doc.addImage(imgData, 'PNG', PDF_MARGIN_MM, footerY, PDF_CONTENT_W_MM, footerHmm);
  }

  function buildPdfFromCanvas(canvas, leaseNo, bands) {
    var jsPDF = window.jspdf.jsPDF;
    var doc = new jsPDF('p', 'mm');
    var imgWMm = PDF_CONTENT_W_MM;
    var imgHMm = (canvas.height * imgWMm) / canvas.width;
    var contentHpx = (PDF_SLICE_CONTENT_H_MM / imgHMm) * canvas.height;
    var slices = planPageSlices(canvas.height, contentHpx, bands);
    var totalPages = Math.max(1, slices.length);
    var widthCssPx = canvas.width / CANVAS_SCALE;

    function renderPage(i) {
      if (i >= slices.length) return Promise.resolve(doc);
      addSlicePage(doc, canvas, slices[i], imgWMm, i === 0);
      return captureFooterStrip(leaseNo, i + 1, totalPages, widthCssPx).then(function(footerCanvas) {
        addFooterImage(doc, footerCanvas);
        return renderPage(i + 1);
      });
    }
    return renderPage(0);
  }

  function createPrintWidthClone(source) {
    var clone = source.cloneNode(true);
    clone.removeAttribute('id');
    clone.classList.add('lease-print-doc-clone');
    applyPrintWidth(clone);
    return clone;
  }

  function measurePrintSlices(source) {
    var host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-14000px;top:0;width:' + PDF_CONTENT_W_MM + 'mm;overflow:visible';
    var measureRoot = createPrintWidthClone(source);
    host.appendChild(measureRoot);
    document.body.appendChild(host);
    var widthPx = measureRoot.offsetWidth;
    var totalH = measureRoot.scrollHeight;
    var bands = collectLineBands(measureRoot, 1);
    var sliceHeightPx = (PDF_SLICE_CONTENT_H_MM / PDF_CONTENT_W_MM) * widthPx;
    var slices = planPageSlices(totalH, sliceHeightPx, bands);
    document.body.removeChild(host);
    return { slices: slices, widthPx: widthPx };
  }

  function buildLeasePrintSheets() {
    var source = document.getElementById('doc-content');
    var sheetsRoot = document.getElementById('lease-print-sheets');
    if (!source || !sheetsRoot) return false;

    var measured = measurePrintSlices(source);
    var slices = measured.slices;
    var leaseNo = resolveLeaseNo(source);
    var printClone = createPrintWidthClone(source);

    sheetsRoot.innerHTML = '';
    for (var p = 0; p < slices.length; p++) {
      var slice = slices[p];
      var sliceH = slice.endPx - slice.startPx;
      var sheet = document.createElement('div');
      sheet.className = 'lease-print-sheet';
      var clip = document.createElement('div');
      clip.className = 'lease-print-sheet-clip';
      clip.style.height = sliceH + 'px';
      var inner = document.createElement('div');
      inner.className = 'lease-print-sheet-inner';
      inner.style.marginTop = (-slice.startPx) + 'px';
      inner.appendChild(printClone.cloneNode(true));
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
    return true;
  }

  function runLeasePdfJob(done) {
    var el = document.getElementById('doc-content');
    if (!el) return Promise.reject(new Error('missing doc'));
    if (typeof html2canvas === 'undefined') return Promise.reject(new Error('html2canvas'));
    var leaseNo = resolveLeaseNo(el);
    return withPrintWidth(el, function() {
      var bands = collectLineBands(el, CANVAS_SCALE);
      return html2canvas(el, { scale: CANVAS_SCALE, useCORS: true, backgroundColor: '#ffffff' }).then(function(canvas) {
        return buildPdfFromCanvas(canvas, leaseNo, bands).then(function(doc) {
          return done({ doc: doc });
        });
      });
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

    window.addEventListener('beforeprint', function() {
      try { buildLeasePrintSheets(); } catch (e) { console.error(e); }
    });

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