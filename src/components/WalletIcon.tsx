import { Banknote, Landmark, Smartphone, Wallet as WalletIconLucide } from "lucide-react";
import type { WalletKind } from "@/lib/wallets";

interface WalletIconProps {
  kind: WalletKind | null | undefined;
  className?: string;
}

export function WalletIcon({ kind, className = "h-4 w-4" }: WalletIconProps) {
  switch (kind) {
    case "cash":
      return <Banknote className={className} />;
    case "bank":
      return <Landmark className={className} />;
    case "wallet":
      return <Smartphone className={className} />;
    default:
      return <WalletIconLucide className={className} />;
  }
}
