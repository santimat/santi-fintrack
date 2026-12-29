import {
  ArrowLeftRight,
  DollarSign,
  Handshake,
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
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Inicio",
    shortLabel: "Inicio",
    description: "Billeteras, saldos y transacciones",
    icon: ArrowLeftRight,
    extraPrefixes: [
      "/ingresos",
      "/ingresos-programados",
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
