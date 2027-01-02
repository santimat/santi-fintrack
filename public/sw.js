self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload = {
    title: "FinTrack",
    body: "Tenés un vencimiento próximo en tus cuotas.",
    url: "/reservas",
    tag: "fintrack-reminder",
    icon: "/icons/icon-192.png",
  };

  try {
    const parsed = event.data.json();
    payload = { ...payload, ...parsed };
  } catch {
    const text = event.data.text();
    if (text) payload.body = text;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon || "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag || "fintrack-reminder",
      vibrate: [100, 50, 100],
      data: {
        url: payload.url || "/reservas",
      },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/reservas";
  const resolvedUrl = new URL(targetUrl, self.location.origin).href;
  const wantsFeedback = targetUrl.includes("feedback=1");

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            return client.focus().then((focused) => {
              const target = focused || client;
              if (wantsFeedback && typeof target.postMessage === "function") {
                target.postMessage({ type: "OPEN_FEEDBACK_MODAL" });
              }
              if ("navigate" in target && target.url !== resolvedUrl) {
                return target.navigate(targetUrl).then((navigated) => {
                  if (
                    wantsFeedback &&
                    navigated &&
                    typeof navigated.postMessage === "function"
                  ) {
                    navigated.postMessage({ type: "OPEN_FEEDBACK_MODAL" });
                  }
                  return navigated;
                });
              }
              return target;
            });
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
