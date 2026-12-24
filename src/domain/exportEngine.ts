import type { Category, FinanceData, Transaction, Wallet } from "../types/finance";

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const TX_TYPE_LABELS = {
  expense: "Chi tiêu",
  income: "Thu nhập",
  transfer: "Chuyển khoản nội bộ",
} as const;

export function exportTransactionsToCsv(
  transactions: Transaction[],
  wallets: Wallet[],
  categories: Category[],
): string {
  const walletMap = new Map(wallets.map((w) => [w.id, w.name]));
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const headers = [
    "Ngày",
    "Loại giao dịch",
    "Số tiền (VNĐ)",
    "Ví nguồn",
    "Ví đích",
    "Danh mục cha",
    "Danh mục con",
    "Hũ",
    "Ghi chú",
  ];

  const rows = transactions.map((tx) => {
    const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
    const parent = cat?.parentId ? catMap.get(cat.parentId) : cat;
    const child = cat?.parentId ? cat : undefined;

    return [
      tx.date,
      TX_TYPE_LABELS[tx.type],
      tx.amount,
      walletMap.get(tx.walletId) ?? tx.walletId,
      tx.toWalletId ? walletMap.get(tx.toWalletId) ?? tx.toWalletId : "",
      parent?.name ?? "",
      child?.name ?? "",
      tx.jarId ?? "",
      tx.note ?? "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Thêm UTF-8 BOM để mở trực tiếp tiếng Việt không lỗi font trên Excel
  return "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\n");
}

export function exportFinanceDataToJson(data: FinanceData): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "FinFlow",
      version: 1,
      data,
    },
    null,
    2,
  );
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
