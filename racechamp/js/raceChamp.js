// Browser helpers for RaceChampWeb: chart sizing, clipboard, spreadsheet-style grids and panel splitters.
window.raceChamp = (() => {
    /** Tab-separated text of a .data-grid table, header included, skipping .no-copy rows and cells. */
    const gridText = grid =>
        [...grid.querySelectorAll('tr:not(.no-copy)')]
            .map(row => [...row.cells]
                .filter(cell => !cell.classList.contains('no-copy'))
                .map(cell => (cell.querySelector('input, select')?.value ?? cell.textContent).trim())
                .join('\t'))
            .join('\n');

    const hasTextSelection = () => {
        const active = document.activeElement;
        if (active?.tagName === 'INPUT' && active.selectionStart !== active.selectionEnd) return true;
        return window.getSelection().toString().length > 0;
    };

    // Grids: Enter / Arrow Down and Arrow Up move to the same column in the next / previous row, like Excel.
    document.addEventListener('keydown', e => {
        const input = e.target;
        if (input.tagName !== 'INPUT' || !input.closest('.data-grid')) return;
        const step = e.key === 'ArrowDown' || e.key === 'Enter' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
        if (step === 0) return;
        const cell = input.closest('td');
        const row = cell.parentElement;
        const rows = [...row.parentElement.rows];
        const target = rows[rows.indexOf(row) + step]?.cells[cell.cellIndex]?.querySelector('input');
        if (!target) return;
        e.preventDefault();
        target.focus();
        target.select();
    });

    // Grids: Ctrl+C with nothing selected copies the whole table, ready to paste into Excel.
    document.addEventListener('copy', e => {
        const grid = document.activeElement?.closest?.('.data-grid');
        if (!grid || hasTextSelection()) return;
        e.clipboardData.setData('text/plain', gridText(grid));
        e.preventDefault();
    });

    // Splitters: dragging a .splitter resizes the panel just above it.
    document.addEventListener('pointerdown', e => {
        const splitter = e.target.closest?.('.splitter');
        if (!splitter) return;
        const panel = splitter.previousElementSibling;
        const startY = e.clientY;
        const startHeight = panel.getBoundingClientRect().height;
        // HARDCODE: smallest panel height while dragging, in pixels
        const move = m => {
            panel.style.maxHeight = 'none';
            panel.style.height = `${Math.max(60, startHeight + m.clientY - startY)}px`;
        };
        const stop = () => {
            splitter.removeEventListener('pointermove', move);
            splitter.removeEventListener('pointerup', stop);
        };
        splitter.setPointerCapture(e.pointerId);
        splitter.addEventListener('pointermove', move);
        splitter.addEventListener('pointerup', stop);
        e.preventDefault();
    });

    return {
        /** Copies a .data-grid table to the clipboard as tab-separated text. */
        copyGrid: grid => navigator.clipboard.writeText(gridText(grid)),

        /**
         * Sends text pasted anywhere in a grid to .NET when it holds more than one cell (tabs or line breaks);
         * a single value still pastes into the cell as usual.
         */
        handleGridPaste: (grid, dotNetRef, method) => grid.addEventListener('paste', e => {
            const text = e.clipboardData.getData('text/plain');
            if (!/[\t\r\n]/.test(text.trim())) return;
            e.preventDefault();
            dotNetRef.invokeMethodAsync(method, text);
        }),

        /** Moves keyboard focus to an element, so a following Ctrl+V pastes into it. */
        focus: element => element.focus(),

        /** Clipboard text ('' if empty), or null if the browser refuses access, which needs no permission for Ctrl+V. */
        readClipboardText: async () => {
            try {
                return await navigator.clipboard.readText();
            } catch {
                return null;
            }
        },

        /** Reports an element's content size to .NET now and whenever it changes. */
        observeSize: (element, dotNetRef, method) => {
            // A failed call means the .NET side is gone (e.g. the component was removed), so stop reporting.
            const observer = new ResizeObserver(entries => {
                const { width, height } = entries[0].contentRect;
                dotNetRef.invokeMethodAsync(method, width, height).catch(() => observer.disconnect());
            });
            observer.observe(element);
            element.raceChampSizeObserver = observer;
        },

        /** Stops the reports started by observeSize. */
        unobserveSize: element => element?.raceChampSizeObserver?.disconnect()
    };
})();
