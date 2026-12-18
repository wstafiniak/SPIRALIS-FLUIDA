/* SPIRALIS FLUIDA — obsługa kamery 2D (pan/zoom), również dla raportowego podglądu CNC. */
(function (global) {
    const api = global.MONOCHROME_CAD = global.MONOCHROME_CAD || {};

    function bindNavigation({ viewport, extraViewports = [], views, dragState, getActiveTab, updateViewBox, resetView, dom }) {
        if (!viewport || !views || !dragState || typeof getActiveTab !== 'function' ||
            typeof updateViewBox !== 'function' || typeof resetView !== 'function' || !dom) {
            throw new Error('Niekompletna konfiguracja nawigacji widoku.');
        }
        const targets = [viewport, ...extraViewports].filter(Boolean);
        targets.forEach(target => {
            target.addEventListener('mousedown', (e) => {
                if (e.target.closest && e.target.closest('#cheek-view-toolbar, [data-no-pan]')) return;
                if (e.button !== undefined && e.button !== 0 && e.button !== 1) return;
                if (e.preventDefault) e.preventDefault();
                dragState.isDragging = true;
                dragState.startX = e.clientX;
                dragState.startY = e.clientY;
            });
            target.addEventListener('touchstart', (e) => {
                if (e.target.closest && e.target.closest('#cheek-view-toolbar, [data-no-pan]')) return;
                if (e.touches.length === 1) {
                    dragState.isDragging = true;
                    dragState.startX = e.touches[0].clientX;
                    dragState.startY = e.touches[0].clientY;
                }
            }, { passive: true });
            target.addEventListener('touchmove', (e) => {
                if (!dragState.isDragging || e.touches.length !== 1) return;
                const v = views[getActiveTab()];
                const dx = (e.touches[0].clientX - dragState.startX) / v.scale;
                const dy = (e.touches[0].clientY - dragState.startY) / v.scale;
                v.x -= dx; v.y -= dy;
                dragState.startX = e.touches[0].clientX;
                dragState.startY = e.touches[0].clientY;
                updateViewBox();
            }, { passive: true });
            target.addEventListener('touchend', () => { dragState.isDragging = false; });
            target.addEventListener('wheel', (e) => {
                e.preventDefault();
                const v = views[getActiveTab()];
                v.scale = Math.max(0.25, Math.min(8, v.scale * (e.deltaY < 0 ? 1.12 : 0.89)));
                updateViewBox();
            }, { passive: false });
        });

        global.addEventListener('mousemove', (e) => {
            if (!dragState.isDragging) return;
            const v = views[getActiveTab()];
            const dx = (e.clientX - dragState.startX) / v.scale;
            const dy = (e.clientY - dragState.startY) / v.scale;
            v.x -= dx; v.y -= dy;
            dragState.startX = e.clientX; dragState.startY = e.clientY;
            updateViewBox();
        });
        global.addEventListener('mouseup', () => { dragState.isDragging = false; });

        dom.bindClick('btn-zoom-in', () => {
            const v = views[getActiveTab()]; v.scale = Math.min(8, v.scale * 1.2); updateViewBox();
        });
        dom.bindClick('btn-zoom-out', () => {
            const v = views[getActiveTab()]; v.scale = Math.max(0.25, v.scale / 1.2); updateViewBox();
        });
        dom.bindClick('btn-reset-view', resetView);
        return true;
    }
    api.viewport = Object.freeze({ bindNavigation });
})(window);
