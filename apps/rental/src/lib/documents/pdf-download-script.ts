import {
  LEASE_PDF_MARGIN_MM,
  A4_PORTRAIT_MM,
  leasePdfContentAreaMm,
} from './pdf-lease-pagination';

/**
 * Inline script for PDF download button. Embeds html2canvas + jspdf from CDN.
 * Target element id: doc-content. Filename passed as data attribute on button.
 */
export function getPdfDownloadScript(filename: string, leaseNo = ''): string {
  const margin = LEASE_PDF_MARGIN_MM;
  const pageW = A4_PORTRAIT_MM.width;
  const pageH = A4_PORTRAIT_MM.height;
  const content = leasePdfContentAreaMm();
  const escapedLeaseNo = leaseNo.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  return `
<div id="pdf-toolbar" style="margin-bottom:16px;padding:8px;background:#f5f5f5;border-radius:6px;">
  <button type="button" id="pdf-download-btn" data-filename="${filename}" style="padding:8px 16px;cursor:pointer;background:#2563eb;color:white;border:none;border-radius:6px;font-size:14px;">下載 Download</button>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js" crossorigin="anonymous"><\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" crossorigin="anonymous"><\/script>
<script>
(function() {
  var PDF_MARGIN_MM = ${margin};
  var PDF_PAGE_W_MM = ${pageW};
  var PDF_PAGE_H_MM = ${pageH};
  var PDF_CONTENT_W_MM = ${content.widthMm};
  var PDF_CONTENT_H_MM = ${content.heightMm};
  var CANVAS_SCALE = 2;
  var DEFAULT_LEASE_NO = '${escapedLeaseNo}';
  var FOOTER_Y_MM = PDF_PAGE_H_MM - 8;

  function collectNoSplitBands(el, scale) {
    var root = el.getBoundingClientRect();
    var bands = [];
    el.querySelectorAll('tr, .sign-block').forEach(function(node) {
      var r = node.getBoundingClientRect();
      bands.push({
        topPx: (r.top - root.top) * scale,
        bottomPx: (r.bottom - root.top) * scale
      });
    });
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

  function drawLeaseFooter(doc, pageOneBased, totalPages, leaseNo) {
    doc.setFontSize(9);
    doc.setTextColor(68, 68, 68);
    doc.text('租約編號 Lease No.: ' + leaseNo, PDF_MARGIN_MM, FOOTER_Y_MM);
    doc.text(
      '頁 Page ' + pageOneBased + ' / ' + totalPages,
      PDF_PAGE_W_MM - PDF_MARGIN_MM,
      FOOTER_Y_MM,
      { align: 'right' }
    );
  }

  function addSlicePage(doc, canvas, slice, imgWMm, firstPage, pageNum, totalPages, leaseNo) {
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
    var maxSliceHmm = PDF_CONTENT_H_MM - 6;
    if (sliceHmm > maxSliceHmm) sliceHmm = maxSliceHmm;
    var imgData = sliceCanvas.toDataURL('image/jpeg', 0.95);
    doc.addImage(imgData, 'JPEG', PDF_MARGIN_MM, PDF_MARGIN_MM, imgWMm, sliceHmm);
    drawLeaseFooter(doc, pageNum, totalPages, leaseNo);
  }

  function resolveLeaseNo(el) {
    if (el && el.getAttribute('data-lease-no')) return el.getAttribute('data-lease-no');
    return DEFAULT_LEASE_NO || '';
  }

  function init() {
    var btn = document.getElementById('pdf-download-btn');
    if (!btn) return;
    btn.onclick = function() {
      btn.disabled = true;
      btn.textContent = '生成中...';
      var el = document.getElementById('doc-content');
      if (!el) { btn.disabled = false; btn.textContent = '下載 Download'; return; }
      if (typeof html2canvas === 'undefined') {
        setTimeout(function() { init(); btn.disabled = false; btn.textContent = '下載 Download'; }, 500);
        return;
      }
      var footer = el.querySelector('.print-footer');
      var footerDisplay = footer ? footer.style.display : '';
      if (footer) footer.style.display = 'none';
      var leaseNo = resolveLeaseNo(el);
      var bands = collectNoSplitBands(el, CANVAS_SCALE);
      html2canvas(el, { scale: CANVAS_SCALE, useCORS: true }).then(function(canvas) {
        if (footer) footer.style.display = footerDisplay;
        try {
          var jsPDF = window.jspdf.jsPDF;
          var doc = new jsPDF('p', 'mm');
          var imgWMm = PDF_CONTENT_W_MM;
          var imgHMm = (canvas.height * imgWMm) / canvas.width;
          var contentHpx = (PDF_CONTENT_H_MM / imgHMm) * canvas.height;
          var slices = planPageSlices(canvas.height, contentHpx, bands);
          var totalPages = Math.max(1, slices.length);
          for (var i = 0; i < slices.length; i++) {
            addSlicePage(doc, canvas, slices[i], imgWMm, i === 0, i + 1, totalPages, leaseNo);
          }
          doc.save(btn.getAttribute('data-filename') || 'document.pdf');
        } catch (e) {
          console.error(e);
          alert('下載失敗，請稍後再試');
        }
        btn.disabled = false;
        btn.textContent = '下載 Download';
      }).catch(function() {
        if (footer) footer.style.display = footerDisplay;
        btn.disabled = false;
        btn.textContent = '下載 Download';
      });
    };
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
<\/script>`;
}