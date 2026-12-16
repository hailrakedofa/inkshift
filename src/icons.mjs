const shapes = {
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.1"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2.5-3 2-3 4m0 3.5v.1"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  edit: '<path d="m4 15-1 6 6-1L21 8l-5-5zM13 6l5 5M4 15l5 5"/>',
  save: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4q0 1 1 1h14q1 0 1-1v-4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  cross: '<path d="m6 6 12 12M18 6 6 18"/>',
  search: '<circle cx="10" cy="10" r="6.75"/><path d="m15.5 15.5 5 5"/>',
  swap: '<path d="M4 8h16l-4-4m4 12H4l4 4"/>',
  file: '<path d="M4 5a1 1 0 0 1 1-1h8l6 6v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM12 4v7h7"/>',
  lock: '<rect x="4.5" y="10" width="15" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  route: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><path d="M6 7v10m0-5c6 0 12-1 12-7m-3 3 3-3 3 3"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  eye: '<path d="M2 12q10-15 20 0-10 15-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  warning: '<path d="M12 4 2 20h20zM12 10v4m0 3v.05"/>',
  filter: '<path d="M4 5h16M7 12h10m-7 7h4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  hash: '<path d="M10 3 6 21M18 3l-4 18M4 9h17M3 15h17"/>',
  diff: '<path d="M4 6h11m-4-4 4 4-4 4M20 18H9m4-4-4 4 4 4"/>'
};
export function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`;
}
