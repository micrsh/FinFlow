import type { KeyboardEvent } from "react";
import { formatCommaDigits } from "../../domain/format";

interface AmountInputProps {
  value: string;
  onChange: (formattedValue: string) => void;
  required?: boolean;
  autoFocus?: boolean;
  className?: string;
  ariaLabel?: string;
}

const ALLOWED_KEYS = new Set([
  "Backspace",
  "Delete",
  "ArrowLeft",
  "ArrowRight",
  "Tab",
  "Home",
  "End",
  "Enter",
]);

/**
 * Ô nhập số tiền VNĐ chuẩn:
 * - Chỉ cho phép nhập chữ số (không cho nhập chữ/ký tự đặc biệt)
 * - Tự động tách hàng nghìn bằng dấu phẩy: 50,000 / 100,000
 * - Không hiển thị placeholder thừa
 */
export function AmountInput({
  value,
  onChange,
  required,
  autoFocus,
  className = "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-900 tabular-nums outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
  ariaLabel = "Số tiền VNĐ",
}: AmountInputProps) {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (ALLOWED_KEYS.has(e.key)) return;
    if (!/^\d$/.test(e.key)) {
      e.preventDefault();
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9,]*"
      autoComplete="off"
      autoFocus={autoFocus}
      required={required}
      aria-label={ariaLabel}
      value={value}
      onKeyDown={handleKeyDown}
      onChange={(e) => onChange(formatCommaDigits(e.target.value))}
      className={className}
    />
  );
}
