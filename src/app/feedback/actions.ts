"use server";

import { revalidatePath } from "next/cache";
import {
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_MESSAGE_MIN_LENGTH,
  isFeedbackAdmin,
  isFeedbackStatus,
  isFeedbackType,
  sanitizeFeedbackPagePath,
  type FeedbackStatus,
  type FeedbackType,
} from "@/lib/feedback";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export interface FeedbackActionResult {
  ok: boolean;
  error?: string;
  updatedAt?: string;
}

export interface SubmitFeedbackInput {
  type: FeedbackType;
  message: string;
  pagePath?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractUserName(metadata: Record<string, unknown> | undefined): string | null {
  if (!metadata) return null;
  if (typeof metadata.full_name === "string" && metadata.full_name.trim()) {
    return metadata.full_name.trim();
  }
  if (typeof metadata.name === "string" && metadata.name.trim()) {
    return metadata.name.trim();
  }
  return null;
}

export async function submitFeedback(
  input: SubmitFeedbackInput
): Promise<FeedbackActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase no está configurado." };
  }

  if (!isFeedbackType(input?.type)) {
    return { ok: false, error: "Seleccioná un tipo de feedback válido." };
  }

  const trimmedMessage =
    typeof input.message === "string" ? input.message.trim() : "";

  if (trimmedMessage.length < FEEDBACK_MESSAGE_MIN_LENGTH) {
    return {
      ok: false,
      error: `Escribí al menos ${FEEDBACK_MESSAGE_MIN_LENGTH} caracteres para poder ayudarte mejor.`,
    };
  }

  if (trimmedMessage.length > FEEDBACK_MESSAGE_MAX_LENGTH) {
    return {
      ok: false,
      error: `El mensaje no puede superar los ${FEEDBACK_MESSAGE_MAX_LENGTH} caracteres.`,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      error: "Necesitás iniciar sesión para enviar feedback.",
    };
  }

  const pagePath = sanitizeFeedbackPagePath(input.pagePath);
  const userName = extractUserName(user.user_metadata);

  const { error } = await supabase.from("user_feedback").insert({
    user_id: user.id,
    user_email: user.email ?? null,
    user_name: userName,
    type: input.type,
    message: trimmedMessage,
    page_path: pagePath,
  });

  if (error) {
    return {
      ok: false,
      error: "No pudimos enviar tu feedback. Intentá nuevamente en unos segundos.",
    };
  }

  revalidatePath("/feedback");
  return { ok: true };
}

export async function updateFeedbackStatus(
  id: string,
  status: FeedbackStatus
): Promise<FeedbackActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase no está configurado." };
  }

  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    return { ok: false, error: "Identificador de feedback inválido." };
  }

  if (!isFeedbackStatus(status)) {
    return { ok: false, error: "Estado de feedback inválido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  if (!isFeedbackAdmin(user.email)) {
    return { ok: false, error: "No tenés permisos para modificar el estado." };
  }

  const updatedAt = new Date().toISOString();

  const { error } = await supabase
    .from("user_feedback")
    .update({ status, updated_at: updatedAt })
    .eq("id", id);

  if (error) {
    return {
      ok: false,
      error: "No se pudo actualizar el estado del feedback.",
    };
  }

  revalidatePath("/feedback");
  return { ok: true, updatedAt };
}

export async function deleteFeedbackItem(
  id: string
): Promise<FeedbackActionResult> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Supabase no está configurado." };
  }

  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    return { ok: false, error: "Identificador de feedback inválido." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  if (!isFeedbackAdmin(user.email)) {
    return { ok: false, error: "No tenés permisos para eliminar este feedback." };
  }

  const { error } = await supabase
    .from("user_feedback")
    .delete()
    .eq("id", id);

  if (error) {
    return {
      ok: false,
      error: "No se pudo eliminar el feedback.",
    };
  }

  revalidatePath("/feedback");
  return { ok: true };
}
