import { z } from "zod";

/** Rương cuối bài: mỗi loại có hệ số thưởng và xác suất (xác suất riêng khi bài đạt ngưỡng chính xác). */
export const ChestTierSchema = z.object({
  id: z.string().min(1),
  name_vi: z.string().min(1),
  mult: z.number().positive(),
  weight: z.number().nonnegative(),
  weight_perfect: z.number().nonnegative(),
});
export type ChestTier = z.infer<typeof ChestTierSchema>;
export const DEFAULT_CHEST_TIERS: ChestTier[] = [
  { id: "BRONZE", name_vi: "Rương Đồng", mult: 1, weight: 70, weight_perfect: 35 },
  { id: "GOLD", name_vi: "Rương Vàng", mult: 1.5, weight: 26, weight_perfect: 45 },
  { id: "LEGEND", name_vi: "Rương Huyền thoại", mult: 2.5, weight: 4, weight_perfect: 20 },
];

/** app_config — mọi hằng số kinh tế/level nằm ở đây (US-0.7). Giá trị mặc định theo PRD §5–6. */
export const EconomySchema = z.object({
  xp_per_correct: z.number().int().nonnegative(),
  combo_step: z.number().int().nonnegative(),
  combo_cap: z.number().int().nonnegative(),
  stage_xp: z.number().int().nonnegative(),
  stage_coins: z.number().int().nonnegative(),
  chest_xp: z.number().int().nonnegative(),
  chest_coins: z.number().int().nonnegative(),
  chest_accuracy_bonus: z.number().int().nonnegative(),
  chest_accuracy_threshold: z.number().min(0).max(1),
  daily_coin_cap: z.number().int().positive(),
  review_cap_session: z.number().int().nonnegative(),
  streak_milestones: z.record(z.string().regex(/^\d+$/), z.number().int().nonnegative()),
  shield_price_coins: z.number().int().positive(),
  shield_max: z.number().int().nonnegative(),
  duplicate_gift_coins_ratio: z.number().min(0).max(1),
  welcome_coins: z.number().int().nonnegative(),
  starter_item: z.string().min(1),
  star_thresholds: z.object({ three: z.number(), two: z.number() }),
  /** Chặng làm đúng 100%: thưởng thêm (mặc định để cấu hình cũ trong DB vẫn hợp lệ) */
  perfect_stage_xp: z.number().int().nonnegative().default(10),
  perfect_stage_coins: z.number().int().nonnegative().default(5),
  /** Mục tiêu XP mỗi ngày; đạt mốc → thưởng Xu một lần/ngày (ngoài trần Xu như quà). 0 = tắt */
  daily_goal_xp: z.number().int().nonnegative().default(150),
  daily_goal_coins: z.number().int().nonnegative().default(20),
  chest_tiers: z.array(ChestTierSchema).min(1).default(DEFAULT_CHEST_TIERS),
});
export type Economy = z.infer<typeof EconomySchema>;

export const LevelsSchema = z.object({
  type: z.literal("quadratic"),
  base: z.number().int().positive(),
  max_level: z.number().int().min(1),
  titles: z.array(z.object({ from: z.number().int(), to: z.number().int(), name: z.string() })),
});
export type LevelsConfig = z.infer<typeof LevelsSchema>;

export const LevelRewardsSchema = z.object({
  default_coins_per_level: z.number().int().nonnegative(),
  /** level → danh sách sku được tặng */
  items: z.record(z.string().regex(/^\d+$/), z.array(z.string())),
  /** ghi đè Xu của một level (tùy chọn); mặc định coins = default_coins_per_level × level */
  coins_override: z.record(z.string().regex(/^\d+$/), z.number().int().nonnegative()).default({}),
});
export type LevelRewards = z.infer<typeof LevelRewardsSchema>;

export const ZoneSchema = z.object({
  zone_id: z.string().min(1),
  name_vi: z.string().min(1),
  min_level: z.number().int().min(1),
});
export const ZonesSchema = z.array(ZoneSchema);
export type Zone = z.infer<typeof ZoneSchema>;

export const FlagsSchema = z.object({
  shop_enabled: z.boolean(),
  arena_enabled: z.boolean(),
  leaderboard_enabled: z.boolean(),
  payments_enabled: z.boolean(),
  /** game giải trí; mặc định bật để cấu hình cũ trong DB vẫn hợp lệ */
  arcade_enabled: z.boolean().default(true),
  /** thế giới sống: nhu cầu, nói chuyện với cư dân, nhiệm vụ phòng */
  life_enabled: z.boolean().default(true),
  /** thị trấn và game 3D (docs/07); tắt → mọi người dùng bản 2D */
  world3d_enabled: z.boolean().default(true),
  /** luyện đề theo Part, Nói và Viết (docs/09) */
  exam_enabled: z.boolean().default(true),
});
export type Flags = z.infer<typeof FlagsSchema>;

