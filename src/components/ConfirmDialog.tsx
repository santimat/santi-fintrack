"use client";

import { AlertTriangle, Loader2 } from "lucide-react";
import { BottomSheet } from "@/components/BottomSheet";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "danger" | "default";
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const isDanger = variant === "danger";

  return (
    <BottomSheet
      open={open}
      onClose={onCancel}
      disabled={loading}
      title={title}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3">
          {isDanger ? (
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-red-soft text-brand-red shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </span>
          ) : null}
          <p className="text-sm text-muted leading-relaxed pt-0.5">
            {description}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="h-11 px-4 rounded-xl border border-border bg-background text-sm font-medium text-foreground hover:bg-pill transition-colors disabled:opacity-50 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`h-11 px-5 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer ${
              isDanger
                ? "bg-brand-red text-white hover:bg-brand-red-hover"
                : "bg-foreground text-background hover:bg-ink-soft"
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Eliminando...</span>
              </>
            ) : (
              <span>{confirmLabel}</span>
            )}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
