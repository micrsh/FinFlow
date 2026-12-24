import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
} from "firebase/messaging";
import { app, isFirebaseConfigured } from "./firebase";

const LOCAL_TOKEN_KEY = "finflow_fcm_token_v1";
const PUSH_SW_URL = "/firebase-messaging-sw.js";
const PUSH_SW_SCOPE = "/firebase-cloud-messaging-push-scope";

export const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY ?? "").trim();

export function isVapidConfigured(): boolean {
  return Boolean(isFirebaseConfigured && app && vapidKey);
}

export function getSavedDeviceToken(): string | null {
  try {
    return localStorage.getItem(LOCAL_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function detectDevicePlatform(): string {
  if (typeof navigator === "undefined") return "web";
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return "android_pwa";
  if (/iphone|ipad|ipod/i.test(ua)) return "ios_pwa";
  return "desktop_web";
}

async function getOrRegisterPushSw(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Trình duyệt không hỗ trợ Service Worker.");
  }
  const reg = await navigator.serviceWorker.register(PUSH_SW_URL, {
    scope: PUSH_SW_SCOPE,
  });
  return reg;
}

export async function enableWebPush(): Promise<{
  token: string;
  platform: string;
}> {
  if (!isFirebaseConfigured || !app) {
    throw new Error("Ứng dụng đang ở chế độ Cục bộ, cần đăng nhập Firebase để bật Push.");
  }
  if (!vapidKey) {
    throw new Error(
      "Thiếu VITE_FIREBASE_VAPID_KEY trong .env. Lấy tại Firebase Console → Project Settings → Cloud Messaging → Web Push certificates.",
    );
  }
  if (typeof Notification === "undefined") {
    throw new Error(
      "Thiết bị chưa hỗ trợ thông báo Web Push (trên iPhone cần 'Thêm vào MH chính' trước).",
    );
  }

  const supported = await isSupported();
  if (!supported) {
    throw new Error("Trình duyệt hiện tại không hỗ trợ Firebase Cloud Messaging.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Bạn chưa cấp quyền hiển thị thông báo cho trình duyệt.");
  }

  const swReg = await getOrRegisterPushSw();
  const messaging = getMessaging(app);

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: swReg,
  });
  if (!token) {
    throw new Error("Không lấy được mã thiết bị FCM. Vui lòng thử lại.");
  }

  localStorage.setItem(LOCAL_TOKEN_KEY, token);

  // Khi đang mở app mà có push đến, hiển thị ngay thông báo
  onMessage(messaging, (payload) => {
    const title =
      payload.notification?.title ?? "FinFlow — Nhắc hạn thẻ tín dụng";
    const body = payload.notification?.body ?? "";
    void swReg.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "finflow-cc-due",
    });
  });

  return { token, platform: detectDevicePlatform() };
}

export async function disableWebPush(): Promise<string | null> {
  const prevToken = getSavedDeviceToken();
  localStorage.removeItem(LOCAL_TOKEN_KEY);

  if (app && (await isSupported())) {
    try {
      const messaging = getMessaging(app);
      await deleteToken(messaging);
    } catch {
      // Bỏ qua nếu token đã hết hạn sẵn
    }
  }
  return prevToken;
}

export async function sendLocalTestNotification(
  title: string,
  body: string,
): Promise<void> {
  if (typeof Notification === "undefined") {
    throw new Error("Trình duyệt không hỗ trợ Notification.");
  }
  if (Notification.permission !== "granted") {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      throw new Error("Vui lòng cấp quyền thông báo cho trình duyệt.");
    }
  }

  if ("serviceWorker" in navigator) {
    const swReg = await getOrRegisterPushSw();
    await swReg.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "finflow-test",
    });
    return;
  }

  new Notification(title, { body, icon: "/icons/icon-192.png" });
}
