/** Which member figures a group avatar shows, per size and animation step (pure; the component only draws it). */
export interface FaceMember {
  avatar?: string | null;
  seed: string;
  color?: number;
  name: string;
}

/** Below this the row is two static figures: three would be specks. */
const SMALL = 36;
/** The "+N" badge needs room. */
const BADGE = 56;

export const faceLimit = (size: number) => (size < SMALL ? 2 : 3);
export const showsBadge = (size: number) => size >= BADGE;
export const canCycle = (size: number, count: number) => size >= SMALL && count > faceLimit(size);

export interface RowItem<T> {
  /** Absolute position in the endless row: stable while the figure rides along, so it can animate between slots. */
  key: number;
  /** -1 = the figure leaving on the left; 0..count-1 = visible slots. */
  slot: number;
  member: T;
}

/**
 * The row at `step`: a window of `count` members over the circular member list, advancing one member per step,
 * so over a lap every member passes through every slot. While cycling, the figure that just left stays one step (slot -1) to animate out.
 * `hidden` = members outside the row right now.
 */
export function rowAt<T>(members: readonly T[], size: number, step: number): { items: RowItem<T>[]; count: number; hidden: number; cycling: boolean } {
  const n = members.length;
  const count = Math.min(n, faceLimit(size));
  const cycling = canCycle(size, n);
  const s = cycling ? step : 0;
  const items: RowItem<T>[] = [];
  for (let slot = cycling && s > 0 ? -1 : 0; slot < count; slot++) {
    const key = s + slot;
    items.push({ key, slot, member: members[((key % n) + n) % n] });
  }
  return { items, count, hidden: n - count, cycling };
}

/** Stable per-group hash so lists of groups don't pulse in sync, yet frames stay reproducible. */
export function phase(seed: string): { period: number; delay: number } {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h >>>= 0;
  const period = 2500 + (h % 1000);
  return { period, delay: 600 + ((h >>> 8) % period) };
}

/** [centre x, width, drop, z] as fractions of the square, left to right. Heads fill a figure's middle 40%, shoulders the middle 60%: neighbours overlap shoulders only. */
const ROW: Record<number, [number, number, number, number][]> = {
  1: [[0.5, 0.92, 0, 1]],
  2: [[0.29, 0.8, 0.02, 1], [0.71, 0.8, 0, 2]],
  3: [[0.24, 0.56, 0.05, 1], [0.5, 0.66, 0, 3], [0.76, 0.56, 0.05, 2]],
};

/** Side length (px) every figure of a `count`-row is drawn at; slots shrink it with `scale`. */
export const figureBase = (count: number, size: number) => Math.max(...ROW[count].map((r) => r[1])) * size;

/** Where the figure in `slot` stands in a `size` square (bottom-aligned; `drop` pushes shorter figures past the edge). Slot -1 / `count` = just off the left / right edge, where figures leave and enter. */
export function figureBox(count: number, slot: number, size: number) {
  const row = ROW[count];
  const [cx, w, drop, z] = slot < 0 ? [row[0][0] - 0.4, row[0][1], row[0][2], 0] : slot >= count ? [row[count - 1][0] + 0.4, row[count - 1][1], row[count - 1][2], 0] : row[slot];
  return { left: (cx - w / 2) * size, top: (1 - w + drop) * size, width: w * size, scale: w / Math.max(...row.map((r) => r[1])), z };
}
