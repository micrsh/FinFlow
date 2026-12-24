import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";
import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";

initializeApp();

const REMINDER_DAYS = new Set([5, 3, 1, 0]);

interface WalletDoc {
  id: string;
  name: string;
  type: string;
  balance: number;
  statementDay?: number;
  dueDay?: number;
  statementOverrides?: Record<string, number>;
  isArchived?: boolean;
}

interface TxDoc {
  type: string;
  amount: number;
  date: string;
  walletId: string;
  toWalletId?: string | null;
}

function getVietnamTodayString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

function makeSafeDate(year: number, monthIndex: number, day: number): string {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const clamped = Math.min(Math.max(1, day), daysInMonth);
  const dt = new Date(year, monthIndex, clamped, 12, 0, 0);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

function addDays(dateStr: string, days: number): string {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function diffDays(startStr: string, endStr: string): number {
  return Math.round(
    (parseDate(endStr).getTime() - parseDate(startStr).getTime()) / 86_400_000,
  );
}

function formatDateVi(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))} đ`;
}

function computeDueCardReminder(
  wallet: WalletDoc,
  txs: TxDoc[],
  todayStr: string,
) {
  const currentDebt = Math.max(0, Number(wallet.balance) || 0);
  const statementDay = Math.min(31, Math.max(1, Math.round(wallet.statementDay ?? 20)));
  const dueDay = Math.min(31, Math.max(1, Math.round(wallet.dueDay ?? 5)));

  const [year, month] = todayStr.split("-").map(Number);
  const monthIdx = month - 1;
  const statementDateThisMonth = makeSafeDate(year, monthIdx, statementDay);

  let closedCycleEnd: string;
  let prevStatementBeforeClosed: string;

  if (todayStr >= statementDateThisMonth) {
    closedCycleEnd = statementDateThisMonth;
    prevStatementBeforeClosed = makeSafeDate(year, monthIdx - 1, statementDay);
  } else {
    closedCycleEnd = makeSafeDate(year, monthIdx - 1, statementDay);
    prevStatementBeforeClosed = makeSafeDate(year, monthIdx - 2, statementDay);
  }

  const closedCycleStart = addDays(prevStatementBeforeClosed, 1);

  const [cY, cM] = closedCycleEnd.split("-").map(Number);
  const cMonthIdx = cM - 1;
  const dueMonthIdx = dueDay > statementDay ? cMonthIdx : cMonthIdx + 1;
  const closedDueDate = makeSafeDate(cY, dueMonthIdx, dueDay);
  const daysUntilDue = diffDays(todayStr, closedDueDate);

  let closedExpenses = 0;
  let closedRefunds = 0;
  let paidAfterStatement = 0;

  for (const tx of txs) {
    if (tx.type === "expense" && tx.walletId === wallet.id) {
      if (tx.date >= closedCycleStart && tx.date <= closedCycleEnd) {
        closedExpenses += tx.amount;
      }
    } else if (tx.type === "income" && tx.walletId === wallet.id) {
      if (tx.date >= closedCycleStart && tx.date <= closedCycleEnd) {
        closedRefunds += tx.amount;
      }
    } else if (tx.type === "transfer" && tx.toWalletId === wallet.id) {
      if (tx.date > closedCycleEnd && tx.date <= todayStr) {
        paidAfterStatement += tx.amount;
      }
    }
  }

  const autoStatementAmount = Math.max(0, closedExpenses - closedRefunds);
  const manualOverride = wallet.statementOverrides?.[closedCycleEnd];
  const isOverridden = manualOverride != null && Number.isFinite(manualOverride);
  const statementAmount = isOverridden
    ? Math.max(0, Math.round(manualOverride))
    : autoStatementAmount;

  const rawRemaining = Math.max(0, statementAmount - paidAfterStatement);
  const remainingStatementDue = isOverridden
    ? rawRemaining
    : Math.max(0, Math.min(currentDebt, rawRemaining));

  return {
    closedCycleEnd,
    closedDueDate,
    daysUntilDue,
    remainingStatementDue,
    shouldNotify:
      remainingStatementDue > 0 && REMINDER_DAYS.has(daysUntilDue),
  };
}

/**
 * Chạy tự động lúc 08:30 sáng hằng ngày (giờ Việt Nam) để gửi Web Push FCM
 * nhắc các thẻ tín dụng sắp đến hạn thanh toán kỳ sao kê (5, 3, 1 và 0 ngày).
 */
export const notifyCreditCardDue = onSchedule(
  {
    schedule: "30 8 * * *",
    timeZone: "Asia/Ho_Chi_Minh",
    region: "asia-southeast1",
  },
  async () => {
    const db = getFirestore();
    const messaging = getMessaging();
    const todayStr = getVietnamTodayString();
    const lookbackDate = addDays(todayStr, -95);

    logger.info("Running notifyCreditCardDue", { todayStr });

    // Dùng listDocuments() để duyệt cả các user doc chỉ có subcollection
    const userRefs = await db.collection("users").listDocuments();

    for (const userRef of userRefs) {
      const tokenSnap = await userRef.collection("fcmTokens").get();
      if (tokenSnap.empty) continue;

      const tokenEntries = tokenSnap.docs
        .map((d) => ({ id: d.id, token: String(d.data().token ?? "") }))
        .filter((item) => Boolean(item.token));
      if (tokenEntries.length === 0) continue;

      const walletsSnap = await userRef.collection("wallets").get();
      const creditCards: WalletDoc[] = walletsSnap.docs
        .map((d) => ({ ...(d.data() as WalletDoc), id: d.id }))
        .filter((w) => w.type === "credit" && !w.isArchived);
      if (creditCards.length === 0) continue;

      const txSnap = await userRef
        .collection("transactions")
        .where("date", ">=", lookbackDate)
        .get();
      const txs: TxDoc[] = txSnap.docs.map((d) => d.data() as TxDoc);

      for (const card of creditCards) {
        const res = computeDueCardReminder(card, txs, todayStr);
        if (!res.shouldNotify) continue;

        const title =
          res.daysUntilDue === 0
            ? `Hôm nay đến hạn thẻ ${card.name}!`
            : `${card.name} còn ${res.daysUntilDue} ngày đến hạn`;
        const body = `Còn cần thanh toán ${formatVnd(res.remainingStatementDue)} trước ngày ${formatDateVi(res.closedDueDate)}.`;

        const tokens = tokenEntries.map((t) => t.token);
        const batchRes = await messaging.sendEachForMulticast({
          tokens,
          notification: { title, body },
          webpush: {
            notification: {
              title,
              body,
              icon: "/icons/icon-192.png",
              badge: "/icons/icon-192.png",
              tag: `cc-due-${card.id}-${res.closedCycleEnd}`,
            },
            fcmOptions: { link: "/" },
          },
          data: {
            title,
            body,
            url: "/",
            tag: `cc-due-${card.id}-${res.closedCycleEnd}`,
          },
        });

        // Tự động dọn các token đã hết hạn hoặc người dùng đã gỡ app
        const staleDeletes: Promise<unknown>[] = [];
        batchRes.responses.forEach((resp, idx) => {
          if (!resp.success) {
            const code = resp.error?.code;
            if (
              code === "messaging/registration-token-not-registered" ||
              code === "messaging/invalid-registration-token"
            ) {
              staleDeletes.push(
                userRef.collection("fcmTokens").doc(tokenEntries[idx].id).delete(),
              );
            }
          }
        });
        if (staleDeletes.length > 0) {
          await Promise.all(staleDeletes);
        }

        logger.info("Sent credit card reminder push", {
          uid: userRef.id,
          card: card.name,
          daysUntilDue: res.daysUntilDue,
          successCount: batchRes.successCount,
          failureCount: batchRes.failureCount,
        });
      }
    }
  },
);
