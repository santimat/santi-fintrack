import {
  Banknote,
  CreditCard,
  DollarSign,
  Landmark,
  Smartphone,
  Wallet,
} from "lucide-react";
import { getPaymentMethodIconKind } from "@/lib/payment-methods";

interface PaymentMethodIconProps {
  method: string | null | undefined;
  className?: string;
}

export function PaymentMethodIcon({
  method,
  className = "h-3.5 w-3.5",
}: PaymentMethodIconProps) {
  const kind = getPaymentMethodIconKind(method);

  switch (kind) {
    case "cash":
      return <Banknote className={className} />;
    case "dollar":
      return <DollarSign className={className} />;
    case "card":
      return <CreditCard className={className} />;
    case "wallet-app":
      return <Smartphone className={className} />;
    case "bank":
      return <Landmark className={className} />;
    default:
      return <Wallet className={className} />;
  }
}
