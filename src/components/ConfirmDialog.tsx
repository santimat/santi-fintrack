"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Trash2,
  X,
} from "lucide-react";
import { GlassButton } from "@/components/ui/GlassButton";

const EXIT_DURATION_MS = 220;

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  subtitle?: string;
  notice?: string;
  preview?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  confirmIcon?: ReactNode;
  loadingLabel?: string;
  variant?: "danger" | "warning" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  subtitle,
  notice,
  preview,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  confirmIcon,
  loadingLabel,
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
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
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, loading, onCancel]);

  if (!rendered || typeof document === "undefined") return null;

  const isClosing = !open;
  const isDanger = variant === "danger";
  const isWarning = variant === "warning";

  const iconBoxClasses = isDanger
    ? "bg-brand-red-soft border-[rgba(168,35,35,0.22)] text-brand-red"
    : isWarning
      ? "bg-warning-soft border-[rgba(184,110,20,0.24)] text-warning"
      : "bg-pill border-border text-foreground";

  const noticeClasses = isDanger
    ? "bg-brand-red-soft border-[rgba(168,35,35,0.18)] text-brand-red"
    : isWarning
      ? "bg-warning-soft border-[rgba(184,110,20,0.20)] text-warning"
      : "bg-glass-subtle border-border text-muted";

  const buttonTone = isDanger ? "danger" : isWarning ? "warning" : "primary";

  const resolvedSubtitle =
    subtitle ??
    (isDanger
      ? "Esta acción no se puede deshacer."
      : isWarning
        ? "No impactará en tu saldo ni historial."
        : undefined);

  const resolvedLoadingLabel =
    loadingLabel ??
    (isDanger
      ? "Eliminando..."
      : isWarning
        ? "Omitiendo..."
        : "Procesando...");

  const defaultConfirmIcon =
    confirmIcon ??
    (isDanger ? (
      <Trash2 className="h-[14px] w-[14px]" strokeWidth={2.2} />
    ) : isWarning ? (
      <X className="h-[14px] w-[14px]" strokeWidth={2.2} />
    ) : null);

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading && !isClosing) {
          onCancel();
        }
      }}
      className={`${
        isClosing
          ? "animate-backdrop-fade-out pointer-events-none"
          : "animate-backdrop-fade"
      } fixed inset-0 z-[70] flex items-end sm:items-center justify-center glass-scrim sm:p-4`}
    >
      <div
        className={`${
          isClosing ? "animate-sheet-modal-out" : "animate-sheet-modal"
        } glass-dialog w-full sm:max-w-[460px] rounded-t-[32px] sm:rounded-[var(--radius-xl)] px-[18px] sm:px-[22px] pt-2.5 sm:pt-[22px] pb-[calc(env(safe-area-inset-bottom)+1.375rem)] sm:pb-[22px] flex flex-col gap-[13px] sm:gap-3.5 max-h-[calc(100dvh-var(--pwa-top-inset)-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-y-contain`}
      >
        {/* Mobile Drag Handle */}
        <div className="sm:hidden flex justify-center pb-0.5" aria-hidden="true">
          <span className="h-1 w-[38px] rounded-full bg-muted/30" />
        </div>

        {/* Desktop Top Row: Icon + Close */}
        <div className="hidden sm:flex items-start justify-between gap-3">
          <span
            className={`inline-flex h-11 w-11 items-center justify-center rounded-[14px] border shrink-0 ${iconBoxClasses}`}
          >
            {isDanger ? (
              <Trash2 className="h-5 w-5" strokeWidth={2.1} />
            ) : isWarning ? (
              <AlertCircle className="h-5 w-5" strokeWidth={2.1} />
            ) : (
              <AlertTriangle className="h-5 w-5" strokeWidth={2.1} />
            )}
          </span>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading || isClosing}
            aria-label="Cerrar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-glass-subtle text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="h-[15px] w-[15px]" strokeWidth={2.2} />
          </button>
        </div>

        {/* Mobile Inline Header: Icon + Title + Subtitle */}
        <div className="flex sm:hidden items-center gap-3">
          <span
            className={`inline-flex h-[42px] w-[42px] items-center justify-center rounded-[13px] border shrink-0 ${iconBoxClasses}`}
          >
            {isDanger ? (
              <Trash2 className="h-[19px] w-[19px]" strokeWidth={2.1} />
            ) : isWarning ? (
              <AlertCircle className="h-[19px] w-[19px]" strokeWidth={2.1} />
            ) : (
              <AlertTriangle className="h-[19px] w-[19px]" strokeWidth={2.1} />
            )}
          </span>
          <div className="min-w-0">
            <h2
              id={titleId}
              className="text-[18px] font-bold tracking-[-0.02em] leading-[1.2] text-foreground"
            >
              {title}
            </h2>
            {resolvedSubtitle ? (
              <p className="mt-0.5 text-[12px] text-muted">{resolvedSubtitle}</p>
            ) : null}
          </div>
        </div>

        {/* Desktop Title + Description */}
        <div className="hidden sm:block">
          <h2 className="text-[18px] font-bold tracking-[-0.02em] leading-[1.2] text-foreground">
            {title}
          </h2>
          <p className="mt-1.5 text-[13px] leading-[1.45] text-muted">
            {description}
          </p>
        </div>

        {/* Optional Preview Card (inner-well) */}
        {preview ? (
          <div className="rounded-[var(--radius-md)] bg-glass-subtle border border-border/85 px-3 py-[11px] sm:px-3.5 sm:py-3">
            {preview}
          </div>
        ) : null}

        {/* Mobile Description */}
        <p className="sm:hidden text-[12px] leading-[1.45] text-muted">
          {description}
        </p>

        {/* Optional Desktop Notice Banner */}
        {notice ? (
          <div
            className={`hidden sm:flex items-center gap-2 px-3 py-[9px] rounded-[12px] border text-[12px] font-semibold ${noticeClasses}`}
          >
            {isDanger ? (
              <AlertTriangle
                className="h-[15px] w-[15px] shrink-0"
                strokeWidth={2.2}
              />
            ) : (
              <ArrowRight
                className="h-[15px] w-[15px] shrink-0"
                strokeWidth={2.2}
              />
            )}
            <span>{notice}</span>
          </div>
        ) : null}

        {/* Desktop Footer Actions */}
        <div className="hidden sm:flex items-center justify-end gap-2.5 pt-2.5 border-t border-border">
          <GlassButton
            tone="glass"
            size="md"
            onClick={onCancel}
            disabled={loading}
            label={cancelLabel}
          />
          <GlassButton
            tone={buttonTone}
            size="md"
            loading={loading}
            onClick={onConfirm}
            icon={defaultConfirmIcon}
            label={loading ? resolvedLoadingLabel : confirmLabel}
          />
        </div>

        {/* Mobile Footer Actions */}
        <div className="flex sm:hidden flex-col gap-1.5 mt-0.5">
          <GlassButton
            tone={buttonTone}
            size="md"
            fullWidth
            loading={loading}
            onClick={onConfirm}
            icon={defaultConfirmIcon}
            label={loading ? resolvedLoadingLabel : confirmLabel}
            className="h-12 text-[14px]"
          />
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full h-[34px] text-[13px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
