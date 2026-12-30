export type Point = [number, number];

const f = (n: number) => Math.round(n * 100) / 100;

/** A smooth curve through every point: Catmull-Rom written as cubic Béziers. */
export function smooth(p: Point[]) {
  if (!p.length) return "";
  let d = `M${f(p[0]![0])} ${f(p[0]![1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, e] = [p[i - 1] ?? p[i]!, p[i]!, p[i + 1]!, p[i + 2] ?? p[i + 1]!];
    d += ` C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}

export const straight = (p: Point[]) => p.map(([x, y], i) => `${i ? "L" : "M"}${f(x)} ${f(y)}`).join("");

/** Splits at missing values, so a gap in the data is a gap in the line. */
export function runs<T>(items: (T | null)[]): { at: number; items: T[] }[] {
  const out: { at: number; items: T[] }[] = [];
  items.forEach((item, i) => {
    if (item == null) return;
    const last = out.at(-1);
    if (last && last.at + last.items.length === i) last.items.push(item);
    else out.push({ at: i, items: [item] });
  });
  return out;
}

export const tickRing = (count: number, inner: number, outer: number, centre: number) =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2;
    const at = (r: number) => `${f(centre + r * Math.cos(a))} ${f(centre + r * Math.sin(a))}`;
    return `M${at(inner)}L${at(outer)}`;
  }).join("");
