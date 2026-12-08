export type PaginationItem = number | "ellipsis";

/**
 * Build a compact page list with ellipsis for large page counts.
 * Always includes first/last pages and a window around the current page.
 */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
  options?: { siblings?: number; boundaries?: number }
): PaginationItem[] {
  const siblings = options?.siblings ?? 1;
  const boundaries = options?.boundaries ?? 1;

  if (totalPages <= 1) return [];

  const pages = new Set<number>();

  for (let i = 1; i <= Math.min(boundaries, totalPages); i++) {
    pages.add(i);
  }
  for (
    let i = Math.max(1, totalPages - boundaries + 1);
    i <= totalPages;
    i++
  ) {
    pages.add(i);
  }
  for (
    let i = currentPage - siblings;
    i <= currentPage + siblings;
    i++
  ) {
    if (i >= 1 && i <= totalPages) pages.add(i);
  }

  const sorted = [...pages].sort((a, b) => a - b);
  const items: PaginationItem[] = [];
  let prev = 0;

  for (const page of sorted) {
    if (prev && page - prev > 1) items.push("ellipsis");
    items.push(page);
    prev = page;
  }

  return items;
}

export function clampListingPage(page: number, totalPages: number): number {
  const maxPage = Math.max(1, totalPages);
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(page, maxPage);
}