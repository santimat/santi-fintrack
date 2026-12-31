"use server";

import { revalidatePath } from "next/cache";
import { getTodayArgentinaIsoDate } from "@/lib/format";
import {
  computePersonalDebtState,
  mapPersonalDebtPaymentRow,
  mapPersonalDebtRow,
  parsePersonalDebtDirection,
  roundMoney,
  splitPaymentAndSurplus,
  type PersonalDebtDirection,
} from "@/lib/personal-debts";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { parseCurrency, type Currency } from "@/lib/wallets";

export interface PersonalDebtActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export interface RecordPersonalDebtPaymentInput {
  debtId: string;
  paymentDate?: string;
  paidAmount: number;
  paidCurrency: Currency;
  exchangeRate?: number | null;
  impactWallet?: boolean;
  walletId?: string | null;
  reserveId?: string | null;
  surplusWalletId?: string | null;
  surplusReserveId?: string | null;
  note?: string | null;
}

function revalidatePersonalDebtPaths() {
  revalidatePath("/");
  revalidatePath("/deudas", "layout");
  revalidatePath("/billeteras", "layout");
  revalidatePath("/reservas", "layout");
  revalidatePath("/ingresos", "layout");
  revalidatePath("/gastos", "layout");
}

function parsePositiveNumber(raw: FormDataEntryValue | null): number | null {
  const text = String(raw ?? "")
    .trim()
    .replace(",", ".");
  if (!text) return null;
  const num = Number(text);
  if (!Number.isFinite(num) || num <= 0) return null;
  return roundMoney(num);
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validatePersonalDebtForm(formData: FormData) {
  const direction: PersonalDebtDirection = parsePersonalDebtDirection(
    String(formData.get("direction") ?? "receivable")
  );
  const personName = String(formData.get("person_name") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const totalAmount = parsePositiveNumber(formData.get("total_amount"));
  const currency: Currency = parseCurrency(
    String(formData.get("currency") ?? "ARS")
  );
  const originDate = String(formData.get("origin_date") ?? "").trim();
  const rawDueDate = String(formData.get("due_date") ?? "").trim();
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!personName) {
    return { error: "Escribí el nombre de la persona." } as const;
  }
  if (!title) {
    return { error: "Escribí un concepto o motivo para la deuda." } as const;
  }
  if (!totalAmount) {
    return { error: "Ingresá un monto total válido mayor a 0." } as const;
  }
  if (!isIsoDate(originDate)) {
    return { error: "Indicá una fecha de origen válida." } as const;
  }
  if (rawDueDate && !isIsoDate(rawDueDate)) {
    return { error: "Indicá una fecha límite válida." } as const;
  }

  return {
    error: null,
    data: {
      direction,
      person_name: personName,
      title,
      total_amount: totalAmount,
      currency,
      origin_date: originDate,
      due_date: rawDueDate || null,
      note,
    },
  } as const;
}

export async function createPersonalDebt(
  _prevState: PersonalDebtActionState,
  formData: FormData
): Promise<PersonalDebtActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const parsed = validatePersonalDebtForm(formData);
  if (parsed.error) {
    return { status: "error", message: parsed.error };
  }

  const recordInitialTransaction =
    String(formData.get("record_initial_transaction") ?? "false") === "true";
  const initialWalletId =
    String(formData.get("initial_wallet_id") ?? "").trim() || null;
  const initialReserveId =
    String(formData.get("initial_reserve_id") ?? "").trim() || null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tu sesión venció. Volvé a iniciar sesión.",
    };
  }

  let initialTransactionId: string | null = null;

  if (recordInitialTransaction && initialWalletId) {
    const isReceivable = parsed.data.direction === "receivable";
    const txPayload = {
      user_id: user.id,
      type: (isReceivable ? "expense" : "income") as "income" | "expense",
      name: `${parsed.data.title} (${parsed.data.person_name})`,
      category: "Deudas personales",
      currency: parsed.data.currency,
      amount: parsed.data.total_amount,
      from_wallet_id: isReceivable ? initialWalletId : null,
      from_reserve_id: isReceivable ? initialReserveId : null,
      to_wallet_id: isReceivable ? null : initialWalletId,
      to_reserve_id: isReceivable ? null : initialReserveId,
      transaction_date: parsed.data.origin_date,
      note: parsed.data.note,
    };

    const { data: createdTx, error: txError } = await supabase
      .from("transactions")
      .insert(txPayload)
      .select("id")
      .single();

    if (txError || !createdTx?.id) {
      return {
        status: "error",
        message: "No se pudo registrar la transacción inicial en la billetera.",
      };
    }

    initialTransactionId = String(createdTx.id);
  }

  const { error } = await supabase.from("personal_debts").insert({
    user_id: user.id,
    ...parsed.data,
    initial_transaction_id: initialTransactionId,
  });

  if (error) {
    if (initialTransactionId) {
      await supabase
        .from("transactions")
        .delete()
        .eq("id", initialTransactionId)
        .eq("user_id", user.id);
    }
    return {
      status: "error",
      message: "No se pudo guardar la deuda personal.",
    };
  }

  revalidatePersonalDebtPaths();
  return { status: "success", message: "Deuda personal registrada." };
}

