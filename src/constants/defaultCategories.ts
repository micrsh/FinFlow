import type { Category } from "../types/finance";

export const DEFAULT_CATEGORIES: Category[] = [
  // ================= CHI TIÊU =================
  // 1. Ăn uống (NEC)
  { id: "cat_food", name: "Ăn uống", type: "expense", parentId: null, jarId: "NEC", icon: "🍜", color: "#10b981", isHidden: false, sortOrder: 1 },
  { id: "cat_food_lunch", name: "Ăn chính", type: "expense", parentId: "cat_food", jarId: "NEC", icon: "🍱", color: "#10b981", isHidden: false, sortOrder: 2 },
  { id: "cat_food_coffee", name: "Cà phê", type: "expense", parentId: "cat_food", jarId: "PLAY", icon: "☕", color: "#f59e0b", isHidden: false, sortOrder: 3 },
  { id: "cat_food_delivery", name: "Giao đồ ăn", type: "expense", parentId: "cat_food", jarId: "NEC", icon: "🛵", color: "#10b981", isHidden: false, sortOrder: 4 },
  { id: "cat_food_market", name: "Siêu thị", type: "expense", parentId: "cat_food", jarId: "NEC", icon: "🛒", color: "#10b981", isHidden: false, sortOrder: 5 },

  // 2. Nhà ở (NEC)
  { id: "cat_home", name: "Nhà ở", type: "expense", parentId: null, jarId: "NEC", icon: "🏠", color: "#0ea5e9", isHidden: false, sortOrder: 10 },
  { id: "cat_home_rent", name: "Thuê nhà", type: "expense", parentId: "cat_home", jarId: "NEC", icon: "🔑", color: "#0ea5e9", isHidden: false, sortOrder: 11 },
  { id: "cat_home_elec", name: "Điện nước", type: "expense", parentId: "cat_home", jarId: "NEC", icon: "⚡", color: "#0ea5e9", isHidden: false, sortOrder: 12 },
  { id: "cat_home_net", name: "Internet", type: "expense", parentId: "cat_home", jarId: "NEC", icon: "📶", color: "#0ea5e9", isHidden: false, sortOrder: 13 },
  { id: "cat_home_repair", name: "Gia dụng", type: "expense", parentId: "cat_home", jarId: "NEC", icon: "🔧", color: "#0ea5e9", isHidden: false, sortOrder: 14 },

  // 3. Di chuyển (NEC)
  { id: "cat_move", name: "Di chuyển", type: "expense", parentId: null, jarId: "NEC", icon: "🚗", color: "#14b8a6", isHidden: false, sortOrder: 20 },
  { id: "cat_move_fuel", name: "Xăng xe", type: "expense", parentId: "cat_move", jarId: "NEC", icon: "⛽", color: "#14b8a6", isHidden: false, sortOrder: 21 },
  { id: "cat_move_ride", name: "Grab / Taxi", type: "expense", parentId: "cat_move", jarId: "NEC", icon: "🚕", color: "#14b8a6", isHidden: false, sortOrder: 22 },
  { id: "cat_move_maint", name: "Bảo dưỡng", type: "expense", parentId: "cat_move", jarId: "NEC", icon: "🛞", color: "#14b8a6", isHidden: false, sortOrder: 23 },

  // 4. Sức khỏe (NEC)
  { id: "cat_health", name: "Sức khỏe", type: "expense", parentId: null, jarId: "NEC", icon: "💊", color: "#ef4444", isHidden: false, sortOrder: 30 },
  { id: "cat_health_med", name: "Khám bệnh", type: "expense", parentId: "cat_health", jarId: "NEC", icon: "🩺", color: "#ef4444", isHidden: false, sortOrder: 31 },
  { id: "cat_health_personal", name: "Cá nhân", type: "expense", parentId: "cat_health", jarId: "NEC", icon: "🧴", color: "#ef4444", isHidden: false, sortOrder: 32 },

  // 5. Giải trí (PLAY)
  { id: "cat_play", name: "Giải trí", type: "expense", parentId: null, jarId: "PLAY", icon: "🎉", color: "#f59e0b", isHidden: false, sortOrder: 40 },
  { id: "cat_play_hangout", name: "Đi chơi", type: "expense", parentId: "cat_play", jarId: "PLAY", icon: "🎬", color: "#f59e0b", isHidden: false, sortOrder: 41 },
  { id: "cat_play_travel", name: "Du lịch", type: "expense", parentId: "cat_play", jarId: "PLAY", icon: "✈️", color: "#f59e0b", isHidden: false, sortOrder: 42 },
  { id: "cat_play_shop", name: "Mua sắm", type: "expense", parentId: "cat_play", jarId: "PLAY", icon: "🛍️", color: "#f59e0b", isHidden: false, sortOrder: 43 },

  // 6. Giáo dục (EDU)
  { id: "cat_edu", name: "Giáo dục", type: "expense", parentId: null, jarId: "EDU", icon: "📚", color: "#8b5cf6", isHidden: false, sortOrder: 50 },
  { id: "cat_edu_course", name: "Khóa học", type: "expense", parentId: "cat_edu", jarId: "EDU", icon: "🎓", color: "#8b5cf6", isHidden: false, sortOrder: 51 },
  { id: "cat_edu_book", name: "Sách / App", type: "expense", parentId: "cat_edu", jarId: "EDU", icon: "📖", color: "#8b5cf6", isHidden: false, sortOrder: 52 },

  // 7. Mua sắm lớn (LTSS)
  { id: "cat_ltss", name: "Mua sắm lớn", type: "expense", parentId: null, jarId: "LTSS", icon: "🎯", color: "#3b82f6", isHidden: false, sortOrder: 60 },
  { id: "cat_ltss_device", name: "Công nghệ", type: "expense", parentId: "cat_ltss", jarId: "LTSS", icon: "💻", color: "#3b82f6", isHidden: false, sortOrder: 61 },
  { id: "cat_ltss_emergency", name: "Đột xuất", type: "expense", parentId: "cat_ltss", jarId: "LTSS", icon: "🛡️", color: "#3b82f6", isHidden: false, sortOrder: 62 },

  // 8. Đầu tư (FFA)
  { id: "cat_ffa", name: "Đầu tư", type: "expense", parentId: null, jarId: "FFA", icon: "📈", color: "#06b6d4", isHidden: false, sortOrder: 70 },
  { id: "cat_ffa_invest", name: "Chứng khoán", type: "expense", parentId: "cat_ffa", jarId: "FFA", icon: "💎", color: "#06b6d4", isHidden: false, sortOrder: 71 },

  // 9. Cho đi (GIVE)
  { id: "cat_give", name: "Cho đi", type: "expense", parentId: null, jarId: "GIVE", icon: "🎁", color: "#f43f5e", isHidden: false, sortOrder: 80 },
  { id: "cat_give_family", name: "Gia đình", type: "expense", parentId: "cat_give", jarId: "GIVE", icon: "❤️", color: "#f43f5e", isHidden: false, sortOrder: 81 },
  { id: "cat_give_event", name: "Quà / Tiệc", type: "expense", parentId: "cat_give", jarId: "GIVE", icon: "🧧", color: "#f43f5e", isHidden: false, sortOrder: 82 },
  { id: "cat_give_charity", name: "Từ thiện", type: "expense", parentId: "cat_give", jarId: "GIVE", icon: "🤝", color: "#f43f5e", isHidden: false, sortOrder: 83 },

  // ================= THU NHẬP =================
  { id: "cat_inc_salary", name: "Lương & Thưởng", type: "income", parentId: null, jarId: null, icon: "💰", color: "#10b981", isHidden: false, sortOrder: 100 },
  { id: "cat_inc_salary_main", name: "Lương chính", type: "income", parentId: "cat_inc_salary", jarId: null, icon: "🏦", color: "#10b981", isHidden: false, sortOrder: 101 },
  { id: "cat_inc_bonus", name: "Thưởng", type: "income", parentId: "cat_inc_salary", jarId: null, icon: "🌟", color: "#10b981", isHidden: false, sortOrder: 102 },

  { id: "cat_inc_side", name: "Thu nhập phụ", type: "income", parentId: null, jarId: null, icon: "💼", color: "#0ea5e9", isHidden: false, sortOrder: 110 },
  { id: "cat_inc_freelance", name: "Freelance", type: "income", parentId: "cat_inc_side", jarId: null, icon: "🧑‍💻", color: "#0ea5e9", isHidden: false, sortOrder: 111 },

  { id: "cat_inc_interest", name: "Tiền lãi", type: "income", parentId: null, jarId: null, icon: "🌱", color: "#06b6d4", isHidden: false, sortOrder: 120 },
  { id: "cat_inc_bank_int", name: "Lãi ngân hàng", type: "income", parentId: "cat_inc_interest", jarId: null, icon: "🏦", color: "#06b6d4", isHidden: false, sortOrder: 121 },
  { id: "cat_inc_momo_int", name: "Lãi MoMo", type: "income", parentId: "cat_inc_interest", jarId: null, icon: "✨", color: "#06b6d4", isHidden: false, sortOrder: 122 },

  { id: "cat_inc_other", name: "Thu khác", type: "income", parentId: null, jarId: null, icon: "🪙", color: "#8b5cf6", isHidden: false, sortOrder: 130 },
];
