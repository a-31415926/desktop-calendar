// Try full detail first. A short warning alone does not imply a crowded panel.
export function fitWeatherPanel(panel: HTMLElement) {
  if (!panel.clientHeight) return;
  for (const mode of ['roomy', 'normal', 'compact', 'minimal']) {
    panel.dataset.fit = mode;
    if (panel.scrollHeight <= panel.clientHeight) break;
  }
}
