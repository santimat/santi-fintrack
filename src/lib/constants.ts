export const APP_NAME = "FinTrack";
export const APP_DESCRIPTION =
  "Controlá tus finanzas personales: ingresos, gastos en cuotas, reservas en pesos y dólares, suscripciones y dólar blue en tiempo real.";
export const APP_URL =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://ft.santinomaturo.dev";

export const BUDGET_TAG_COLORS = [
  { id: "red", label: "Rojo", hex: "#A82323" },
  { id: "forest", label: "Bosque", hex: "#1E6B45" },
  { id: "ochre", label: "Ocre", hex: "#B86E14" },
  { id: "petrol", label: "Azul Petróleo", hex: "#234E6B" },
  { id: "plum", label: "Ciruela", hex: "#6B2D5C" },
  { id: "charcoal", label: "Carbón", hex: "#2E2A28" },
] as const;
