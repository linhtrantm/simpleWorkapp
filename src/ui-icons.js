// Bộ icon hệ thống dùng chung (SVG, lưới 24, nét 1.6, đầu tròn). Thay cho ký tự Unicode (✕, ▸, ⋮⋮...) để nét và căn chỉnh đồng nhất.
(function (root) {
  const P = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    chevronRight: '<path d="M9 6l6 6-6 6"/>',
    chevronLeft: '<path d="M15 6l-6 6 6 6"/>',
    grip: '<circle cx="9" cy="6" r="1.1"/><circle cx="15" cy="6" r="1.1"/><circle cx="9" cy="12" r="1.1"/><circle cx="15" cy="12" r="1.1"/><circle cx="9" cy="18" r="1.1"/><circle cx="15" cy="18" r="1.1"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>'
  };
  root.swUi = {
    svg: (name, cls) => `<svg class="${cls || 'ui-ic'}" viewBox="0 0 24 24" fill="${name === 'grip' || name === 'play' ? 'currentColor' : 'none'}" stroke="${name === 'grip' || name === 'play' ? 'none' : 'currentColor'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]}</svg>`
  };
})(this);
