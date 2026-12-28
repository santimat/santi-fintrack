"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  Loader2,
  Send,
  Smartphone,
} from "lucide-react";
import {
  removePushSubscription,
  savePushSubscription,
  sendTestPushNotification,
} from "@/app/configuraciones/actions";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type PushSupportState =
  | "checking"
  | "unsupported"
  | "ios-needs-install"
  | "missing-vapid"
  | "denied"
  | "ready";

export function usePushNotifications() {
  const vapidPublicKey =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";

  const [support, setSupport] = useState<PushSupportState>("checking");
  const [subscription, setSubscription] = useState<PushSubscription | null>(
    null
  );
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function checkSupportAndSubscription() {
      if (typeof window === "undefined") return;

      const ua = navigator.userAgent || "";
      const isIOS = /iPad|iPhone|iPod/.test(ua);
      const isStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (window.navigator as Navigator & { standalone?: boolean })
          .standalone === true;

      if (isIOS && !isStandalone) {
        await Promise.resolve();
        if (active) setSupport("ios-needs-install");
        return;
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        await Promise.resolve();
        if (active) setSupport("unsupported");
        return;
      }

      if (!vapidPublicKey) {
        await Promise.resolve();
        if (active) setSupport("missing-vapid");
        return;
      }

      if (Notification.permission === "denied") {
        await Promise.resolve();
        if (active) setSupport("denied");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        const existing = await registration.pushManager.getSubscription();
        if (active) {
          setSubscription(existing);
          setSupport("ready");
        }
      } catch {
        if (active) setSupport("unsupported");
      }
    }

    void checkSupportAndSubscription();

    return () => {
      active = false;
    };
  }, [vapidPublicKey]);

  const subscribe = useCallback(async () => {
    setError(null);
    setNotice(null);

    if (!vapidPublicKey) {
      setError("Falta configurar NEXT_PUBLIC_VAPID_PUBLIC_KEY en el servidor.");
      return false;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setSupport(permission === "denied" ? "denied" : "ready");
        setError(
          "No se otorgó permiso para notificaciones. Podés habilitarlo desde la configuración del navegador o del celu."
        );
        return false;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      await navigator.serviceWorker.ready;

      let sub = await registration.pushManager.getSubscription();
      if (!sub) {
        sub = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const json = sub.toJSON();
      const endpoint = json.endpoint ?? sub.endpoint;
      const p256dh = json.keys?.p256dh ?? "";
      const auth = json.keys?.auth ?? "";

      const res = await savePushSubscription({
        endpoint,
        p256dh,
        auth,
        userAgent: navigator.userAgent,
      });

      if (res.error) {
        setError(res.error);
        return false;
      }

      setSubscription(sub);
      setSupport("ready");
      setNotice("¡Notificaciones activadas en este dispositivo!");
      return true;
    } catch {
      setError(
        "No pudimos activar las notificaciones. Verificá que estés usando HTTPS o la app instalada."
      );
      return false;
    } finally {
      setBusy(false);
    }
  }, [vapidPublicKey]);

  const unsubscribe = useCallback(async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (subscription) {
        const endpoint = subscription.endpoint;
        await subscription.unsubscribe();
        await removePushSubscription(endpoint);
      }
      setSubscription(null);
      setNotice("Notificaciones desactivadas en este dispositivo.");
    } catch {
      setError("No pudimos desactivar las notificaciones.");
    } finally {
      setBusy(false);
    }
  }, [subscription]);

  const sendTest = useCallback(async () => {
    setError(null);
    setNotice(null);
    setTesting(true);
    try {
      const res = await sendTestPushNotification();
      if (res.error) {
        setError(res.error);
      } else {
        setNotice("Notificación de prueba enviada. Revisá tu dispositivo.");
      }
    } catch {
      setError("Error al enviar la notificación de prueba.");
    } finally {
      setTesting(false);
    }
  }, []);

  return {
    support,
    isSubscribed: Boolean(subscription),
    busy,
    testing,
    error,
    notice,
    subscribe,
    unsubscribe,
    sendTest,
  };
}