export async function updatePersonalDebt(
  _prevState: PersonalDebtActionState,
  formData: FormData
): Promise<PersonalDebtActionState> {
  if (!isSupabaseConfigured()) {
    return { status: "error", message: "Supabase no está configurado." };
  }

  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return {
      status: "error",
      message: "Falta el identificador de la deuda personal.",
    };
  }

  const parsed = validatePersonalDebtForm(formData);
  if (parsed.error) {
    return { status: "error", message: parsed.error };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      status: "error",
      message: "Tu sesión venció. Volvé a iniciar sesión.",
    };
  }

  const [debtRes, paymentsRes] = await Promise.all([
    supabase
      .from("personal_debts")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select("applied_amount")
      .eq("personal_debt_id", id)
      .eq("user_id", user.id),
  ]);

  if (debtRes.error || !debtRes.data) {
    return { status: "error", message: "No se encontró la deuda personal." };
  }

  const currentDebt = mapPersonalDebtRow(debtRes.data as Record<string, unknown>);
  const alreadyPaid = roundMoney(
    (paymentsRes.data ?? []).reduce(
      (sum, row) => sum + Number(row.applied_amount ?? 0),
      0
    )
  );

  if (parsed.data.total_amount < alreadyPaid) {
    return {
      status: "error",
      message: "El monto total no puede ser menor a lo ya pagado.",
    };
  }

  let nextStatus = currentDebt.status;
  let nextForgivenAmount = currentDebt.forgiven_amount;
  let nextForgivenAt = currentDebt.forgiven_at;

  if (currentDebt.status !== "forgiven") {
    if (parsed.data.total_amount === alreadyPaid) {
      nextStatus = "settled";
    } else if (currentDebt.status === "settled" && parsed.data.total_amount > alreadyPaid) {
      nextStatus = "active";
    }
    nextForgivenAmount = 0;
    nextForgivenAt = null;
  }

  const { error } = await supabase
    .from("personal_debts")
    .update({
      ...parsed.data,
      status: nextStatus,
      forgiven_amount: nextForgivenAmount,
      forgiven_at: nextForgivenAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) {
    return {
      status: "error",
      message: "No se pudo actualizar la deuda personal.",
    };
  }

  revalidatePersonalDebtPaths();
  return { status: "success", message: "Deuda personal actualizada." };
}