/** Chống lạm dụng đăng ký (US-1.11) + vận hành beta kín (US-10.8) + phiên bản điều khoản (US-10.4) */
export const AccessSchema = z.object({
  registration_open: z.boolean(),
  invite_required: z.boolean(),
  register_per_ip_per_hour: z.number().int().positive(),
  disposable_domains: z.array(z.string()),
  terms_version: z.string().min(1),
});
export type AccessConfig = z.infer<typeof AccessSchema>;

/** Game giải trí (US-4.10): thưởng nhỏ, chỉ N lượt đầu mỗi ngày để không cày được. */
export const ArcadeSchema = z.object({
  lives: z.number().int().min(1).max(10),
  rounds: z.number().int().min(5).max(50),
  xp_per_correct: z.number().int().nonnegative(),
  coins_per_correct: z.number().int().nonnegative(),
  rewarded_runs_per_day: z.number().int().nonnegative(),
});
export type ArcadeConfig = z.infer<typeof ArcadeSchema>;

/** Thế giới sống (docs/08): nhu cầu, thưởng nói chuyện/đề phòng, nhiệm vụ mỗi ngày và con dấu của phòng. */
export const LifeSchema = z.object({
  /** điểm nhu cầu giảm mỗi giờ thật */
  need_decay_per_hour: z.number().nonnegative(),
  xp_per_correct: z.number().int().nonnegative(),
  coins_per_correct: z.number().int().nonnegative(),
  /** cộng thêm XP mỗi lượt có thưởng khi Lucy đang vui (được chăm tốt) */
  happy_bonus_xp: z.number().int().nonnegative(),
  rewarded_runs_per_day: z.number().int().nonnegative(),
  quiz_questions: z.number().int().min(3).max(10),
  /** số câu trong một thử thách ra lệnh bằng tiếng Anh */
  order_questions: z.number().int().min(3).max(10).default(5),
  /** từ mới chạm vào được đưa vào lịch ôn mỗi ngày, tối đa */
  new_words_per_day: z.number().int().nonnegative(),
  prices: z.object({ meal: z.number().int().nonnegative(), drink: z.number().int().nonnegative() }),
  room: z.object({ read: z.number().int().nonnegative(), hear: z.number().int().nonnegative(), quiz: z.number().int().nonnegative(), talk: z.number().int().nonnegative(), coins: z.number().int().nonnegative() }),
  /** quà khi đủ con dấu của mọi phòng */
  stamp_gift: z.string().min(1),
  daily: z.object({ talk: z.number().int().nonnegative(), words: z.number().int().nonnegative(), act: z.number().int().nonnegative(), coins: z.number().int().nonnegative() }),
});
export type LifeConfig = z.infer<typeof LifeSchema>;
export const DEFAULT_LIFE: LifeConfig = {
  need_decay_per_hour: 6, xp_per_correct: 6, coins_per_correct: 2, happy_bonus_xp: 5, rewarded_runs_per_day: 8, quiz_questions: 5, order_questions: 5, new_words_per_day: 15,
  prices: { meal: 8, drink: 4 }, room: { read: 1, hear: 5, quiz: 3, talk: 1, coins: 30 }, stamp_gift: "ROOM_TROPHY", daily: { talk: 2, words: 5, act: 3, coins: 15 },
};

/** Ôn tập ngắt quãng (docs/09): độ dài phiên, thưởng và ngưỡng "đang dồn từ". */
export const ReviewSchema = z.object({
  session_words: z.number().int().min(5).max(50),
  xp_per_correct: z.number().int().nonnegative(),
  coins_per_correct: z.number().int().nonnegative(),
  /** đúng ít nhất chừng này từ đến hạn thì phiên ôn giữ được chuỗi ngày */
  streak_min_correct: z.number().int().min(1),
  /** số từ QUÁ hạn (bỏ lỡ từ hôm trước) chạm mốc này: ưu tiên ôn, thế giới sống ngừng thêm từ mới.
   *  Không tính từ đến hạn hôm nay: học đều 15 từ/ngày thì mỗi ngày vẫn có khoảng 70 từ tới lượt */
  behind_at: z.number().int().min(1),
  /** mục tiêu từ mới mỗi ngày (một bài học = 15 từ) */
  new_words_goal: z.number().int().min(1),
});
export type ReviewConfig = z.infer<typeof ReviewSchema>;
export const DEFAULT_REVIEW: ReviewConfig = { session_words: 20, xp_per_correct: 5, coins_per_correct: 1, streak_min_correct: 5, behind_at: 40, new_words_goal: 15 };

