import { useEffect, useState } from "react";
import { toLocalDateString } from "../domain/format";

/**
 * Tự động cập nhật ngày hiện tại (YYYY-MM-DD) khi người dùng mở lại PWA sang ngày mới,
 * giúp lãi tiết kiệm & Túi Thần Tài tự động nhảy theo ngày mà không cần F5.
 */
export function useTodayString(): string {
  const [today, setToday] = useState(() => toLocalDateString());

  useEffect(() => {
    const sync = () => {
      const now = toLocalDateString();
      setToday((prev) => (prev === now ? prev : now));
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") sync();
    };

    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVisibility);
    const timer = window.setInterval(sync, 60_000);

    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(timer);
    };
  }, []);

  return today;
}
