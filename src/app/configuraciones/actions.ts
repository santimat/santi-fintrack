"use server";

import { revalidatePath } from "next/cache";
import { getVapidConfig, sendWebPushToSubscriptions } from "@/lib/push";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function savePushSubscription(input: {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string;
}): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const endpoint = input.endpoint.trim();
  const p256dh = input.p256dh.trim();
  const auth = input.auth.trim();

  if (!endpoint || !p256dh || !auth) {
    return { error: "Suscripción push inválida." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      user_agent: input.userAgent?.slice(0, 300) || null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id,endpoint" }
  );

  if (error) {
    return { error: "No se pudo guardar la suscripción de notificaciones." };
  }

  revalidatePath("/configuraciones");
  revalidatePath("/cuotas");
  revalidatePath("/reservas", "layout");
  return { error: null };
}

export async function removePushSubscription(
  endpoint: string
): Promise<{ error: string | null }> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  const cleanEndpoint = endpoint.trim();
  if (!cleanEndpoint) {
    return { error: null };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció." };
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", cleanEndpoint);

  if (error) {
    return { error: "No se pudo desactivar la notificación en el servidor." };
  }

  revalidatePath("/configuraciones");
  revalidatePath("/cuotas");
  revalidatePath("/reservas", "layout");
  return { error: null };
}

export async function sendTestPushNotification(): Promise<{
  error: string | null;
  sentCount?: number;
}> {
  if (!isSupabaseConfigured()) {
    return { error: "Supabase no está configurado." };
  }

  if (!getVapidConfig().configured) {
    return {
      error: "Las notificaciones no están disponibles en este momento.",
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Tu sesión venció. Volvé a iniciar sesión." };
  }

  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, user_id, endpoint, p256dh, auth")
    .eq("user_id", user.id);

  if (error || !subs || subs.length === 0) {
    return {
      error:
        "No hay dispositivos registrados. Activá las notificaciones primero.",
    };
  }

  const result = await sendWebPushToSubscriptions(subs, {
    title: "FinTrack · Notificaciones activas",
    body: "¡Todo listo! Te avisaremos en tu celu antes de cada vencimiento de cuotas.",
    url: "/cuotas",
    tag: "fintrack-test",
  });

  if (result.expiredSubscriptionIds.length > 0) {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", user.id)
      .in("id", result.expiredSubscriptionIds);
  }

  if (result.sentCount === 0) {
    return {
      error:
        "No se pudo enviar la notificación de prueba. Probá desactivar y volver a activar las notificaciones.",
    };
  }

  return { error: null, sentCount: result.sentCount };
}
