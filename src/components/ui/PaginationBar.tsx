"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationBarProps {
  /** Current page (1-indexed). */
  page: number;
  /** Total number of items before pagination. */
  totalItems: number;
  /** Maximum items per page. Defaults to 20. */
  pageSize?: number;
  /** Called with the next 1-indexed page number. */
  onPageChange: (nextPage: number) => void;
  /** Plural label for the paginated items. Defaults to "movimientos". */
  itemLabel?: string;
  /** Optional extra classes for the wrapper element. */
  className?: string;
}

type PageToken = number | "ellipsis";

function buildPageTokens(current: number, total: number): PageToken[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  if (current <= 4) {
    return [1, 2, 3, 4, 5, "ellipsis", total];
  }
  if (current >= total - 3) {
    return [1, "ellipsis", total - 4, total - 3, total - 2, total - 1, total];
  }
  return [1, "ellipsis", current - 1, current, current + 1, "ellipsis", total];
}

export function PaginationBar({
  page,
  totalItems,
  pageSize = 20,
  onPageChange,
  itemLabel = "movimientos",
  className = "",
}: PaginationBarProps) {
  if (totalItems <= pageSize) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);
  const tokens = buildPageTokens(safePage, totalPages);

  const canPrev = safePage > 1;
  const canNext = safePage < totalPages;

  return (
    <nav
      aria-label="Paginación"
      className={`flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[var(--radius-lg)] border border-glass-border bg-glass-strong backdrop-blur-[16px] backdrop-saturate-[165%] shadow-[var(--glass-shadow-sm),0_0_0_1px_var(--glass-ring),inset_0_1px_0_var(--glass-inset)] ${className}`.trim()}
    >
      <p className="text-[11.5px] sm:text-[12px] text-muted tabular-nums">
        Mostrando{" "}
        <span className="font-mono font-semibold text-foreground">
          {start}–{end}
        </span>{" "}
        de{" "}
        <span className="font-mono font-semibold text-foreground">
          {totalItems}
        </span>{" "}
        {itemLabel}
      </p>

      <div className="flex items-center gap-1.5 ml-auto">
        <button
          type="button"
          onClick={() => onPageChange(safePage - 1)}
          disabled={!canPrev}
          aria-label="Página anterior"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-glass-border bg-surface text-foreground shadow-[inset_0_1px_0_var(--glass-inset)] transition-all hover:bg-pill active:scale-95 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={2.2} />
        </button>

        {/* Mobile compact indicator */}
        <span className="sm:hidden px-2 text-[11.5px] font-semibold text-foreground tabular-nums whitespace-nowrap">
          Página {safePage} de {totalPages}
        </span>

        {/* Desktop page numbers */}
        <div className="hidden sm:flex items-center gap-1">
          {tokens.map((token, idx) =>
            token === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                aria-hidden="true"
                className="inline-flex h-8 w-6 items-center justify-center text-[12px] text-muted select-none"
              >
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                onClick={() => onPageChange(token)}
                aria-label={`Página ${token}`}
                aria-current={token === safePage ? "page" : undefined}
                className={`inline-flex h-8 min-w-8 px-2 items-center justify-center rounded-full font-mono text-[12px] font-semibold tabular-nums transition-all cursor-pointer active:scale-95 ${
                  token === safePage
                    ? "bg-foreground text-background shadow-[0_2px_8px_rgba(74,62,54,0.16),inset_0_1px_0_rgba(255,255,255,0.22)]"
                    : "text-muted hover:text-foreground hover:bg-pill"
                }`}
              >
                {token}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(safePage + 1)}
          disabled={!canNext}
          aria-label="Página siguiente"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-glass-border bg-surface text-foreground shadow-[inset_0_1px_0_var(--glass-inset)] transition-all hover:bg-pill active:scale-95 disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" strokeWidth={2.2} />
        </button>
      </div>
    </nav>
  );
}
