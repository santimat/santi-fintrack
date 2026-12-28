"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";

const EXIT_DURATION_MS = 230;

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  disabled?: boolean;
  children: React.ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  description,
  disabled = false,
  children,
}: BottomSheetProps) {
  const titleId = useId();
  const [rendered, setRendered] = useState(open);

  if (open && !rendered) {
    setRendered(true);
  }

  useEffect(() => {
    if (open || !rendered) return;
    const timer = window.setTimeout(() => setRendered(false), EXIT_DURATION_MS);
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

  if (!rendered) return null;

  const isClosing = !open;

  return (
    <div
      className={`${
        isClosing
          ? "animate-backdrop-fade-out pointer-events-none"
          : "animate-backdrop-fade"
      } fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] sm:p-4`}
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
        className={`${
          isClosing ? "animate-sheet-modal-out" : "animate-sheet-modal"
        } w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-surface border border-border px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] sm:pt-5 sm:pb-6 shadow-2xl max-h-[calc(100dvh-env(safe-area-inset-top)-1.5rem)] overflow-y-auto`}
      >
        {/* Handle visual móvil */}
        <div className="sm:hidden flex justify-center pb-3" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id={titleId}
              className="text-lg font-bold tracking-tight text-foreground"
            >
              {title}
            </h2>
            {description ? (
              <p className="text-xs text-muted mt-0.5">{description}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={disabled || isClosing}
            aria-label="Cerrar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}
