import {
  CalendarClock,
  DollarSign,
  Handshake,
  Home,
  Layers,
  PieChart,
  Repeat,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
  extraPrefixes?: string[];
  badge?: string;
}

export interface MobileMenuItem {
  href: string;
  label: string;
  description: string;
  icon: LucideIcon;
  tone: "income" | "expense" | "neutral" | "warning";
  dividerBefore?: boolean;
  /** Solo se muestra en el menú móvil en pantallas muy angostas (< 375px) donde se oculta del dock */
  narrowOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Inicio",
    shortLabel: "Inicio",
    description: "Billeteras, saldos y transacciones",
    icon: Home,
    extraPrefixes: [
      "/ingresos",
      "/gastos",
      "/importar",
      "/billeteras",
      "/medios",
    ],
  },
  {
    href: "/reservas",
    label: "Reservas",
    shortLabel: "Reservas",
    description: "Dinero apartado en ARS y USD",
    icon: PieChart,
  },
  {
    href: "/cuotas",
    label: "Cuotas",
    shortLabel: "Cuotas",
    description: "Compras en cuotas, deuda y vencimientos",
    icon: Layers,
  },
  {
    href: "/deudas",
    label: "Deudas",
    shortLabel: "Deudas",
    description: "Deudas personales a cobrar y a pagar",
    icon: Handshake,
  },
  {
    href: "/ingresos-programados",
    label: "Ingresos prog.",
    shortLabel: "Ingresos",
    description: "Becas, sueldos y cobros programados",
    icon: CalendarClock,
  },
  {
    href: "/suscripciones",
    label: "Suscripciones",
    shortLabel: "Suscr.",
    description: "Servicios recurrentes y pruebas gratis",
    icon: Repeat,
  },
  {
    href: "/dolar",
    label: "Dólar Blue",
    shortLabel: "Dólar",
    description: "Cotización en vivo compra y venta",
    icon: DollarSign,
  },
];

/** Secciones fijadas en el dock flotante móvil (Doop `ss_ICBElw4`) */
export const MOBILE_DOCK_HREFS = ["/", "/reservas", "/cuotas"] as const;

export const MOBILE_DOCK_ITEMS: NavItem[] = NAV_ITEMS.filter((item) =>
  (MOBILE_DOCK_HREFS as readonly string[]).includes(item.href)
);

/** Secciones desplegadas en el menú Liquid Glass móvil (Doop `YmTqVoWyiI`) */
export const MOBILE_MENU_ITEMS: MobileMenuItem[] = [
  {
    href: "/cuotas",
    label: "Cuotas",
    description: "Compras en cuotas y vencimientos",
    icon: Layers,
    tone: "warning",
    narrowOnly: true,
  },
  {
    href: "/deudas",
    label: "Deudas personales",
    description: "A cobrar y a pagar",
    icon: Handshake,
    tone: "income",
  },
  {
    href: "/suscripciones",
    label: "Suscripciones",
    description: "Servicios recurrentes y pruebas",
    icon: Repeat,
    tone: "expense",
  },
  {
    href: "/dolar",
    label: "Dólar Blue",
    description: "Cotización en vivo compra / venta",
    icon: DollarSign,
    tone: "neutral",
  },
  {
    href: "/ingresos-programados",
    label: "Ingresos programados",
    description: "Becas, sueldos y cobros esperados",
    icon: CalendarClock,
    tone: "warning",
    dividerBefore: true,
  },
];
