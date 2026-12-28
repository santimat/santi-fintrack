import {
  ArrowLeftRight,
  DollarSign,
  Layers,
  PieChart,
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
    description: "Ingresos, gastos y balance general",
    icon: ArrowLeftRight,
    extraPrefixes: ["/ingresos", "/gastos", "/importar", "/medios"],
  },
  {
    href: "/cuotas",
    label: "Cuotas",
    shortLabel: "Cuotas",
    description: "Compras en cuotas, progreso y recordatorios",
    icon: Layers,
  },
  {
    href: "/reservas",
    label: "Reservas",
    shortLabel: "Reservas",
    description: "Reservas en pesos y dólares comprados",
    icon: PieChart,
  },
  {
    href: "/dolar",
    label: "Dólar Blue",
    shortLabel: "Dólar",
    description: "Cotización en vivo compra y venta",
    icon: DollarSign,
  },
];