/** Luyện đề (docs/09): các mức thời gian, nhịp làm bài từng Part và thưởng. */
export const ExamConfigSchema = z.object({
  minutes: z.array(z.number().int().min(5).max(120)).min(1),
  /** giây cho mỗi câu, theo Part: quyết định một lượt có bao nhiêu câu */
  seconds: z.record(z.enum(["1", "2", "3", "4", "5", "6", "7"]), z.number().int().min(5).max(300)),
  /** nộp trễ hơn hạn quá chừng này giây thì vẫn chấm nhưng không có thưởng */
  grace_seconds: z.number().int().nonnegative(),
  xp_per_correct: z.number().int().nonnegative(),
  coins_per_correct: z.number().int().nonnegative(),
  /** đúng từ chừng này phần trăm mới có thưởng: chọn bừa không cày được */
  reward_min_percent: z.number().int().min(0).max(100),
  rewarded_runs_per_day: z.number().int().nonnegative(),
  streak_min_correct: z.number().int().min(1),
});
export type ExamConfig = z.infer<typeof ExamConfigSchema>;
export const DEFAULT_EXAM: ExamConfig = {
  minutes: [10, 15, 20], seconds: { "1": 25, "2": 20, "3": 35, "4": 35, "5": 25, "6": 35, "7": 60 },
  grace_seconds: 60, xp_per_correct: 4, coins_per_correct: 1, reward_min_percent: 40, rewarded_runs_per_day: 6, streak_min_correct: 5,
};

export const AppConfigSchema = z.object({
  exam: ExamConfigSchema.default(DEFAULT_EXAM),
  review: ReviewSchema.default(DEFAULT_REVIEW),
  life: LifeSchema.default(DEFAULT_LIFE),
  arcade: ArcadeSchema,
  economy: EconomySchema,
  levels: LevelsSchema,
  level_rewards: LevelRewardsSchema,
  zones: ZonesSchema,
  flags: FlagsSchema,
  access: AccessSchema,
});
export type AppConfig = z.infer<typeof AppConfigSchema>;

export const DEFAULT_CONFIG: AppConfig = {
  economy: {
    xp_per_correct: 10,
    combo_step: 2,
    combo_cap: 10,
    stage_xp: 20,
    stage_coins: 15,
    chest_xp: 30,
    chest_coins: 30,
    chest_accuracy_bonus: 10,
    chest_accuracy_threshold: 0.9,
    daily_coin_cap: 200,
    review_cap_session: 5,
    streak_milestones: { "7": 50, "30": 150, "100": 500 },
    shield_price_coins: 80,
    shield_max: 5,
    duplicate_gift_coins_ratio: 0.5,
    welcome_coins: 50,
    starter_item: "HAT_WOOL",
    star_thresholds: { three: 0.9, two: 0.7 },
    perfect_stage_xp: 10,
    perfect_stage_coins: 5,
    daily_goal_xp: 150,
    daily_goal_coins: 20,
    chest_tiers: DEFAULT_CHEST_TIERS,
  },
  levels: {
    type: "quadratic",
    base: 100,
    max_level: 30,
    titles: [
      { from: 1, to: 5, name: "Tân binh" },
      { from: 6, to: 10, name: "Học viên" },
      { from: 11, to: 15, name: "Chuyên viên" },
      { from: 16, to: 20, name: "Cao thủ" },
      { from: 21, to: 29, name: "Bậc thầy" },
      { from: 30, to: 30, name: "Huyền thoại" },
    ],
  },
  level_rewards: {
    default_coins_per_level: 10,
    items: {
      "5": ["FRAME_BRONZE"],
      "10": ["HAT_PILOT"],
      "15": ["PET_CAT"],
      "20": ["FRAME_GOLD"],
      "25": ["PET_TURTLE"],
      "30": ["PET_DRAGON"],
    },
    coins_override: {},
  },
  zones: [
    { zone_id: "OFFICE", name_vi: "Văn phòng", min_level: 1 },
    { zone_id: "LOGISTICS", name_vi: "Kho vận", min_level: 1 },
    { zone_id: "AIRPORT", name_vi: "Sân bay", min_level: 3 },
    { zone_id: "HOTEL", name_vi: "Khách sạn", min_level: 5 },
    { zone_id: "RESTAURANT", name_vi: "Nhà hàng", min_level: 7 },
    { zone_id: "SHOPPING", name_vi: "Mua sắm", min_level: 9 },
    { zone_id: "HEALTH", name_vi: "Sức khỏe", min_level: 12 },
    { zone_id: "INTERVIEW", name_vi: "Phỏng vấn", min_level: 15 },
    { zone_id: "TOEIC", name_vi: "Ôn TOEIC chung", min_level: 1 },
  ],
  flags: { shop_enabled: true, arena_enabled: false, leaderboard_enabled: false, payments_enabled: false, arcade_enabled: true, life_enabled: true, world3d_enabled: true, exam_enabled: true },
  life: DEFAULT_LIFE,
  review: DEFAULT_REVIEW,
  exam: DEFAULT_EXAM,
  arcade: { lives: 3, rounds: 10, xp_per_correct: 6, coins_per_correct: 2, rewarded_runs_per_day: 5 },
  access: {
    registration_open: true,
    invite_required: false,
    register_per_ip_per_hour: 5,
    disposable_domains: ["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com", "throwawaymail.com"],
    terms_version: "1",
  },
};
