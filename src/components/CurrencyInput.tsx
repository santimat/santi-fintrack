"use client";

import { useLayoutEffect, useRef } from "react";
import {
  formatArsInputWithCaret,
  isValidArsBeforeInput,
  parseArsInput,
} from "@/lib/format";

interface CurrencyInputProps {
  id: string;
  name: string;
  value: string;
  onChange: (formattedValue: string) => void;
  prefix?: string;
  required?: boolean;
  placeholder?: string;
}

export function CurrencyInput({
  id,
  name,
  value,
  onChange,
  prefix = "$",
  required = false,
  placeholder = "0",
}: CurrencyInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaretRef = useRef<number | null>(null);
  const numericValue = parseArsInput(value);
  const isWidePrefix = prefix.length > 2;

  useLayoutEffect(() => {
    const input = inputRef.current;
    const caret = pendingCaretRef.current;
    if (input && caret !== null && document.activeElement === input) {
      input.setSelectionRange(caret, caret);
    }
    pendingCaretRef.current = null;
  }, [value]);

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 z-10 text-sm font-semibold text-muted">
        {prefix}
      </span>
      <input type="hidden" name={name} value={numericValue} />
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        required={required}
        value={value}
        onBeforeInput={(e) => {
          const data = (e.nativeEvent as InputEvent).data;
          if (
            typeof data === "string" &&
            !isValidArsBeforeInput(
              e.currentTarget.value,
              e.currentTarget.selectionStart,
              e.currentTarget.selectionEnd,
              data
            )
          ) {
            e.preventDefault();
          }
        }}
        onChange={(e) => {
          const { value: nextValue, caret } = formatArsInputWithCaret(
            e.target.value,
            e.target.selectionStart
          );
          pendingCaretRef.current = caret;
          onChange(nextValue);
        }}
        placeholder={placeholder}
        className={`w-full h-11 ${isWidePrefix ? "pl-12" : "pl-8"} pr-3.5 rounded-[14px] bg-glass-subtle backdrop-blur-[16px] border border-glass-border shadow-[0_4px_12px_rgba(54,44,38,0.06),inset_0_1px_0_var(--glass-inset)] font-mono text-sm font-semibold tabular-nums text-foreground placeholder:text-muted/70 focus:outline-none focus:ring-2 focus:ring-brand-red/40 focus:border-brand-red transition-colors`}
      />
    </div>
  );
}
