// The six power icons, drawn as SVG in one stroke style: 24 unit box, 1.6
// stroke, round caps and joins, currentColor so the tape decides the ink.
// No emoji, no stock art.

const wrap = (body) =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  bomb: wrap(
    `<circle cx="9" cy="15.4" r="5.9"/><path d="M13.4 11.2 16 8.6"/><path d="M16 8.6c.7-1.1 1.9-.7 2.1-2"/><path d="M20.6 4.2 18.8 6"/><path d="M21.6 7.2l-1.9-.3"/><path d="M18 2.6l.2 1.9"/><path d="M6 12.8a2.6 2.6 0 0 1 1.8-1.6"/>`
  ),
  steal: wrap(
    `<rect x="2.8" y="2.8" width="8.4" height="8.4" rx="1.2"/><rect x="12.8" y="12.8" width="8.4" height="8.4" rx="1.2"/><path d="M7 14.2V18a1.4 1.4 0 0 0 1.4 1.4h2.2"/><path d="M17 9.8V6a1.4 1.4 0 0 0-1.4-1.4h-2.2"/><path d="M15.6 12.8 12.8 15.6"/><path d="M8.4 11.2 11.2 8.4"/>`
  ),
  twin: wrap(
    `<rect x="2.8" y="2.8" width="9" height="9" rx="1.2"/><rect x="12.2" y="12.2" width="9" height="9" rx="1.2"/><path d="M16.7 13.9v5.6"/><path d="M13.9 16.7h5.6"/><path d="M12 7.6h4v3.4"/>`
  ),
  freeze: wrap(
    `<path d="M12 2.6v18.8"/><path d="M3.9 7.3 20.1 16.7"/><path d="M20.1 7.3 3.9 16.7"/><path d="M9.2 4.6 12 6.9l2.8-2.3"/><path d="M9.2 19.4 12 17.1l2.8 2.3"/><path d="M4.2 10.8 7.8 11.6 6.8 15.2"/><path d="M19.8 13.2 16.2 12.4l1 3.6"/>`
  ),
  swap: wrap(
    `<path d="M3.4 8.2h13.2"/><path d="M13.4 4.6 17 8.2l-3.6 3.6"/><path d="M20.6 15.8H7.4"/><path d="M10.6 12.2 7 15.8l3.6 3.6"/>`
  ),
  peek: wrap(
    `<path d="M2.6 12c2.6-4.2 5.8-6.2 9.4-6.2S18.8 7.8 21.4 12c-2.6 4.2-5.8 6.2-9.4 6.2S5.2 16.2 2.6 12Z"/><circle cx="12" cy="12" r="2.9"/><path d="M12 2.2v1.6"/>`
  ),
  blast: wrap(
    `<circle cx="7.4" cy="16" r="4.4"/><circle cx="16.8" cy="8" r="4.2"/><path d="M10.6 13.2 12.6 11"/><path d="M19.6 3.4 21 2"/><path d="M21.6 6.2l-1.8-.2"/><path d="M4.2 10.6 2.4 10.4"/>`
  ),
  silence: wrap(
    `<rect x="2.8" y="2.8" width="18.4" height="18.4" rx="2.4"/><circle cx="8.4" cy="8.4" r="1"/><circle cx="15.6" cy="15.6" r="1"/><circle cx="12" cy="12" r="1"/><path d="M4.6 19.4 19.4 4.6"/>`
  ),
};

export const SIDE_ICONS = {
  1: `<svg class="mark mark--x" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><path d="M26 26 74 74"/><path d="M74 26 26 74"/></svg>`,
  2: `<svg class="mark mark--o" viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"><circle cx="50" cy="50" r="24.5"/></svg>`,
};
