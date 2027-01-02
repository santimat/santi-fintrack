import type { SupabaseClient } from "@supabase/supabase-js";
import {
  mapPersonalDebtPaymentRow,
  type PersonalDebtPayment,
} from "@/lib/personal-debts";
import { mapTransactionRow } from "@/lib/transactions";
import type { Transaction } from "@/lib/wallets";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 50;

export const TRANSACTION_TYPE_FILTERS = [
  "all",
  "expense",
  "income",
  "transfer",
  "exchange",
] as const;

export const WALLET_HISTORY_FILTERS = [
  "all",
  "income",
  "expense",
  "reserve",
  "exchange",
] as const;

export const TRANSACTION_SORTS = [
  "date_desc",
  "date_asc",
  "amount_desc",
  "amount_asc",
] as const;

export type TransactionTypeFilter = (typeof TRANSACTION_TYPE_FILTERS)[number];
export type WalletHistoryFilter = (typeof WALLET_HISTORY_FILTERS)[number];
export type TransactionSort = (typeof TRANSACTION_SORTS)[number];

export interface TransactionsPageParams {
  page?: number;
  pageSize?: number;
  type?: TransactionTypeFilter;
  sort?: TransactionSort;
  walletId?: string;
  walletFilter?: WalletHistoryFilter;
  reserveId?: string;
  subscriptionId?: string;
  installmentOnly?: boolean;
  search?: string;
}

