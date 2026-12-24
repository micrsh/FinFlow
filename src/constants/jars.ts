import type { JarId } from "../types/finance";

export interface JarDefinition {
  id: JarId;
  name: string;
  shortName: string;
  ratio: number; // Tổng = 100
  color: string;
  bgClass: string;
  textClass: string;
  description: string;
}

export const JARS_ORDER: JarId[] = ["NEC", "LTSS", "EDU", "PLAY", "FFA", "GIVE"];

export const JARS_CONFIG: Record<JarId, JarDefinition> = {
  NEC: {
    id: "NEC",
    name: "Thiết yếu",
    shortName: "NEC",
    ratio: 55,
    color: "#10b981",
    bgClass: "bg-emerald-500/15",
    textClass: "text-emerald-600 dark:text-emerald-400",
    description: "Sinh hoạt, ăn uống, hóa đơn",
  },
  LTSS: {
    id: "LTSS",
    name: "Tiết kiệm dài hạn",
    shortName: "LTSS",
    ratio: 10,
    color: "#0ea5e9",
    bgClass: "bg-sky-500/15",
    textClass: "text-sky-600 dark:text-sky-400",
    description: "Dự phòng & mua sắm lớn",
  },
  EDU: {
    id: "EDU",
    name: "Giáo dục",
    shortName: "EDU",
    ratio: 10,
    color: "#8b5cf6",
    bgClass: "bg-violet-500/15",
    textClass: "text-violet-600 dark:text-violet-400",
    description: "Học tập, sách & khóa học",
  },
  PLAY: {
    id: "PLAY",
    name: "Hưởng thụ",
    shortName: "PLAY",
    ratio: 10,
    color: "#f59e0b",
    bgClass: "bg-amber-500/15",
    textClass: "text-amber-600 dark:text-amber-400",
    description: "Giải trí, cà phê & du lịch",
  },
  FFA: {
    id: "FFA",
    name: "Tự do tài chính",
    shortName: "FFA",
    ratio: 10,
    color: "#06b6d4",
    bgClass: "bg-cyan-500/15",
    textClass: "text-cyan-600 dark:text-cyan-400",
    description: "Đầu tư & tích sản dài hạn",
  },
  GIVE: {
    id: "GIVE",
    name: "Cho đi",
    shortName: "GIVE",
    ratio: 5,
    color: "#f43f5e",
    bgClass: "bg-rose-500/15",
    textClass: "text-rose-600 dark:text-rose-400",
    description: "Quà tặng, gia đình & từ thiện",
  },
};
