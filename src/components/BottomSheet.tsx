"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

const EXIT_DURATION_MS = 230;
const MOBILE_MAX_WIDTH = 640;
const DRAG_START_THRESHOLD_PX = 8;
const DISMISS_DISTANCE_PX = 95;
const DISMISS_FLICK_DISTANCE_PX = 45;
const DISMISS_FLICK_VELOCITY_PX_MS = 0.45;

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  disabled?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  description,
  disabled = false,
  footer,
  children,
}: BottomSheetProps) {
  const titleId = useId();
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [rendered, setRendered] = useState(open);
  const [hasEntered, setHasEntered] = useState(false);
  const [dismissedBySwipe, setDismissedBySwipe] = useState(false);

  const touchStateRef = useRef<{
    active: boolean;
    startedInHandle: boolean;
    dragging: boolean;
    startX: number;
    startY: number;
    startTime: number;
    currentY: number;
  }>({
    active: false,
    startedInHandle: false,
    dragging: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    currentY: 0,
  });

  if (open && !rendered) {
    setRendered(true);
    setHasEntered(false);
    setDismissedBySwipe(false);
  }

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => {
      setRendered(false);
      setHasEntered(false);
      setDismissedBySwipe(false);
    }, EXIT_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !disabled) {
        onClose();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, disabled, onClose]);

  const finishSwipe = useCallback(() => {
    const state = touchStateRef.current;
    if (!state.active) return;

    const wasDragging = state.dragging;
    const deltaY = state.currentY;
    const elapsedMs = Math.max(1, performance.now() - state.startTime);
    const velocity = deltaY / elapsedMs;

    state.active = false;
    state.dragging = false;
    state.currentY = 0;

    if (!wasDragging) return;

    const sheetEl = sheetRef.current;
    const backdropEl = backdropRef.current;

    const shouldClose =
      !disabled &&
      (deltaY >= DISMISS_DISTANCE_PX ||
        (deltaY >= DISMISS_FLICK_DISTANCE_PX &&
          velocity >= DISMISS_FLICK_VELOCITY_PX_MS));

    if (shouldClose) {
      if (sheetEl) {
        sheetEl.style.transition = `transform ${EXIT_DURATION_MS}ms cubic-bezier(0.4, 0, 1, 1)`;
        sheetEl.style.transform = "translate3d(0, 100%, 0)";
      }
      if (backdropEl) {
        backdropEl.style.transition = `opacity ${EXIT_DURATION_MS}ms ease-in`;
        backdropEl.style.opacity = "0";
        backdropEl.style.pointerEvents = "none";
      }
      setDismissedBySwipe(true);
      onClose();
    } else {
      if (sheetEl) {
        sheetEl.style.animation = "";
        sheetEl.style.transition =
          "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
        sheetEl.style.transform = "translate3d(0, 0, 0)";
      }
      if (backdropEl) {
        backdropEl.style.animation = "";
        backdropEl.style.transition = "opacity 220ms ease-out";
        backdropEl.style.opacity = "1";
      }
    }
  }, [disabled, onClose]);

  useEffect(() => {
    if (!rendered || !open) return;
    const sheetEl = sheetRef.current;
    const backdropEl = backdropRef.current;
    if (!sheetEl) return;

    sheetEl.style.animation = "";
    sheetEl.style.transition = "";
    sheetEl.style.transform = "";
    if (backdropEl) {
      backdropEl.style.animation = "";
      backdropEl.style.transition = "";
      backdropEl.style.opacity = "";
      backdropEl.style.pointerEvents = "";
    }

    function onTouchStart(e: TouchEvent) {
      if (disabled || e.touches.length !== 1) return;
      if (window.innerWidth >= MOBILE_MAX_WIDTH) return;

      const touch = e.touches[0];
      const target = e.target as Node | null;
      const startedInHandle = Boolean(
        handleRef.current && target && handleRef.current.contains(target)
      );

      if (!startedInHandle && scrollRef.current && scrollRef.current.scrollTop > 0) {
        touchStateRef.current.active = false;
        return;
      }

      touchStateRef.current = {
        active: true,
        startedInHandle,
        dragging: false,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: performance.now(),
        currentY: 0,
      };
    }

    function onTouchMove(e: TouchEvent) {
      const state = touchStateRef.current;
      if (!state.active || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const deltaX = touch.clientX - state.startX;
      const deltaY = touch.clientY - state.startY;

      if (!state.dragging) {
        if (deltaY < 0 || Math.abs(deltaX) > Math.abs(deltaY)) {
          if (!state.startedInHandle) {
            state.active = false;
          }
          return;
        }

        if (deltaY < DRAG_START_THRESHOLD_PX) return;

        if (!state.startedInHandle && scrollRef.current && scrollRef.current.scrollTop > 0) {
          state.active = false;
          return;
        }

        state.dragging = true;
        setHasEntered(true);
        if (sheetEl) {
          sheetEl.style.animation = "none";
          sheetEl.style.transition = "none";
        }
        if (backdropEl) {
          backdropEl.style.animation = "none";
          backdropEl.style.transition = "none";
        }
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const nextY = Math.max(0, deltaY);
      state.currentY = nextY;

      if (sheetEl) {
        sheetEl.style.transform = `translate3d(0, ${nextY}px, 0)`;
      }
      if (backdropEl) {
        backdropEl.style.opacity = String(Math.max(0.2, 1 - nextY / 360));
      }
    }

    function onTouchEnd() {
      finishSwipe();
    }

    sheetEl.addEventListener("touchstart", onTouchStart, { passive: true });
    sheetEl.addEventListener("touchmove", onTouchMove, { passive: false });
    sheetEl.addEventListener("touchend", onTouchEnd, { passive: true });
    sheetEl.addEventListener("touchcancel", onTouchEnd, { passive: true });

    return () => {
      sheetEl.removeEventListener("touchstart", onTouchStart);
      sheetEl.removeEventListener("touchmove", onTouchMove);
      sheetEl.removeEventListener("touchend", onTouchEnd);
      sheetEl.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [rendered, open, disabled, finishSwipe]);

  if (!rendered || typeof document === "undefined") return null;

  const isClosing = !open;

  const backdropAnimationClass = isClosing
    ? dismissedBySwipe
      ? "pointer-events-none"
      : "animate-backdrop-fade-out pointer-events-none"
    : hasEntered
      ? ""
      : "animate-backdrop-fade";

  const sheetAnimationClass = isClosing
    ? dismissedBySwipe
      ? ""
      : "animate-sheet-modal-out"
    : hasEntered
      ? ""
      : "animate-sheet-modal";

  return createPortal(
    <div
      ref={backdropRef}
      className={`${backdropAnimationClass} fixed inset-0 z-[60] flex items-end sm:items-center justify-center glass-scrim sm:p-4`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !disabled && !isClosing) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget && open) {
            setHasEntered(true);
          }
        }}
        className={`${sheetAnimationClass} glass-dialog w-full sm:max-w-[460px] rounded-t-[32px] sm:rounded-[var(--radius-xl)] max-h-[calc(100dvh-var(--pwa-top-inset)-1.5rem)] sm:max-h-[calc(100dvh-2rem)] flex flex-col overflow-hidden will-change-transform`}
      >
        {/* Zona superior fija y arrastrable (handle + header) */}
        <div
          ref={handleRef}
          className="shrink-0 touch-none sm:touch-auto px-5 sm:px-[22px] pt-2.5 sm:pt-[22px] pb-3"
        >
          <div className="sm:hidden flex justify-center pb-3" aria-hidden="true">
            <span className="h-1 w-[38px] rounded-full bg-muted/30" />
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id={titleId}
                className="text-[18px] font-bold tracking-[-0.02em] leading-[1.2] text-foreground"
              >
                {title}
              </h2>
              {description ? (
                <p className="text-[12px] sm:text-[13px] text-muted mt-1 leading-snug">
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={disabled || isClosing}
              aria-label="Cerrar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-glass-subtle text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-[15px] w-[15px]" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Cuerpo scrolleable contenido dentro de los bordes redondeados del modal */}
        <div
          ref={scrollRef}
          className={`flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-5 sm:px-[22px] pt-1 ${
            footer
              ? "pb-4"
              : "pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pb-[22px]"
          }`}
        >
          {children}
        </div>

        {/* Footer fijo en la parte inferior del modal (siempre visible) */}
        {footer ? (
          <div className="shrink-0 border-t border-[var(--glass-divider)] px-5 sm:px-[22px] pt-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] sm:pb-[18px]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
