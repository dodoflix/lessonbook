/** Pure decisions behind sheet gestures, the on-screen keyboard inset and the Money count-up (kept apart so they can be tested without a DOM). */

/** Close a dragged sheet when it was pulled far enough, or flicked down fast enough after a short pull. */
export function shouldCloseSwipe(dy: number, ms: number, height: number): boolean {
  if (dy <= 0) return false;
  const far = Math.min(120, height * 0.3);
  const flick = dy >= 40 && dy / Math.max(ms, 1) >= 0.5; // px per ms
  return dy >= far || flick;
}

/** Height the keyboard covers: the layout viewport minus the visual viewport (and how far it is scrolled). 0 when the browser resized the layout itself. */
export function keyboardInset(layoutHeight: number, vv: { height: number; offsetTop: number }): number {
  return Math.max(0, Math.round(layoutHeight - vv.height - vv.offsetTop));
}

/** Count-up value at progress p (0..1): exponential ease-out from `from` to `to`, whole cents. */
export function countAt(from: number, to: number, p: number): number {
  if (p >= 1) return to;
  const eased = 1 - 2 ** (-10 * Math.max(0, p));
  return Math.round(from + (to - from) * eased);
}
