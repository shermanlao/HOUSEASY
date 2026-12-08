/**
 * Inline script for PDF download button. Embeds html2canvas + jspdf from CDN.
 * Target element id: doc-content. Filename passed as data attribute on button.
 */
export function getPdfDownloadScript(filename: string): string {
  return `
<div id="pdf-toolbar" style="margin-bottom:16px;padding:8px;background:#f5f5f5;border-radius:6px;">
  <button type="button" id="pdf-download-btn" data-filename="${filename}" style="padding:8px 16px;cursor:pointer;background:#2563eb;color:white;border:none;border-radius:6px;font-size:14px;">下載 Download</button>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js" crossorigin="anonymous"><\/script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js" crossorigin="anonymous"><\/script>
<script>
(function() {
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
      html2canvas(el, { scale: 2, useCORS: true }).then(function(canvas) {
        try {
          var jsPDF = window.jspdf.jsPDF;
          var doc = new jsPDF('p', 'mm');
          var imgData = canvas.toDataURL('image/jpeg', 0.95);
          var margin = 15;
          var pageW = doc.internal.pageSize.getWidth();
          var pageH = doc.internal.pageSize.getHeight();
          var imgW = pageW - 2 * margin;
          var imgH = (canvas.height * imgW) / canvas.width;
          if (imgH > pageH - 2 * margin) { imgH = pageH - 2 * margin; imgW = (canvas.width * imgH) / canvas.height; }
          doc.addImage(imgData, 'JPEG', margin, margin, imgW, imgH);
          doc.save(btn.getAttribute('data-filename') || 'document.pdf');
        } catch (e) {
          console.error(e);
          alert('下載失敗，請稍後再試');
        }
        btn.disabled = false;
        btn.textContent = '下載 Download';
      }).catch(function() {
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
