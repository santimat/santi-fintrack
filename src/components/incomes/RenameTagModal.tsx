"use client";

import { useActionState, useEffect, useState } from "react";
import { AlertCircle, Loader2, Tag } from "lucide-react";
import {
  renameIncomeTag,
  type RenameTagActionState,
} from "@/app/ingresos/actions";
import { BottomSheet } from "@/components/BottomSheet";

const INITIAL_STATE: RenameTagActionState = {
  status: "idle",
  message: null,
  newTag: null,
};

interface RenameTagModalProps {
  open: boolean;
  currentTag: string;
  onRenamed: (newTag: string) => void;
  onClose: () => void;
}

export function RenameTagModal({
  open,
  currentTag,
  onRenamed,
  onClose,
}: RenameTagModalProps) {
  const [state, formAction, isPending] = useActionState(
    renameIncomeTag,
    INITIAL_STATE
  );
  const [newTag, setNewTag] = useState(currentTag);

  useEffect(() => {
    if (state.status === "success" && state.newTag) {
      onRenamed(state.newTag);
    }
  }, [state, onRenamed]);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={isPending}
      title="Renombrar etiqueta"
      description="Se actualizará el nombre en todos los ingresos de esta etiqueta."
    >
      <form action={formAction} className="space-y-4">
        <input type="hidden" name="currentTag" value={currentTag} />

        {state.status === "error" && state.message ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{state.message}</span>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor="rename-tag-input"
            className="block text-xs font-medium text-foreground"
          >
            Nuevo nombre
          </label>
          <div className="relative">
            <Tag className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
            <input
              id="rename-tag-input"
              name="newTag"
              type="text"
              required
              autoComplete="off"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              placeholder="Ej: Trabajo, Beca..."
              className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red"
            />
          </div>
        </div>

        <div className="pt-2 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="h-11 px-4 rounded-xl text-sm font-medium text-muted hover:bg-pill hover:text-foreground transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="h-11 px-5 rounded-xl bg-foreground text-background text-sm font-medium flex items-center justify-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Guardando...</span>
              </>
            ) : (
              <span>Guardar nombre</span>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
}
