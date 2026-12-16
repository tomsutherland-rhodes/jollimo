/* Jollimo Web Push service worker.
   Generic payloads only: the server sends a short line and a same-origin link;
   the notification body never carries a private message's contents. */

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {};
  }
  const title = data.title || "Jollimo";
  const url = typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "New activity on Jollimo.",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      tag: data.tag || "jollimo-alert",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        const here = new URL(client.url);
        if (here.origin === self.location.origin) {
          await client.focus();
          if ("navigate" in client) {
            try {
              await client.navigate(target);
            } catch (error) {
              // navigation can be refused for cross-document targets; opening a window below handles it
            }
          }
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});
