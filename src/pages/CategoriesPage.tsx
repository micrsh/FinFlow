import { Eye, EyeOff, Pencil, Plus } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Modal } from "../components/common/Modal";
import { JARS_CONFIG, JARS_ORDER } from "../constants/jars";
import { useFinance } from "../context/FinanceContext";
import type { Category, CategoryType, JarId } from "../types/finance";

const ICON_SUGGESTIONS = [
  "🍜", "☕", "🛵", "🛒", "🏠", "⚡", "🚗", "⛽", "💊", "🎉",
  "✈️", "📚", "💻", "📈", "🎁", "💰", "💼", "🌱", "🐾", "🏋️",
];

export function CategoriesPage() {
  const { data, createCategory, updateCategory } = useFinance();
  const [tab, setTab] = useState<CategoryType>("expense");
  const [showHidden, setShowHidden] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("🍜");
  const [jarId, setJarId] = useState<JarId>("NEC");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(
    () =>
      data.categories.filter(
        (c) => c.type === tab && (showHidden || !c.isHidden),
      ),
    [data.categories, tab, showHidden],
  );

  const parents = useMemo(
    () => filtered.filter((c) => c.parentId === null),
    [filtered],
  );

  const openCreate = (targetParent: Category | null) => {
    setEditing(null);
    setParentId(targetParent?.id ?? null);
    setName("");
    setIcon(targetParent?.icon ?? (tab === "expense" ? "🏷️" : "💰"));
    setJarId(targetParent?.jarId ?? "NEC");
    setModalOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setParentId(cat.parentId);
    setName(cat.name);
    setIcon(cat.icon);
    setJarId(cat.jarId ?? "NEC");
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      const assignedJar = tab === "expense" ? jarId : null;
      const color = assignedJar ? JARS_CONFIG[assignedJar].color : "#10b981";
      if (editing) {
        await updateCategory(editing.id, {
          name: name.trim(),
          icon,
          jarId: assignedJar,
          color,
        });
      } else {
        await createCategory({
          name: name.trim(),
          type: tab,
          parentId,
          jarId: assignedJar,
          icon,
          color,
          isHidden: false,
          sortOrder: data.categories.length + 1,
        });
      }
      setModalOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const toggleHidden = async (cat: Category) => {
    await updateCategory(cat.id, { isHidden: !cat.isHidden });
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Danh mục
        </h1>
        <button
          type="button"
          onClick={() => openCreate(null)}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold whitespace-nowrap text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Thêm mới
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200 p-1 dark:bg-slate-800">
          {(
            [
              { id: "expense", label: "Chi tiêu" },
              { id: "income", label: "Thu nhập" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-8 rounded-lg px-4 text-xs font-semibold whitespace-nowrap transition ${
                tab === t.id
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                  : "text-slate-700 dark:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs whitespace-nowrap text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={showHidden}
            onChange={(e) => setShowHidden(e.target.checked)}
            className="rounded accent-emerald-600"
          />
          Hiện mục đã ẩn
        </label>
      </div>

      <div className="space-y-3">
        {parents.map((p) => {
          const children = filtered.filter((c) => c.parentId === p.id);
          return (
            <div
              key={p.id}
              className={`rounded-2xl border bg-white p-4 dark:bg-slate-900 ${
                p.isHidden
                  ? "border-dashed border-slate-200 opacity-60 dark:border-slate-800"
                  : "border-slate-200 dark:border-slate-800"
              }`}
            >
              {/* Hàng tiêu đề danh mục Cha — cố định chiều cao & nút bên phải không bao giờ xuống dòng */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-lg dark:bg-slate-800">
                    {p.icon}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold leading-snug text-slate-900 dark:text-white">
                      {p.name}
                    </span>
                    {p.jarId && (
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${JARS_CONFIG[p.jarId].bgClass} ${JARS_CONFIG[p.jarId].textClass}`}
                      >
                        {p.jarId}
                      </span>
                    )}
                    {p.isHidden && (
                      <span className="shrink-0 rounded-md bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Ẩn
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openCreate(p)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-emerald-50 px-2.5 text-[11px] font-semibold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900"
                  >
                    <Plus className="h-3 w-3 shrink-0" />
                    Mục con
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    title="Chỉnh sửa"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleHidden(p)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    title={p.isHidden ? "Hiện lại" : "Ẩn danh mục"}
                  >
                    {p.isHidden ? (
                      <Eye className="h-3.5 w-3.5" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {children.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-slate-800">
                  {children.map((c) => (
                    <div
                      key={c.id}
                      className={`flex min-h-11 items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/60 ${
                        c.isHidden ? "opacity-55" : ""
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <span className="shrink-0">{c.icon}</span>
                        <span className="text-xs font-medium leading-snug text-slate-800 dark:text-slate-100">
                          {c.name}
                        </span>
                        {c.jarId && (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${JARS_CONFIG[c.jarId].bgClass} ${JARS_CONFIG[c.jarId].textClass}`}
                          >
                            {c.jarId}
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleHidden(c)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700"
                        >
                          {c.isHidden ? (
                            <Eye className="h-3 w-3" />
                          ) : (
                            <EyeOff className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? "Sửa danh mục"
            : parentId
              ? "Thêm mục con"
              : "Thêm danh mục"
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Tên danh mục
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cà phê, Điện nước..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              Biểu tượng
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ICON_SUGGESTIONS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setIcon(em)}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-lg transition ${
                    icon === em
                      ? "bg-emerald-100 ring-2 ring-emerald-500 dark:bg-emerald-950"
                      : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-800"
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>

          {tab === "expense" && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Hũ chi tiêu
              </label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {JARS_ORDER.map((id) => {
                  const jar = JARS_CONFIG[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setJarId(id)}
                      className={`rounded-xl border p-2.5 text-left text-xs transition ${
                        jarId === id
                          ? "border-emerald-500 bg-emerald-50 text-slate-900 dark:bg-emerald-950 dark:text-slate-100"
                          : "border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <span className={`font-bold whitespace-nowrap ${jar.textClass}`}>
                        {jar.shortName} ({jar.ratio}%)
                      </span>
                      <p className="mt-0.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        {jar.name}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="h-11 w-full rounded-xl bg-emerald-600 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
          >
            {busy ? "Đang lưu..." : editing ? "Cập nhật" : "Tạo danh mục"}
          </button>
        </form>
      </Modal>
    </div>
  );
}