export function PushNotificationsCard() {
  const {
    support,
    isSubscribed,
    busy,
    testing,
    error,
    notice,
    subscribe,
    unsubscribe,
    sendTest,
  } = usePushNotifications();

  return (
    <section className="rounded-2xl bg-surface border border-border p-6 flex flex-col justify-between gap-4">
      <div className="flex items-start gap-3">
        <span
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
            isSubscribed
              ? "bg-income-soft text-income"
              : "bg-pill text-foreground"
          }`}
        >
          {isSubscribed ? (
            <BellRing className="h-5 w-5" />
          ) : (
            <Bell className="h-5 w-5" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-foreground">
              Notificaciones en el celu
            </h2>
            {isSubscribed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-income-soft text-income px-2 py-0.5 text-[11px] font-semibold">
                <CheckCircle2 className="h-3 w-3" />
                <span>Activas</span>
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            Recibí avisos push en tu teléfono antes de que venza cada cuota
            según los días de anticipación que elijas en tus compras.
          </p>
        </div>
      </div>

      {support === "checking" ? (
        <div className="flex items-center gap-2 text-xs text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Comprobando compatibilidad del dispositivo...</span>
        </div>
      ) : support === "ios-needs-install" ? (
        <div className="rounded-xl bg-background border border-border px-3.5 py-3 flex items-start gap-2.5 text-xs text-muted">
          <Smartphone className="h-4 w-4 text-foreground shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            En iPhone / iPad, iOS solo permite notificaciones push en la app
            instalada. Abrí FinTrack en Safari, tocá{" "}
            <span className="font-semibold text-foreground">Compartir</span> y
            elegí{" "}
            <span className="font-semibold text-foreground">
              Agregar a pantalla de inicio
            </span>
            .
          </p>
        </div>
      ) : support === "missing-vapid" ? (
        <div className="rounded-xl bg-warning-soft border border-warning/25 px-3.5 py-3 text-xs text-warning leading-relaxed">
          Falta configurar{" "}
          <code className="font-mono font-semibold">
            NEXT_PUBLIC_VAPID_PUBLIC_KEY
          </code>{" "}
          y{" "}
          <code className="font-mono font-semibold">VAPID_PRIVATE_KEY</code> en
          las variables de entorno para enviar notificaciones push.
        </div>
      ) : support === "unsupported" ? (
        <p className="text-xs text-muted">
          Este navegador no soporta notificaciones Web Push. Probá abrir
          FinTrack desde Chrome/Android o Safari instalado en iOS 16.4+.
        </p>
      ) : support === "denied" ? (
        <div className="rounded-xl bg-brand-red-soft border border-brand-red/20 px-3.5 py-2.5 text-xs text-brand-red flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Bloqueaste las notificaciones para este sitio. Habilitalas en los
            ajustes del navegador o de la app en tu teléfono y recargá la
            página.
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {isSubscribed ? (
            <>
              <button
                type="button"
                onClick={sendTest}
                disabled={testing || busy}
                className="h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-ink-soft transition-colors disabled:opacity-60 cursor-pointer"
              >
                {testing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>Enviar prueba</span>
              </button>
              <button
                type="button"
                onClick={unsubscribe}
                disabled={busy || testing}
                className="h-9 px-3.5 rounded-xl bg-pill text-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-border transition-colors disabled:opacity-60 cursor-pointer"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BellOff className="h-3.5 w-3.5 text-muted" />
                )}
                <span>Desactivar</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={subscribe}
              disabled={busy}
              className="h-10 px-4 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center gap-2 hover:bg-ink-soft active:scale-[0.99] transition-all disabled:opacity-60 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4 text-brand-red" />
              )}
              <span>Activar notificaciones en este dispositivo</span>
            </button>
          )}
        </div>
      )}

      {error ? (
        <p className="text-xs text-brand-red flex items-start gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </p>
      ) : null}

      {notice ? (
        <p className="text-xs text-income flex items-start gap-1.5 font-medium">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </p>
      ) : null}
    </section>
  );
}

export function PushReminderBanner({
  hasActiveReminders,
}: {
  hasActiveReminders: boolean;
}) {
  const { support, isSubscribed, busy, error, notice, subscribe } =
    usePushNotifications();

  if (support === "checking") return null;

  if (isSubscribed) {
    if (!hasActiveReminders) return null;
    return (
      <div className="rounded-2xl bg-income-soft/60 border border-income/20 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 text-income font-medium">
          <BellRing className="h-3.5 w-3.5 shrink-0" />
          <span>Notificaciones push activas en este dispositivo</span>
        </span>
        <Link
          href="/configuraciones"
          className="text-[11px] font-semibold text-foreground hover:underline"
        >
          Gestionar
        </Link>
      </div>
    );
  }

  if (!hasActiveReminders && support !== "ready") return null;

  if (support === "ios-needs-install") {
    return (
      <div className="rounded-2xl bg-surface border border-border px-4 py-3 flex items-start gap-2.5 text-xs text-muted">
        <Smartphone className="h-4 w-4 text-foreground shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Para recibir recordatorios en tu iPhone/iPad, instalá FinTrack en tu
          pantalla de inicio desde Safari (Compartir → Agregar a inicio).
        </p>
      </div>
    );
  }

  if (support === "missing-vapid") {
    if (!hasActiveReminders) return null;
    return (
      <div className="rounded-2xl bg-warning-soft/70 border border-warning/25 px-4 py-3 text-xs text-warning">
        Recordatorios guardados. Para recibir notificaciones push en el celu,
        configurá las claves VAPID en las variables de entorno del servidor.
      </div>
    );
  }

  if (support !== "ready") return null;

  return (
    <div className="rounded-2xl bg-surface border border-border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
          <Bell className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-semibold text-foreground">
            Recibí los recordatorios en tu celu
          </p>
          <p className="text-[11px] sm:text-xs text-muted">
            Activá las notificaciones push para que te avisemos antes de cada
            vencimiento.
          </p>
          {error ? (
            <p className="mt-1 text-[11px] text-brand-red">{error}</p>
          ) : null}
          {notice ? (
            <p className="mt-1 text-[11px] text-income font-medium">{notice}</p>
          ) : null}
        </div>
      </div>

      <button
        type="button"
        onClick={subscribe}
        disabled={busy}
        className="h-9 px-3.5 rounded-xl bg-foreground text-background text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 hover:bg-ink-soft transition-colors disabled:opacity-60 cursor-pointer"
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <BellRing className="h-3.5 w-3.5 text-brand-red" />
        )}
        <span>Activar</span>
      </button>
    </div>
  );
}
