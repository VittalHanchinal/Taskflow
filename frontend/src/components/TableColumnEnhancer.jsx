import { useEffect } from 'react';

const MIN_COL_WIDTH = 64;
const MIN_ROW_HEIGHT = 36;

function updateScrollShadows(wrapper) {
  const maxScroll = wrapper.scrollWidth - wrapper.clientWidth;
  if (maxScroll <= 2) {
    wrapper.classList.remove('can-scroll-left', 'can-scroll-right');
    return;
  }
  wrapper.classList.toggle('can-scroll-left', wrapper.scrollLeft > 4);
  wrapper.classList.toggle('can-scroll-right', wrapper.scrollLeft < maxScroll - 4);
}

function attachResizeHandles(table) {
  const headerRow = table.tHead?.rows?.[0];
  if (!headerRow) return;

  const ths = Array.from(headerRow.cells);
  ths.forEach((th, index) => {
    if (th.querySelector(':scope > .col-resize-handle')) return;

    th.classList.add('resizable-th');
    const handle = document.createElement('span');
    handle.className = 'col-resize-handle';
    handle.setAttribute('data-col-index', String(index));
    handle.setAttribute('title', 'Drag to resize column (double-click to reset)');
    handle.setAttribute('aria-hidden', 'true');

    handle.addEventListener('click', (e) => e.stopPropagation());

    handle.addEventListener('dblclick', (e) => {
      e.preventDefault();
      e.stopPropagation();
      // Reset table back to natural auto widths
      table.style.tableLayout = '';
      table.style.width = '';
      table.style.minWidth = '';
      table.removeAttribute('data-resized');
      Array.from(headerRow.cells).forEach((cell) => {
        cell.style.width = '';
        cell.style.minWidth = '';
      });
      const wrapper = table.closest('.table-wrapper');
      if (wrapper) updateScrollShadows(wrapper);
    });

    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const allThs = Array.from(headerRow.cells);
      const startWidths = allThs.map((cell) => Math.max(MIN_COL_WIDTH, Math.round(cell.getBoundingClientRect().width)));

      // Lock pixel widths once before switching to fixed layout so other columns never collapse
      if (!table.hasAttribute('data-resized')) {
        allThs.forEach((cell, i) => {
          cell.style.width = `${startWidths[i]}px`;
          cell.style.minWidth = `${MIN_COL_WIDTH}px`;
        });
        table.style.tableLayout = 'fixed';
        table.setAttribute('data-resized', '1');
      }

      const startTableWidth = startWidths.reduce((sum, w) => sum + w, 0);
      const startX = e.clientX;
      const startColWidth = startWidths[index];
      const wrapper = table.closest('.table-wrapper');

      table.style.width = `${startTableWidth}px`;
      table.style.minWidth = '100%';
      handle.classList.add('active');
      document.body.classList.add('is-resizing-column');

      const onMove = (moveEvent) => {
        const delta = moveEvent.clientX - startX;
        const nextWidth = Math.max(MIN_COL_WIDTH, Math.round(startColWidth + delta));
        const widthDiff = nextWidth - startColWidth;
        th.style.width = `${nextWidth}px`;
        table.style.width = `${startTableWidth + widthDiff}px`;
        if (wrapper) updateScrollShadows(wrapper);
      };

      const onUp = () => {
        handle.classList.remove('active');
        document.body.classList.remove('is-resizing-column');
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        if (wrapper) updateScrollShadows(wrapper);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    th.appendChild(handle);
  });
}

function attachRowResizeHandles(table) {
  const bodies = Array.from(table.tBodies || []);
  bodies.forEach((tbody) => {
    Array.from(tbody.rows).forEach((row) => {
      const cells = Array.from(row.cells);
      if (!cells.length) return;
      // Skip empty-state / message rows spanning multiple columns
      if (cells.length === 1 && cells[0].colSpan > 1) return;

      cells.forEach((td) => {
        if (td.querySelector(':scope > .row-resize-handle')) return;

        td.classList.add('resizable-td');
        const handle = document.createElement('span');
        handle.className = 'row-resize-handle';
        handle.setAttribute('title', 'Drag to resize row height (double-click to reset)');
        handle.setAttribute('aria-hidden', 'true');

        handle.addEventListener('click', (e) => e.stopPropagation());

        handle.addEventListener('dblclick', (e) => {
          e.preventDefault();
          e.stopPropagation();
          row.style.height = '';
          Array.from(row.cells).forEach((c) => {
            c.style.height = '';
          });
          const wrapper = table.closest('.table-wrapper');
          if (wrapper) updateScrollShadows(wrapper);
        });

        handle.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();

          const startY = e.clientY;
          const startHeight = Math.max(MIN_ROW_HEIGHT, Math.round(row.getBoundingClientRect().height));
          const rowCells = Array.from(row.cells);
          const wrapper = table.closest('.table-wrapper');

          row.classList.add('is-resizing-row-active');
          document.body.classList.add('is-resizing-row');

          const onMove = (moveEvent) => {
            const delta = moveEvent.clientY - startY;
            const nextHeight = Math.max(MIN_ROW_HEIGHT, Math.round(startHeight + delta));
            row.style.height = `${nextHeight}px`;
            rowCells.forEach((c) => {
              c.style.height = `${nextHeight}px`;
            });
            if (wrapper) updateScrollShadows(wrapper);
          };

          const onUp = () => {
            row.classList.remove('is-resizing-row-active');
            document.body.classList.remove('is-resizing-row');
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
            if (wrapper) updateScrollShadows(wrapper);
          };

          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
          window.addEventListener('pointercancel', onUp);
        });

        td.appendChild(handle);
      });
    });
  });
}

export function TableColumnEnhancer() {
  useEffect(() => {
    const boundWrappers = new WeakSet();
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
        for (const entry of entries) {
          const wrapper = entry.target.closest?.('.table-wrapper') || entry.target;
          if (wrapper?.classList?.contains('table-wrapper')) {
            updateScrollShadows(wrapper);
          }
        }
      })
      : null;

    let rafId = null;

    const enhanceAll = () => {
      const tables = document.querySelectorAll('.app-shell table.data-table');
      tables.forEach((table) => {
        attachResizeHandles(table);
        attachRowResizeHandles(table);
        const wrapper = table.closest('.table-wrapper');
        if (wrapper) {
          if (!boundWrappers.has(wrapper)) {
            boundWrappers.add(wrapper);
            wrapper.addEventListener('scroll', () => updateScrollShadows(wrapper), { passive: true });
            resizeObserver?.observe(wrapper);
            resizeObserver?.observe(table);
          }
          updateScrollShadows(wrapper);
        }
      });
    };

    const scheduleEnhance = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        enhanceAll();
      });
    };

    enhanceAll();

    const root = document.querySelector('.app-shell') || document.body;
    const observer = new MutationObserver(scheduleEnhance);
    observer.observe(root, { childList: true, subtree: true });

    window.addEventListener('resize', scheduleEnhance);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', scheduleEnhance);
      document.body.classList.remove('is-resizing-column');
      document.body.classList.remove('is-resizing-row');
    };
  }, []);

  return null;
}
