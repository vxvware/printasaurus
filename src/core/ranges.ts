export function parseRange(text: string, count: number): number[] {
  if (!text.trim()) return Array.from({ length: count }, (_, i) => i);
  const pages = new Set<number>();
  for (const part of text.split(",")) {
    const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!match)
      throw new Error("Use page numbers or ranges, such as 1-8, 12, 15-20.");
    const start = Number(match[1]),
      end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end > count || start > end)
      throw new Error(
        `Choose pages between 1 and ${count}, with each range in ascending order.`,
      );
    for (let n = start; n <= end; n++) pages.add(n - 1);
  }
  return [...pages];
}
