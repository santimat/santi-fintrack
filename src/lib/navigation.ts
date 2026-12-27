import {
  ArrowLeftRight,
  DollarSign,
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
    extraPrefixes: ["/ingresos", "/gastos", "/importar"],
  },
  {
    href: "/budgets",
    label: "Budgets",
    shortLabel: "Budgets",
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
