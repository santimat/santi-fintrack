"use client";

import { useEffect, useId, useState } from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Lightbulb,
  MapPin,
  Send,
  Sparkles,
} from "lucide-react";
import { submitFeedback } from "@/app/feedback/actions";
import { BottomSheet } from "@/components/BottomSheet";
import { GlassButton, SegmentedControl } from "@/components/ui";
import {
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_MESSAGE_MIN_LENGTH,
  FEEDBACK_TYPE_META,
  sanitizeFeedbackPagePath,
  type FeedbackType,
} from "@/lib/feedback";

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
}

const FEEDBACK_TYPE_OPTIONS = [
  {
    value: "idea" as const,
    label: FEEDBACK_TYPE_META.idea.label,
    icon: <Lightbulb className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />,
  },
  {
    value: "improvement" as const,
    label: FEEDBACK_TYPE_META.improvement.label,
    icon: <Sparkles className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />,
  },
  {
    value: "bug" as const,
    label: FEEDBACK_TYPE_META.bug.label,
    icon: <Bug className="h-3.5 w-3.5 shrink-0" strokeWidth={2.2} />,
  },
] as const;

export function FeedbackModal({ open, onClose }: FeedbackModalProps) {
  const formId = useId();
  const messageId = useId();
  const pathname = usePathname();
  const currentPath = sanitizeFeedbackPagePath(pathname);

  const [type, setType] = useState<FeedbackType>("idea");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  // Reinicia el estado recién cuando terminó la animación de salida del BottomSheet.
  useEffect(() => {
    if (open) return;
    const timer = window.setTimeout(() => {
      setSubmitted(false);
      setError(null);
      setMessage("");
      setType("idea");
    }, 240);
    return () => window.clearTimeout(timer);
  }, [open]);

  const trimmedLength = message.trim().length;
  const isNearLimit = message.length >= FEEDBACK_MESSAGE_MAX_LENGTH - 150;
  const isAtLimit = message.length >= FEEDBACK_MESSAGE_MAX_LENGTH;

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;

    if (trimmedLength < FEEDBACK_MESSAGE_MIN_LENGTH) {
      setError(
        `Escribí al menos ${FEEDBACK_MESSAGE_MIN_LENGTH} caracteres para poder entender mejor tu mensaje.`
      );
      return;
    }

    if (trimmedLength > FEEDBACK_MESSAGE_MAX_LENGTH) {
      setError(
        `El mensaje no puede superar los ${FEEDBACK_MESSAGE_MAX_LENGTH} caracteres.`
      );
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const result = await submitFeedback({
        type,
        message,
        pagePath: currentPath,
      });

      if (!result.ok) {
        setError(
          result.error ??
            "No pudimos enviar tu feedback. Intentá nuevamente."
        );
        return;
      }

      setSubmitted(true);
    } catch {
      setError("Ocurrió un error al enviar tu feedback. Intentá nuevamente.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSendAnother() {
    setSubmitted(false);
    setMessage("");
    setError(null);
    setType("idea");
  }

  const footerContent = submitted ? (
    <>
      <div className="hidden sm:flex items-center justify-end gap-2.5">
        <GlassButton
          tone="glass"
          size="md"
          onClick={handleSendAnother}
          label="Enviar otro"
        />
        <GlassButton
          tone="primary"
          size="md"
          onClick={onClose}
          label="Cerrar"
        />
      </div>
      <div className="flex sm:hidden flex-col gap-1.5">
        <GlassButton
          tone="primary"
          size="md"
          fullWidth
          onClick={onClose}
          label="Cerrar"
          className="h-12 text-[14px]"
        />
        <button
          type="button"
          onClick={handleSendAnother}
          className="w-full h-[34px] text-[13px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer"
        >
          Enviar otro
        </button>
      </div>
    </>
  ) : (
    <>
      <div className="hidden sm:flex items-center justify-end gap-2.5">
        <GlassButton
          tone="glass"
          size="md"
          onClick={onClose}
          disabled={submitting}
          label="Cancelar"
        />
        <GlassButton
          type="submit"
          form={formId}
          tone="primary"
          size="md"
          loading={submitting}
          icon={<Send className="h-3.5 w-3.5" strokeWidth={2.2} />}
          label={submitting ? "Enviando..." : "Enviar feedback"}
        />
      </div>
      <div className="flex sm:hidden flex-col gap-1.5">
        <GlassButton
          type="submit"
          form={formId}
          tone="primary"
          size="md"
          fullWidth
          loading={submitting}
          icon={<Send className="h-3.5 w-3.5" strokeWidth={2.2} />}
          label={submitting ? "Enviando..." : "Enviar feedback"}
          className="h-12 text-[14px]"
        />
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="w-full h-[34px] text-[13px] font-semibold text-muted hover:text-foreground transition-colors cursor-pointer disabled:opacity-50"
        >
          Cancelar
        </button>
      </div>
    </>
  );

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      disabled={submitting}
      title={submitted ? "¡Gracias por tu feedback!" : "Enviar feedback"}
      description={
        submitted
          ? "Tu mensaje quedó registrado. Lo revisaremos pronto para seguir mejorando FinTrack."
          : "Compartí ideas, mejoras o problemas que hayas encontrado mientras usás la app."
      }
      footer={footerContent}
    >
      {submitted ? (
        <div className="py-4 flex flex-col items-center text-center gap-3">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-[18px] bg-income-soft border border-[rgba(30,107,69,0.22)] text-income shadow-[inset_0_1px_0_var(--glass-inset)]">
            <CheckCircle2 className="h-7 w-7" strokeWidth={2.1} />
          </span>
          <div className="space-y-1 max-w-[320px]">
            <p className="text-[15px] font-bold text-foreground">
              ¡Mensaje enviado con éxito!
            </p>
            <p className="text-[13px] text-muted leading-relaxed">
              Clasificado como{" "}
              <span className="font-semibold text-foreground">
                {FEEDBACK_TYPE_META[type].label}
              </span>{" "}
              desde{" "}
              <span className="font-mono text-[12px] text-foreground">
                {currentPath}
              </span>
              .
            </p>
          </div>
        </div>
      ) : (
        <form id={formId} onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-[14px] bg-brand-red-soft border border-[rgba(168,35,35,0.22)] text-brand-red text-[12px] font-medium leading-snug"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <span className="block text-[12px] font-semibold text-foreground pl-0.5">
              Tipo de mensaje
            </span>
            <SegmentedControl
              options={FEEDBACK_TYPE_OPTIONS}
              value={type}
              onChange={(next) => {
                setType(next);
                if (error) setError(null);
              }}
              ariaLabel="Tipo de feedback"
              fullWidth
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 pl-0.5">
              <label
                htmlFor={messageId}
                className="text-[12px] font-semibold text-foreground"
              >
                Mensaje
              </label>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isAtLimit
                    ? "text-brand-red font-semibold"
                    : isNearLimit
                      ? "text-warning font-semibold"
                      : "text-muted"
                }`}
              >
                {message.length} / {FEEDBACK_MESSAGE_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id={messageId}
              name="message"
              rows={5}
              maxLength={FEEDBACK_MESSAGE_MAX_LENGTH}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (error) setError(null);
              }}
              disabled={submitting}
              placeholder={FEEDBACK_TYPE_META[type].placeholder}
              className="w-full min-h-[128px] resize-y px-3.5 py-3 rounded-[16px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] text-[14px] leading-relaxed text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-all disabled:opacity-60"
            />
            <p className="text-[11px] text-muted pl-0.5">
              Mínimo {FEEDBACK_MESSAGE_MIN_LENGTH} caracteres.
            </p>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-[12px] bg-glass-subtle border border-[var(--glass-divider)] text-[11px] text-muted">
            <MapPin className="h-3.5 w-3.5 shrink-0 opacity-80" strokeWidth={2.1} />
            <span className="truncate">
              Contexto adjunto:{" "}
              <span className="font-mono text-foreground font-medium">
                {currentPath}
              </span>
            </span>
          </div>
        </form>
      )}
    </BottomSheet>
  );
}
