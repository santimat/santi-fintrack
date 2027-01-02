export type ThemePreference = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "fintrack-theme";
export const THEME_COLOR_LIGHT = "#FFF4EA";
export const THEME_COLOR_DARK = "#110F0E";

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function resolveTheme(
  preference: ThemePreference,
  prefersDark: boolean
): ResolvedTheme {
  if (preference === "dark") return "dark";
  if (preference === "light") return "light";
  return prefersDark ? "dark" : "light";
}

export function applyThemeToDocument(resolved: ResolvedTheme): void {
  if (typeof document === "undefined") return;

  const isDark = resolved === "dark";
  const color = isDark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT;

  document.documentElement.classList.toggle("dark", isDark);

  const metas = document.querySelectorAll('meta[name="theme-color"]');
  if (metas.length > 0) {
    metas.forEach((meta) => {
      meta.setAttribute("content", color);
    });
  } else {
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    meta.setAttribute("content", color);
    document.head.appendChild(meta);
  }
}

export const THEME_INIT_SCRIPT = `(() => {
  try {
    var stored = localStorage.getItem("${THEME_STORAGE_KEY}");
    var pref = stored === "light" || stored === "dark" || stored === "system" ? stored : "system";
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var isDark = pref === "dark" || (pref === "system" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    var color = isDark ? "${THEME_COLOR_DARK}" : "${THEME_COLOR_LIGHT}";
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    if (metas.length > 0) {
      for (var i = 0; i < metas.length; i++) {
        metas[i].setAttribute("content", color);
      }
    } else {
      var meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      meta.setAttribute("content", color);
      document.head.appendChild(meta);
    }
  } catch (e) {}
})();`;
