/* SPIRALIS FLUIDA — eksport i druk: SVG, PNG, okno wydruku (PDF przez drukarkę systemową).
 * Nie modyfikuje oryginalnego SVG aplikacji — zawsze pracuje na klonie. */
(function (global) {
    const api = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};

    function cloneSvgForExport(svg) {
        if (!svg) throw new Error('Brak elementu SVG.');
        return svg.cloneNode(true);
    }

    function serializeSvg(svg, { viewBox, width, height } = {}) {
        const clone = cloneSvgForExport(svg);
        clone.removeAttribute('class');
        clone.removeAttribute('style');
        if (viewBox) clone.setAttribute('viewBox', viewBox.join(' '));
        if (width) clone.setAttribute('width', width);
        if (height) clone.setAttribute('height', height);
        if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
    }

    function downloadBlob(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    function svgStringToPngBlob(svgString, width, height) {
        return new Promise((resolve, reject) => {
            const url = URL.createObjectURL(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }));
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(width));
                canvas.height = Math.max(1, Math.round(height));
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                URL.revokeObjectURL(url);
                canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Nie udało się utworzyć PNG.')), 'image/png');
            };
            img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Nie udało się wczytać SVG do PNG.')); };
            img.src = url;
        });
    }

    // Okno wydruku musi być otwarte synchronicznie w obsłudze kliknięcia (blokada wyskakujących okien).
    function openPrintWindow() {
        return global.open('', '_blank');
    }

    const PRINT_BASE_CSS = `
        *{box-sizing:border-box}
        body{font:10px Arial,Helvetica,sans-serif;color:#171717;margin:0;background:#fff}
        .toolbar{position:sticky;top:0;z-index:9;background:#222;color:#fff;padding:8px 14px;display:flex;gap:12px;align-items:center;font-size:12px}
        .toolbar button{background:#d9a85f;border:0;border-radius:6px;padding:6px 14px;font-weight:bold;cursor:pointer}
        @media print{.toolbar{display:none}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

    // Składa kompletny dokument HTML z paskiem „Drukuj” i automatycznym wywołaniem drukowania.
    // Skrypt jest częścią dokumentu — okno zapisane przez document.write traci wcześniej podpięte onload.
    function wrapPrintHtml({ title, css = '', body, autoPrint = true }) {
        const safeTitle = String(title || 'Wydruk').replace(/[<>&]/g, ' ');
        return `<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>${safeTitle}</title><style>${PRINT_BASE_CSS}${css}</style></head><body>
<div class="toolbar"><button onclick="window.print()">Drukuj / zapisz jako PDF</button><span>W oknie drukowania wybierz „Zapisz jako PDF”, rozmiar A4, skala 100%, bez nagłówków i stopek przeglądarki.</span></div>
${body}
<script>${autoPrint ? "window.addEventListener('load',function(){setTimeout(function(){window.print();},600);});" : ''}<\/script></body></html>`;
    }

    function writePrintDocument(win, html) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus();
    }

    api.exporter = Object.freeze({ cloneSvgForExport, serializeSvg, downloadBlob, svgStringToPngBlob, openPrintWindow, wrapPrintHtml, writePrintDocument });
})(window);
