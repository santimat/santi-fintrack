"use client";

import { useEffect, useState, type ReactNode } from "react";

interface MobilePopoverProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  panelClassName: string;
  children: ReactNode;
}

const EXIT_DURATION_MS = 200;

export function MobilePopover({
  open,
  onClose,
  ariaLabel,
  panelClassName,
  children,
}: MobilePopoverProps) {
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
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!rendered) return null;

  const isClosing = !open;

  return (
    <div
      className={`min-[960px]:hidden fixed inset-0 z-40 ${
        isClosing ? "pointer-events-none" : ""
      }`}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className={`absolute inset-0 glass-scrim ${
          isClosing ? "animate-backdrop-fade-out" : "animate-backdrop-fade"
        }`}
      />
      <div
        role="menu"
        aria-label={ariaLabel}
        className={`glass-popover absolute ${panelClassName} ${
          isClosing ? "animate-glass-popover-down" : "animate-glass-popover-up"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