export interface TransactionsPageResult {
  items: Transaction[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export type TransactionStatRow = Omit<Transaction, "name" | "note"> & {
  name: null;
  note: null;
};

export interface DebtPaymentsPageResult {
  items: PersonalDebtPayment[];
  totalCount: number;
  page: number;
  pageSize: number;
}

const TRANSACTION_LIST_COLUMNS =
  "id,type,name,category,currency,amount,to_currency,to_amount,exchange_rate,from_wallet_id,from_reserve_id,reserve_amount,to_wallet_id,to_reserve_id,subscription_id,transaction_date,transaction_time,note,created_at";

const TRANSACTION_STAT_COLUMNS =
  "id,type,category,currency,amount,to_currency,to_amount,exchange_rate,from_wallet_id,from_reserve_id,reserve_amount,to_wallet_id,to_reserve_id,subscription_id,transaction_date,transaction_time,created_at";

const DEBT_PAYMENT_COLUMNS =
  "id,personal_debt_id,payment_date,paid_amount,paid_currency,exchange_rate,applied_amount,surplus_amount,transaction_id,surplus_transaction_id,note,created_at";

function normalizePagination(page?: number, pageSize?: number): {
  page: number;
  pageSize: number;
  from: number;
  to: number;
} {
  const safePage =
    typeof page === "number" && Number.isFinite(page) && page >= 1
      ? Math.floor(page)
      : 1;
  const rawSize =
    typeof pageSize === "number" && Number.isFinite(pageSize) && pageSize >= 1
      ? Math.floor(pageSize)
      : DEFAULT_PAGE_SIZE;
  const safePageSize = Math.min(MAX_PAGE_SIZE, rawSize);
  const from = (safePage - 1) * safePageSize;
  const to = from + safePageSize - 1;
  return { page: safePage, pageSize: safePageSize, from, to };
}

function formatPostgrestIlikePattern(raw: string): string | null {
  const cleaned = raw
    .trim()
    .replace(/[%*]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
  if (!cleaned) return null;
  return `"*${cleaned}*"`;
}

export async function fetchTransactionsPage(
  supabase: SupabaseClient,
  userId: string,
  params: TransactionsPageParams = {}
): Promise<TransactionsPageResult> {
  const { page, pageSize, from, to } = normalizePagination(
    params.page,
    params.pageSize
  );

  let installmentTxIds: string[] | null = null;
  if (params.installmentOnly) {
    const { data: paymentRows, error: paymentError } = await supabase
      .from("installment_payments")
      .select("transaction_id")
      .eq("user_id", userId)
      .not("transaction_id", "is", null);

    if (paymentError) {
      throw new Error(paymentError.message);
    }

    const uniqueIds = new Set<string>();
    for (const row of (paymentRows ?? []) as Array<{ transaction_id: string | null }>) {
      if (row.transaction_id) {
        uniqueIds.add(String(row.transaction_id));
      }
    }

    if (uniqueIds.size === 0) {
      return { items: [], totalCount: 0, page, pageSize };
    }
    installmentTxIds = Array.from(uniqueIds);
  }

  let query = supabase
    .from("transactions")
    .select(TRANSACTION_LIST_COLUMNS, { count: "exact" })
    .eq("user_id", userId);

  if (installmentTxIds) {
    query = query.in("id", installmentTxIds);
  }

  if (params.type && params.type !== "all") {
    query = query.eq("type", params.type);
  }

  if (params.walletId) {
    const walletId = params.walletId;
    const walletFilter = params.walletFilter ?? "all";

    if (walletFilter === "income") {
      // Same semantics as WalletDetailView: incomes into this wallet or incoming transfers from another wallet
      query = query.or(
        `and(type.eq.income,to_wallet_id.eq.${walletId}),and(type.eq.transfer,to_wallet_id.eq.${walletId},or(from_wallet_id.is.null,from_wallet_id.neq.${walletId}))`
      );
    } else if (walletFilter === "expense") {
      // Same semantics as WalletDetailView: expenses from this wallet or outgoing transfers to another wallet
      query = query.or(
        `and(type.eq.expense,from_wallet_id.eq.${walletId}),and(type.eq.transfer,from_wallet_id.eq.${walletId},or(to_wallet_id.is.null,to_wallet_id.neq.${walletId}))`
      );
    } else if (walletFilter === "reserve") {
      query = query
        .or(`from_wallet_id.eq.${walletId},to_wallet_id.eq.${walletId}`)
        .or("from_reserve_id.not.is.null,to_reserve_id.not.is.null");
    } else if (walletFilter === "exchange") {
      query = query
        .or(`from_wallet_id.eq.${walletId},to_wallet_id.eq.${walletId}`)
        .eq("type", "exchange");
    } else {
      query = query.or(
        `from_wallet_id.eq.${walletId},to_wallet_id.eq.${walletId}`
      );
    }
  }

  if (params.reserveId) {
    query = query.or(
      `from_reserve_id.eq.${params.reserveId},to_reserve_id.eq.${params.reserveId}`
    );
  }

  if (params.subscriptionId) {
    query = query.eq("subscription_id", params.subscriptionId);
  }

  if (params.search) {
    const pattern = formatPostgrestIlikePattern(params.search);
    if (pattern) {
      query = query.or(
        `name.ilike.${pattern},category.ilike.${pattern},note.ilike.${pattern}`
      );
    }
  }

  const sort: TransactionSort = params.sort ?? "date_desc";
  if (sort === "date_asc") {
    query = query
      .order("transaction_date", { ascending: true })
      .order("created_at", { ascending: true });
  } else if (sort === "amount_desc") {
    query = query
      .order("amount", { ascending: false })
      .order("transaction_date", { ascending: false });
  } else if (sort === "amount_asc") {
    query = query
      .order("amount", { ascending: true })
      .order("transaction_date", { ascending: false });
  } else {
    query = query
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false });
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    if (error.code === "PGRST103") {
      return { items: [], totalCount: count ?? 0, page, pageSize };
    }
    throw new Error(error.message);
  }

  const items = ((data ?? []) as Array<Record<string, unknown>>).map(
    mapTransactionRow
  );

  return {
    items,
    totalCount: count ?? 0,
    page,
    pageSize,
  };
}

export async function fetchTransactionsForStats(
  supabase: SupabaseClient,
  userId: string
): Promise<TransactionStatRow[]> {
  const { data, error } = await supabase
    .from("transactions")
    .select(TRANSACTION_STAT_COLUMNS)
    .eq("user_id", userId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => {
    const mapped = mapTransactionRow(row);
    return {
      ...mapped,
      name: null,
      note: null,
    };
  });
}

export async function fetchDebtPaymentsPage(
  supabase: SupabaseClient,
  userId: string,
  debtId: string,
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE
): Promise<DebtPaymentsPageResult> {
  const normalized = normalizePagination(page, pageSize);

  const { data, count, error } = await supabase
    .from("personal_debt_payments")
    .select(DEBT_PAYMENT_COLUMNS, { count: "exact" })
    .eq("user_id", userId)
    .eq("personal_debt_id", debtId)
    .order("payment_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(normalized.from, normalized.to);

  if (error) {
    if (error.code === "PGRST103") {
      return {
        items: [],
        totalCount: count ?? 0,
        page: normalized.page,
        pageSize: normalized.pageSize,
      };
    }
    throw new Error(error.message);
  }

  const items = ((data ?? []) as Array<Record<string, unknown>>).map(
    mapPersonalDebtPaymentRow
  );

  return {
    items,
    totalCount: count ?? 0,
    page: normalized.page,
    pageSize: normalized.pageSize,
  };
}
