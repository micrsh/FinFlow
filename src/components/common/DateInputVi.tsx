import { Calendar } from "lucide-react";
import { formatDateVi } from "../../domain/format";

interface DateInputViProps {
  value: string; // YYYY-MM-DD hoặc ""
  onChange: (nextDate: string) => void;
  required?: boolean;
  emptyLabel?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Ô chọn ngày hiển thị thống nhất định dạng DD/MM/YYYY trên mọi trình duyệt (Android, iOS, Desktop),
 * đồng thời giữ nguyên trình chọn ngày gốc mượt mà của thiết bị.
 */
export function DateInputVi({
  value,
  onChange,
  required,
  emptyLabel = "DD/MM/YYYY",
  ariaLabel = "Chọn ngày",
  className = "",
}: DateInputViProps) {
  return (
    <div
      className={`relative flex h-11 w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 transition focus-within:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${className}`}
    >
      <span
        className={`tabular-nums ${
          value
            ? "font-medium text-slate-900 dark:text-slate-100"
            : "text-slate-400 dark:text-slate-500"
        }`}
      >
        {value ? formatDateVi(value) : emptyLabel}
      </span>
      <Calendar className="pointer-events-none h-4 w-4 shrink-0 text-slate-400 dark:text-slate-400" />
      <input
        type="date"
        required={required}
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onClick={(e) => {
          try {
            (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.();
          } catch {
            // Safari / một số trình duyệt mở picker tự động khi focus
          }
        }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}
