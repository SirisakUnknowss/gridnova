/** Brief message at the bottom of the screen. Styled by `.toast` in main.css. */
export function toast(msg: string, durationMs = 2500): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), durationMs);
}
