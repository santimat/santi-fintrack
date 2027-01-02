"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

export interface SegmentedControlOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedControlOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  fullWidth?: boolean;
  size?: "xs" | "md";
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = false,
  size = "md",
  className = "",
}: SegmentedControlProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    const activeButton = buttonRefs.current[activeIndex];
    if (!container || !indicator || !activeButton) return;

    const updateIndicator = () => {
      const btn = buttonRefs.current[activeIndex];
      if (!btn || !indicator) return;
      indicator.style.transform = `translateX(${btn.offsetLeft}px)`;
      indicator.style.width = `${btn.offsetWidth}px`;
    };

    updateIndicator();

    if (container.dataset.indicatorReady !== "true") {
      container.dataset.indicatorReady = "true";
    }

    let rafId: number | null = null;
    if (indicator.dataset.animated !== "true") {
      rafId = window.requestAnimationFrame(() => {
        if (indicatorRef.current) {
          indicatorRef.current.dataset.animated = "true";
        }
      });
    }

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(updateIndicator)
        : null;
    if (observer) {
      observer.observe(container);
      for (const btn of buttonRefs.current) {
        if (btn) observer.observe(btn);
      }
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [activeIndex, options.length]);

  return (
    <div
      ref={containerRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`segmented-control ${fullWidth ? "segmented-control--full" : "max-w-full overflow-x-auto no-scrollbar"} ${size === "xs" ? "segmented-control--xs" : ""} ${className}`.trim()}
    >
      <span
        ref={indicatorRef}
        aria-hidden="true"
        className="segmented-indicator"
      />
      {options.map((opt, index) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            data-active={active ? "true" : "false"}
            onClick={() => onChange(opt.value)}
            className={`segmented-btn ${!fullWidth ? "shrink-0" : ""} ${opt.icon || fullWidth ? "inline-flex items-center justify-center gap-1" : ""}`.trim()}
          >
            {opt.icon}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
