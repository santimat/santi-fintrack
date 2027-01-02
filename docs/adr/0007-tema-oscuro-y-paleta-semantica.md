# Tema oscuro cálido, tokens semánticos accesibles y persistencia sin FOUC

Adoptamos un tema oscuro basado en neutros cálidos tipo obsidiana/carbón (`--background: #110F0E`, `--surface: #1A1715`, `--pill: #26221F`, `--border: #2E2926`, `--foreground: #F7EFE6`, `--muted: #A89D94`) en coherencia con el crema cálido de marca, preservando la inversión `bg-foreground text-background` para CTAs primarios/pills activos y el sistema Liquid Glass con bordes cálidos finos y `.ambient-canvas` atenuado. Para garantizar contraste **WCAG AA (≥ 4.5:1)** en textos, montos e íconos sobre superficies oscuras, elevamos la luminancia de los tokens semánticos y de etiquetas en `.dark` (`--brand-red: #F06A6A`, `--income: #4CC38A`, `--warning: #E8A849`, `--tag-blue: #7EB8E2`, `--tag-plum: #D18CC0`, `--tag-charcoal: #A89F98`) e introducimos `--on-accent` (`#FFFBF7` en claro, `#110F0E` en oscuro) para mantener alto contraste cuando esos mismos tokens se usan como fondo sólido de botones o badges. El modo se controla mediante `@custom-variant dark (&:where(.dark, .dark *));` en Tailwind v4, con selector `Claro / Oscuro / Sistema` (default `Sistema`) en Configuraciones y `UserMenu`, persistido en `localStorage` con un script bloqueante en `<head>` que evita FOUC y sincroniza `<meta name="theme-color">`.

## Considered Options

- **Negro puro OLED (`#000000`) con texto `#FFF4EA`:** descartado porque el contraste extremo (~19:1) produce halation en ambientes oscuros y aplasta la separación entre el lienzo base y las superficies elevadas Liquid Glass.
- **Duplicar tokens semánticos en variantes `-solid` más oscuras para fondos con texto blanco:** descartado para evitar mantener dos escalas de rojo/verde/azul en paralelo; `--on-accent` resuelve el contraste sobre rellenos luminosos con un solo set de tokens semánticos.
- **Persistir la preferencia de tema en Supabase:** descartado porque un valor de servidor/cliente asíncrono no evita el parpadeo inicial en PWA y añade latencia/migración innecesaria; `localStorage` + script inline en `<head>` resuelve la hidratación instantánea por dispositivo.

## Consequences

- `globals.css` declara `@custom-variant dark (&:where(.dark, .dark *));` para que todas las utilidades `dark:` sigan la clase `.dark` en `<html>` en lugar de depender solo de `prefers-color-scheme`.
- Los componentes que renderizan texto o íconos sobre fondos semánticos sólidos (`bg-brand-red`, `bg-income`, `bg-tag-blue`) deben migrar de `text-[#FFFBF7]` hardcodeado a `text-on-accent` (manteniendo `#FFFBF7` solo cuando el fondo es un color arbitrario elegido por el usuario cuya luminancia se calcula dinámicamente).
- Al cambiar entre `Claro`, `Oscuro` y `Sistema` (o ante cambios del SO cuando está en `Sistema`), el controlador actualiza simultáneamente la clase `.dark` en `<html>` y `<meta name="theme-color">` (`#FFF4EA` / `#110F0E`) para la barra de estado PWA.
