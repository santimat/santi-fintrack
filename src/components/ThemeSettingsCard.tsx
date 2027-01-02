"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import {
  SegmentedControl,
  type SegmentedControlOption,
} from "@/components/ui/SegmentedControl";
import type { ThemePreference } from "@/lib/theme";

const THEME_OPTIONS: readonly SegmentedControlOption<ThemePreference>[] = [
  {
    value: "light",
    label: "Claro",
    icon: <Sun className="h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: "dark",
    label: "Oscuro",
    icon: <Moon className="h-3.5 w-3.5 shrink-0" />,
  },
  {
    value: "system",
    label: "Sistema",
    icon: <Monitor className="h-3.5 w-3.5 shrink-0" />,
  },
];

export function ThemeSettingsCard() {
  const { preference, setPreference } = useTheme();

  return (
    <section className="rounded-2xl bg-surface border border-border p-6 flex flex-col justify-between gap-4">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-pill text-foreground shrink-0">
          <Sun className="h-5 w-5 dark:hidden" />
          <Moon className="h-5 w-5 hidden dark:block" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-foreground">
            Apariencia
          </h2>
          <p className="mt-1 text-sm text-muted">
            Elegí entre modo claro, oscuro o seguí automáticamente la
            configuración de tu dispositivo.
          </p>
        </div>
      </div>

      <SegmentedControl
        options={THEME_OPTIONS}
        value={preference}
        onChange={setPreference}
        ariaLabel="Seleccionar tema"
        fullWidth
      />
    </section>
  );
}