export async function recordPersonalDebtPayment(
  input: RecordPersonalDebtPaymentInput
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const paidAmount = roundMoney(Number(input.paidAmount));
  if (!input.debtId || !Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { error: "Ingresá un monto de pago válido mayor a 0." };
  }

  const impactWallet = input.impactWallet !== false;
  if (impactWallet && !input.walletId) {
    return { error: "Elegí una billetera para registrar el pago." };
  }

  const rawDate = input.paymentDate?.trim() ?? "";
  const paymentDate = isIsoDate(rawDate) ? rawDate : getTodayArgentinaIsoDate();
  const paidCurrency = parseCurrency(input.paidCurrency);
  const note = input.note?.trim() || null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const [debtRes, paymentsRes] = await Promise.all([
    supabase
      .from("personal_debts")
      .select("*")
      .eq("id", input.debtId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select("*")
      .eq("personal_debt_id", input.debtId)
      .eq("user_id", user.id),
  ]);

  if (debtRes.error || !debtRes.data) {
    return { error: "No se encontró la deuda personal." };
  }

  const debt = mapPersonalDebtRow(debtRes.data as Record<string, unknown>);
  const existingPayments = (paymentsRes.data ?? []).map((row) =>
    mapPersonalDebtPaymentRow(row as Record<string, unknown>)
  );
  const currentState = computePersonalDebtState(debt, existingPayments);

  if (currentState.effectiveStatus === "forgiven") {
    return { error: "Esta deuda fue condonada. Reabrila antes de registrar pagos." };
  }
  if (currentState.remainingAmount <= 0) {
    return { error: "Esta deuda ya está saldada." };
  }

  const isCrossCurrency = paidCurrency !== debt.currency;
  const rawRate = input.exchangeRate !== undefined && input.exchangeRate !== null
    ? Number(input.exchangeRate)
    : null;

  if (isCrossCurrency && (!rawRate || !Number.isFinite(rawRate) || rawRate <= 0)) {
    return {
      error: "Indicá una cotización válida mayor a 0 para convertir entre ARS y USD.",
    };
  }

  const exchangeRate = isCrossCurrency && rawRate ? Math.round(rawRate * 10000) / 10000 : null;
  const split = splitPaymentAndSurplus(
    paidAmount,
    paidCurrency,
    debt.currency,
    exchangeRate,
    currentState.remainingAmount
  );

  if (split.appliedInDebtCurrency <= 0) {
    return { error: "El monto convertido es demasiado bajo para aplicar a la deuda." };
  }

  let mainTransactionId: string | null = null;
  let surplusTransactionId: string | null = null;
  const isReceivable = debt.direction === "receivable";

  if (impactWallet && input.walletId) {
    const mainTxPayload = {
      user_id: user.id,
      type: (isReceivable ? "income" : "expense") as "income" | "expense",
      name: `${debt.title} (${debt.person_name})`,
      category: "Deudas personales",
      currency: paidCurrency,
      amount: split.debtPortionInPaidCurrency,
      from_wallet_id: isReceivable ? null : input.walletId,
      from_reserve_id: isReceivable ? null : input.reserveId || null,
      to_wallet_id: isReceivable ? input.walletId : null,
      to_reserve_id: isReceivable ? input.reserveId || null : null,
      transaction_date: paymentDate,
      note,
    };

    const { data: createdMainTx, error: mainTxError } = await supabase
      .from("transactions")
      .insert(mainTxPayload)
      .select("id")
      .single();

    if (mainTxError || !createdMainTx?.id) {
      return { error: "No se pudo registrar la transacción del pago en la billetera." };
    }

    mainTransactionId = String(createdMainTx.id);

    if (split.hasSurplus && split.surplusInPaidCurrency > 0) {
      const targetSurplusWalletId = input.surplusWalletId || input.walletId;
      const targetSurplusReserveId = input.surplusWalletId
        ? input.surplusReserveId || null
        : input.surplusReserveId !== undefined
          ? input.surplusReserveId || null
          : input.reserveId || null;

      const surplusTxPayload = {
        user_id: user.id,
        type: (isReceivable ? "income" : "expense") as "income" | "expense",
        name: `Redondeo · ${debt.title} (${debt.person_name})`,
        category: "Deudas personales",
        currency: paidCurrency,
        amount: split.surplusInPaidCurrency,
        from_wallet_id: isReceivable ? null : targetSurplusWalletId,
        from_reserve_id: isReceivable ? null : targetSurplusReserveId,
        to_wallet_id: isReceivable ? targetSurplusWalletId : null,
        to_reserve_id: isReceivable ? targetSurplusReserveId : null,
        transaction_date: paymentDate,
        note,
      };

      const { data: createdSurplusTx, error: surplusTxError } = await supabase
        .from("transactions")
        .insert(surplusTxPayload)
        .select("id")
        .single();

      if (surplusTxError || !createdSurplusTx?.id) {
        await supabase
          .from("transactions")
          .delete()
          .eq("id", mainTransactionId)
          .eq("user_id", user.id);
        return { error: "No se pudo registrar la transacción del sobrante." };
      }

      surplusTransactionId = String(createdSurplusTx.id);
    }
  }

  const { error: paymentError } = await supabase
    .from("personal_debt_payments")
    .insert({
      user_id: user.id,
      personal_debt_id: debt.id,
      payment_date: paymentDate,
      paid_amount: paidAmount,
      paid_currency: paidCurrency,
      exchange_rate: exchangeRate,
      applied_amount: split.appliedInDebtCurrency,
      surplus_amount: split.surplusInPaidCurrency,
      transaction_id: mainTransactionId,
      surplus_transaction_id: surplusTransactionId,
      note,
    });

  if (paymentError) {
    const rollbackIds = [mainTransactionId, surplusTransactionId].filter(
      (txId): txId is string => Boolean(txId)
    );
    if (rollbackIds.length > 0) {
      await supabase
        .from("transactions")
        .delete()
        .in("id", rollbackIds)
        .eq("user_id", user.id);
    }
    return { error: "No se pudo guardar el pago de deuda." };
  }

  const nextPaidTotal = roundMoney(
    currentState.paidAmount + split.appliedInDebtCurrency
  );
  if (nextPaidTotal >= debt.total_amount && debt.status !== "settled") {
    await supabase
      .from("personal_debts")
      .update({
        status: "settled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", debt.id)
      .eq("user_id", user.id);
  }

  revalidatePersonalDebtPaths();
  return { error: null };
}

export async function forgivePersonalDebt(
  debtId: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }
  if (!debtId) {
    return { error: "Falta el identificador de la deuda." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const [debtRes, paymentsRes] = await Promise.all([
    supabase
      .from("personal_debts")
      .select("*")
      .eq("id", debtId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select("*")
      .eq("personal_debt_id", debtId)
      .eq("user_id", user.id),
  ]);

  if (debtRes.error || !debtRes.data) {
    return { error: "No se encontró la deuda personal." };
  }

  const debt = mapPersonalDebtRow(debtRes.data as Record<string, unknown>);
  const payments = (paymentsRes.data ?? []).map((row) =>
    mapPersonalDebtPaymentRow(row as Record<string, unknown>)
  );
  const state = computePersonalDebtState(debt, payments);
  const now = new Date().toISOString();

  const { error } = await supabase
    .from("personal_debts")
    .update({
      status: "forgiven",
      forgiven_amount: state.remainingAmount,
      forgiven_at: now,
      updated_at: now,
    })
    .eq("id", debtId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo condonar la deuda." };
  }

  revalidatePersonalDebtPaths();
  return { error: null };
}

export async function reopenPersonalDebt(
  debtId: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }
  if (!debtId) {
    return { error: "Falta el identificador de la deuda." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const [debtRes, paymentsRes] = await Promise.all([
    supabase
      .from("personal_debts")
      .select("*")
      .eq("id", debtId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select("applied_amount")
      .eq("personal_debt_id", debtId)
      .eq("user_id", user.id),
  ]);

  if (debtRes.error || !debtRes.data) {
    return { error: "No se encontró la deuda personal." };
  }

  const debt = mapPersonalDebtRow(debtRes.data as Record<string, unknown>);
  const paidAmount = roundMoney(
    (paymentsRes.data ?? []).reduce(
      (sum, row) => sum + Number(row.applied_amount ?? 0),
      0
    )
  );
  const nextStatus = paidAmount >= debt.total_amount ? "settled" : "active";

  const { error } = await supabase
    .from("personal_debts")
    .update({
      status: nextStatus,
      forgiven_amount: 0,
      forgiven_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", debtId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo reabrir la deuda." };
  }

  revalidatePersonalDebtPaths();
  return { error: null };
}

export async function deletePersonalDebtPayment(
  paymentId: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }
  if (!paymentId) {
    return { error: "Falta el identificador del pago." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { data: paymentRow, error: fetchError } = await supabase
    .from("personal_debt_payments")
    .select("id, personal_debt_id, transaction_id, surplus_transaction_id")
    .eq("id", paymentId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (fetchError || !paymentRow) {
    return { error: "No se encontró el pago de deuda." };
  }

  const debtId = String(paymentRow.personal_debt_id);
  const txId = paymentRow.transaction_id ? String(paymentRow.transaction_id) : null;
  const surplusTxId = paymentRow.surplus_transaction_id
    ? String(paymentRow.surplus_transaction_id)
    : null;

  if (txId) {
    const { error: txDeleteError } = await supabase
      .from("transactions")
      .delete()
      .eq("id", txId)
      .eq("user_id", user.id);

    if (txDeleteError) {
      return { error: "No se pudo revertir la transacción vinculada al pago." };
    }
  } else {
    const { error: deleteError } = await supabase
      .from("personal_debt_payments")
      .delete()
      .eq("id", paymentId)
      .eq("user_id", user.id);

    if (deleteError) {
      return { error: "No se pudo eliminar el pago de deuda." };
    }
  }

  if (surplusTxId) {
    await supabase
      .from("transactions")
      .delete()
      .eq("id", surplusTxId)
      .eq("user_id", user.id);
  }

  const [debtRes, remainingPaymentsRes] = await Promise.all([
    supabase
      .from("personal_debts")
      .select("id, status, total_amount")
      .eq("id", debtId)
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("personal_debt_payments")
      .select("applied_amount")
      .eq("personal_debt_id", debtId)
      .eq("user_id", user.id),
  ]);

  if (debtRes.data && debtRes.data.status === "settled") {
    const newPaidTotal = roundMoney(
      (remainingPaymentsRes.data ?? []).reduce(
        (sum, row) => sum + Number(row.applied_amount ?? 0),
        0
      )
    );
    if (newPaidTotal < Number(debtRes.data.total_amount ?? 0)) {
      await supabase
        .from("personal_debts")
        .update({
          status: "active",
          updated_at: new Date().toISOString(),
        })
        .eq("id", debtId)
        .eq("user_id", user.id);
    }
  }

  revalidatePersonalDebtPaths();
  return { error: null };
}

export async function deletePersonalDebt(
  debtId: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }
  if (!debtId) {
    return { error: "Falta el identificador de la deuda." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  // Solo se elimina la fila de personal_debts (personal_debt_payments cae por CASCADE),
  // preservando intactas las transacciones históricas ya asentadas en las billeteras.
  const { error } = await supabase
    .from("personal_debts")
    .delete()
    .eq("id", debtId)
    .eq("user_id", user.id);

  if (error) {
    return { error: "No se pudo eliminar la deuda personal." };
  }

  revalidatePersonalDebtPaths();
  return { error: null };
}
