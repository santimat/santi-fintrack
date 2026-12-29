"use server";

import { revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import type { Currency } from "@/lib/wallets";

export interface ImportTransactionPayloadItem {
  kind: "income" | "expense" | "transfer";
  direction: "in" | "out";
  name?: string | null;
  label: string;
  amount: number;
  currency?: Currency;
  date: string;
  wallet_id: string;
  reserve_id: string | null;
  counterparty_wallet_id: string | null;
  note: string | null;
}

export interface ImportBatchResult {
  status: "success" | "error";
  message: string;
  importedIncomes: number;
  importedExpenses: number;
  importedTransfers: number;
}

export async function importTransactionsBatch(
  items: ImportTransactionPayloadItem[]
): Promise<ImportBatchResult> {
  if (!isSupabaseConfigured()) {
    return {
      status: "error",
      message: "Supabase no está configurado.",
      importedIncomes: 0,
      importedExpenses: 0,
      importedTransfers: 0,
    };
  }

  if (!Array.isArray(items) || items.length === 0) {
    return {
      status: "error",
      message: "Seleccioná al menos una transacción para importar.",
      importedIncomes: 0,
      importedExpenses: 0,
      importedTransfers: 0,
    };
  }

  if (items.length > 500) {
    return {
      status: "error",
      message: "Podés importar hasta 500 transacciones por lote.",
      importedIncomes: 0,
      importedExpenses: 0,
      importedTransfers: 0,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tu sesión venció. Volvé a iniciar sesión.",
      importedIncomes: 0,
      importedExpenses: 0,
      importedTransfers: 0,
    };
  }

  const rows: Array<Record<string, unknown>> = [];
  let importedIncomes = 0;
  let importedExpenses = 0;
  let importedTransfers = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const cleanName = String(item.name ?? "").trim() || null;
    const cleanLabel = String(item.label ?? "").trim() || null;
    const amount = Math.round(Number(item.amount) * 100) / 100;
    const currency: Currency = item.currency === "USD" ? "USD" : "ARS";
    const date = String(item.date ?? "").trim();
    const walletId = String(item.wallet_id ?? "").trim();
    const reserveId = String(item.reserve_id ?? "").trim() || null;
    const counterpartyWalletId =
      String(item.counterparty_wallet_id ?? "").trim() || null;
    const note = String(item.note ?? "").trim() || null;

    if (!walletId) {
      return {
        status: "error",
        message: "Elegí la billetera del extracto antes de importar.",
        importedIncomes: 0,
        importedExpenses: 0,
        importedTransfers: 0,
      };
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      return {
        status: "error",
        message: `Monto inválido en la fila #${i + 1}.`,
        importedIncomes: 0,
        importedExpenses: 0,
        importedTransfers: 0,
      };
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return {
        status: "error",
        message: `Fecha inválida en la fila #${i + 1}.`,
        importedIncomes: 0,
        importedExpenses: 0,
        importedTransfers: 0,
      };
    }

    if (item.kind === "income") {
      if (!cleanName && !cleanLabel) {
        return {
          status: "error",
          message: `Falta nombre o etiqueta en el ingreso #${i + 1}.`,
          importedIncomes: 0,
          importedExpenses: 0,
          importedTransfers: 0,
        };
      }
      importedIncomes += 1;
      rows.push({
        user_id: user.id,
        type: "income",
        name: cleanName,
        category: cleanLabel,
        currency,
        amount,
        to_wallet_id: walletId,
        to_reserve_id: reserveId,
        transaction_date: date,
        note,
      });
    } else if (item.kind === "expense") {
      if (!cleanName && !cleanLabel) {
        return {
          status: "error",
          message: `Falta nombre o categoría en el gasto #${i + 1}.`,
          importedIncomes: 0,
          importedExpenses: 0,
          importedTransfers: 0,
        };
      }
      importedExpenses += 1;
      rows.push({
        user_id: user.id,
        type: "expense",
        name: cleanName,
        category: cleanLabel,
        currency,
        amount,
        from_wallet_id: walletId,
        from_reserve_id: reserveId,
        reserve_amount: reserveId ? amount : null,
        transaction_date: date,
        note,
      });
    } else if (item.kind === "transfer") {
      const otherWallet = counterpartyWalletId || walletId;
      if (otherWallet === walletId && !reserveId) {
        return {
          status: "error",
          message: `En la transferencia #${i + 1}, elegí otra billetera o una reserva destino/origen.`,
          importedIncomes: 0,
          importedExpenses: 0,
          importedTransfers: 0,
        };
      }

      importedTransfers += 1;
      const isOut = item.direction === "out";
      rows.push({
        user_id: user.id,
        type: "transfer",
        name: cleanName || "Transferencia",
        category: null,
        currency,
        amount,
        from_wallet_id: isOut ? walletId : otherWallet,
        from_reserve_id: isOut ? null : reserveId,
        to_wallet_id: isOut ? otherWallet : walletId,
        to_reserve_id: isOut ? reserveId : null,
        transaction_date: date,
        note,
      });
    }
  }

  const { error } = await supabase.from("transactions").insert(rows);
  if (error) {
    return {
      status: "error",
      message: "No se pudieron guardar las transacciones importadas.",
      importedIncomes: 0,
      importedExpenses: 0,
      importedTransfers: 0,
    };
  }

  revalidatePath("/");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/ingresos", "layout");

  const total = rows.length;
  return {
    status: "success",
    message: `Se importaron ${total} ${total === 1 ? "transacción" : "transacciones"} correctamente.`,
    importedIncomes,
    importedExpenses,
    importedTransfers,
  };
}
