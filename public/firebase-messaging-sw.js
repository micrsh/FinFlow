/* Service Worker chuyên trách nhận thông báo Web Push nền từ Firebase Cloud Messaging (FCM).
 * Chạy trên scope riêng /firebase-cloud-messaging-push-scope để không xung đột với VitePWA sw.js.
 */

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { title: "FinFlow", body: event.data?.text?.() || "" } };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || "FinFlow — Nhắc hạn thẻ tín dụng";
  const body =
    notif.body ||
    data.body ||
    "Bạn có thẻ tín dụng sắp đến hạn thanh toán kỳ sao kê.";

  const options = {
    body,
    icon: notif.icon || "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: data.tag || "finflow-cc-due",
    renotify: true,
    data: {
      url: data.url || "/",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification && event.notification.data && event.notification.data.url) || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
