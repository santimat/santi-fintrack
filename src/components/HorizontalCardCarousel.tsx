"use client";

import {
  Children,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface HorizontalCardCarouselProps {
  children: ReactNode;
  /**
   * "wide": 1 card en móvil, 2 en tablet, 3 en desktop (ej. Balance por medio de pago).
   * "compact": 2 cards en móvil/tablet, 3 en desktop (ej. Medios de pago en Gastos/Ingresos, Etiquetas, Categorías).
   */
  variant?: "wide" | "compact";
  ariaLabel?: string;
}

export function HorizontalCardCarousel({
  children,
  variant = "compact",
  ariaLabel,
}: HorizontalCardCarouselProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const items = Children.toArray(children);
  const count = items.length;

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(maxScroll - el.scrollLeft > 4);
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    updateScrollState();

    const onScroll = () => updateScrollState();
    el.addEventListener("scroll", onScroll, { passive: true });

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => updateScrollState())
        : null;
    observer?.observe(el);

    return () => {
      el.removeEventListener("scroll", onScroll);
      observer?.disconnect();
    };
  }, [updateScrollState, count]);

  function scrollByDirection(direction: "left" | "right") {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(240, Math.round(el.clientWidth * 0.8));
    el.scrollBy({
      left: direction === "right" ? step : -step,
      behavior: "smooth",
    });
  }

  const itemWidthClass =
    variant === "wide"
      ? count <= 1
        ? "w-full sm:w-[calc((100%-0.875rem)/2)] lg:w-[calc((100%-1.75rem)/3)]"
        : "w-[86%] sm:w-[calc((100%-0.875rem)/2)] lg:w-[calc((100%-1.75rem)/3)]"
      : count <= 2
        ? "w-[calc((100%-0.625rem)/2)] sm:w-[calc((100%-0.75rem)/2)] lg:w-[calc((100%-1.5rem)/3)]"
        : "w-[46%] min-w-[164px] sm:w-[44%] sm:min-w-[200px] lg:w-[calc((100%-1.5rem)/3)] lg:min-w-0";

  return (
    <div className="relative group/carousel">
      <div
        ref={trackRef}
        role="region"
        aria-label={ariaLabel}
        className={`flex flex-nowrap overflow-x-auto snap-x snap-mandatory scroll-pl-3 scroll-smooth no-scrollbar -my-5 py-5 -mx-3 px-3 ${
          variant === "wide" ? "gap-3.5" : "gap-2.5 sm:gap-3"
        }`}
      >
        {items.map((child, idx) => (
          <div
            key={idx}
            className={`shrink-0 snap-start flex flex-col [&>*]:flex-1 ${itemWidthClass}`}
          >
            {child}
          </div>
        ))}
      </div>

      {/* Gradiente suave + botón Liquid Glass izquierdo */}
      {canScrollLeft ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-5 bottom-5 -left-3 w-3 sm:w-14 bg-gradient-to-r from-background via-background/70 to-transparent"
          />
          <button
            type="button"
            onClick={() => scrollByDirection("left")}
            aria-label="Desplazar hacia la izquierda"
            className="hidden sm:inline-flex glass-strong absolute left-1.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-full text-foreground hover:bg-surface active:scale-95 transition-all cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.3} />
          </button>
        </>
      ) : null}

      {/* Gradiente suave + botón Liquid Glass derecho */}
      {canScrollRight ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-5 bottom-5 -right-3 w-8 sm:w-16 bg-gradient-to-l from-background via-background/65 to-transparent"
          />
          <button
            type="button"
            onClick={() => scrollByDirection("right")}
            aria-label="Desplazar hacia la derecha"
            className="hidden sm:inline-flex glass-strong absolute right-1.5 top-1/2 -translate-y-1/2 z-10 h-8 w-8 items-center justify-center rounded-full text-foreground hover:bg-surface active:scale-95 transition-all cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2.3} />
          </button>
        </>
      ) : null}
    </div>
  );
}
