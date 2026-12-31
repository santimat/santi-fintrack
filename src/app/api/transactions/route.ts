import { NextResponse } from "next/server";
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  TRANSACTION_SORTS,
  TRANSACTION_TYPE_FILTERS,
  WALLET_HISTORY_FILTERS,
  fetchTransactionsPage,
  type TransactionSort,
  type TransactionTypeFilter,
  type WalletHistoryFilter,
} from "@/lib/queries/transactions-page";
import { createClient } from "@/lib/supabase/server";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 1) return fallback;
  return parsed;
}

function parseEnum<T extends string>(
  raw: string | null,
  allowed: readonly T[],
  fallback: T
): T {
  if (raw && (allowed as readonly string[]).includes(raw)) {
    return raw as T;
  }
  return fallback;
}

function parseOptionalUuid(raw: string | null): {
  value?: string;
  valid: boolean;
} {
  if (!raw) return { valid: true };
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true };
  if (!UUID_REGEX.test(trimmed)) return { valid: false };
  return { value: trimmed, valid: true };
}

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);

  const page = parsePositiveInt(searchParams.get("page"), 1);
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    parsePositiveInt(searchParams.get("pageSize"), DEFAULT_PAGE_SIZE)
  );
  const type = parseEnum<TransactionTypeFilter>(
    searchParams.get("type"),
    TRANSACTION_TYPE_FILTERS,
    "all"
  );
  const sort = parseEnum<TransactionSort>(
    searchParams.get("sort"),
    TRANSACTION_SORTS,
    "date_desc"
  );
  const walletFilter = parseEnum<WalletHistoryFilter>(
    searchParams.get("walletFilter"),
    WALLET_HISTORY_FILTERS,
    "all"
  );

  const walletIdParsed = parseOptionalUuid(searchParams.get("walletId"));
  if (!walletIdParsed.valid) {
    return NextResponse.json({ error: "walletId inválido" }, { status: 400 });
  }

  const reserveIdParsed = parseOptionalUuid(searchParams.get("reserveId"));
  if (!reserveIdParsed.valid) {
    return NextResponse.json({ error: "reserveId inválido" }, { status: 400 });
  }

  const subscriptionIdParsed = parseOptionalUuid(
    searchParams.get("subscriptionId")
  );
  if (!subscriptionIdParsed.valid) {
    return NextResponse.json(
      { error: "subscriptionId inválido" },
      { status: 400 }
    );
  }

  const rawInstallmentOnly = searchParams.get("installmentOnly");
  const installmentOnly =
    rawInstallmentOnly === "true" || rawInstallmentOnly === "1";

  const rawSearch = searchParams.get("search");
  const search = rawSearch?.trim() ? rawSearch.trim() : undefined;

  try {
    const result = await fetchTransactionsPage(supabase, user.id, {
      page,
      pageSize,
      type,
      sort,
      walletId: walletIdParsed.value,
      walletFilter,
      reserveId: reserveIdParsed.value,
      subscriptionId: subscriptionIdParsed.value,
      installmentOnly,
      search,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error fetching paginated transactions:", error);
    return NextResponse.json(
      { error: "Error al obtener movimientos" },
      { status: 500 }
    );
  }
}
