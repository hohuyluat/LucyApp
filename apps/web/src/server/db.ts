import { MongoClient, MongoServerError, type ClientSession, type Collection, type Db, type Document, type ObjectId, type TransactionOptions } from "mongodb";
import type { Lesson, Word } from "@lucy/schemas";
import type { ArcadeGame, Needs, RoomProgress, SrsProgress, StreakState } from "@lucy/game-engine";
import { env } from "./env";

export type Id = ObjectId | string;

export interface UserDoc {
  _id: ObjectId;
  email: string;
  password_hash: string;
  auth_providers: string[];
  role: "user" | "admin";
  display_name: string;
  toeic_target: number | null;
  level: number;
  total_xp: number;
  wallet: { coins: number; gems: number };
  /** xp_earned: có từ khi thêm mục tiêu ngày; tài khoản cũ không có → coi là 0 */
  daily: { date: string; coins_earned: number; xp_earned?: number };
  streak: StreakState;
  stats: { lessons_completed: number };
  settings: { music: boolean; sfx: boolean; timezone: string; analytics_opt_out?: boolean; reduced_effects?: boolean; unlimited_time?: boolean; avatar?: string; theme?: string };
  email_verified_at?: Date | null;
  onboarding: { completed_at: Date | null };
  consent: { terms_version: string; accepted_at: Date };
  subscription: null;
  created_at: Date;
  deleted_at: Date | null;
  /** admin khóa tài khoản: không đăng nhập/làm mới phiên được */
  locked_at?: Date | null;
}

export interface StageRecord {
  idx: number;
  status: "DONE";
  correct: number;
  total: number;
  xp: number;
  coins: number;
  coins_capped: number;
  completed_at: Date;
  result: Record<string, unknown>;
}

export interface LessonSessionDoc {
  _id: ObjectId;
  user_id: ObjectId;
  lesson_id: string;
  zone: string;
  seed: number;
  local_date: string;
  status: "IN_PROGRESS" | "STAGES_DONE" | "CHEST_CLAIMED" | "ABANDONED";
  word_ids: string[];
  review_word_ids: string[];
  stages: StageRecord[];
  accuracy: number | null;
  stars: number | null;
  chest_result: Record<string, unknown> | null;
  started_at: Date;
  completed_at: Date | null;
}

export interface ArcadeRunDoc {
  _id: ObjectId;
  user_id: ObjectId;
  game: ArcadeGame;
  seed: number;
  word_ids: string[];
  rounds: number;
  lives: number;
  status: "OPEN" | "DONE";
  /** gói câu hỏi và chủ đề người chơi chọn (không có ở lượt cũ) */
  pack?: "EASY" | "MEDIUM" | "HARD" | "MIX";
  zone?: string;
  rewarded: boolean;
  local_date: string;
  result: Record<string, unknown> | null;
  started_at: Date;
  completed_at: Date | null;
}

/** Trạng thái sống của một người chơi (docs/08) */
export interface LifeStateDoc {
  _id?: ObjectId;
  user_id: ObjectId;
  needs: Needs;
  needs_at: Date;
  today: { date: string; talks: number; words: string[]; acts: string[]; enrolled: number; claimed: boolean };
  rooms: Record<string, RoomProgress>;
  /** số lần nói chuyện với từng cư dân */
  friends: Record<string, number>;
}
/** Một lượt nói chuyện/làm đề; `key` = đáp án lúc phát (server chấm lại từ đây, không tin máy khách). ACT chỉ để chống gửi trùng. */
export interface LifeRunDoc {
  _id: ObjectId;
  user_id: ObjectId;
  kind: "TALK" | "QUIZ" | "ORDERS" | "STREET" | "ACT";
  place: string;
  npc: string | null;
  scene_id: string | null;
  answer_key: { qid: string; answer: string; word?: string }[];
  /** khóa chống gửi trùng của ACT */
  act_key?: string;
  status: "OPEN" | "DONE";
  rewarded: boolean;
  local_date: string;
  result: Record<string, unknown> | null;
  started_at: Date;
  completed_at: Date | null;
}

/** Một phiên ôn tập; `key` = đáp án lúc phát, server chấm lại từ đây. */
export interface ReviewRunDoc {
  _id: ObjectId;
  user_id: ObjectId;
  key: { qid: string; word_id: string; answer: string }[];
  status: "OPEN" | "DONE";
  local_date: string;
  result: Record<string, unknown> | null;
  started_at: Date;
  completed_at: Date | null;
}

/** Một lượt luyện đề; `key` = đáp án và thứ tự lựa chọn lúc phát, server chấm lại từ đây. Bài Nói/Viết không lưu. */
export interface ExamRunDoc {
  _id: ObjectId;
  user_id: ObjectId;
  section: string;
  minutes: number;
  item_ids: string[];
  key: { qid: string; item: string; q: number; part: number; answer: number; order: number[] }[];
  picks: Record<string, number | null>;
  status: "OPEN" | "DONE";
  rewarded: boolean;
  local_date: string;
  result: Record<string, unknown> | null;
  deadline_at: Date;
  started_at: Date;
  completed_at: Date | null;
}

export interface WalletTxDoc {
  _id?: ObjectId;
  user_id: ObjectId;
  idempotency_key: string;
  type: string;
  currency: "COINS";
  amount: number;
  balance_after: number;
  ref: Record<string, unknown>;
  created_at: Date;
}

export interface InventoryTxDoc {
  _id?: ObjectId;
  user_id: ObjectId;
  idempotency_key: string;
  sku: string;
  delta: number;
  source: string;
  ref: Record<string, unknown>;
  result: { granted: number; refund_coins: number };
  created_at: Date;
}

/** Chỗ bày đồ trong nhà Lucy: mỗi chỗ một món. */
export const DECOR_SLOTS = ["ROOM_BED", "ROOM_RUG", "ROOM_WALL", "ROOM_PLANT", "ROOM_LAMP", "ROOM_SHELF"] as const;
export type DecorSlot = (typeof DECOR_SLOTS)[number];

export interface ShopItemDoc {
  _id?: ObjectId;
  sku: string;
  type: "OUTFIT" | "FRAME" | "PET" | "CONSUMABLE" | "DECOR";
  slot: "OUTFIT" | "FRAME" | "PET" | "NONE" | DecorSlot;
  name_vi: string;
  price_coins: number;
  min_level: number;
  rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  stackable: boolean;
  max_stack: number;
  asset_url: string | null;
  emoji: string;
  is_active: boolean;
  sort: number;
}

export interface InventoryDoc {
  _id?: ObjectId;
  user_id: ObjectId;
  sku: string;
  slot: ShopItemDoc["slot"];
  quantity: number;
  is_equipped: boolean;
  acquired_at: Date;
  acquired_via: string;
}

export interface WordProgressDoc extends SrsProgress {
  _id?: ObjectId;
  user_id: ObjectId;
  word_id: string;
  /** thời điểm đến hạn (00:00 local) để index theo spec */
  next_review_at: string;
  /** ngày (local) từ này vào lịch ôn; bản ghi cũ không có */
  enrolled_at?: string;
}

export type WordBankDoc = Word & { lesson_id: string; zone: string };

export interface Collections {
  users: Collection<UserDoc>;
  lessons: Collection<Lesson>;
  word_bank: Collection<WordBankDoc>;
  user_word_progress: Collection<WordProgressDoc>;
  lesson_sessions: Collection<LessonSessionDoc>;
  arcade_runs: Collection<ArcadeRunDoc>;
  life_states: Collection<LifeStateDoc>;
  life_runs: Collection<LifeRunDoc>;
  review_runs: Collection<ReviewRunDoc>;
  exam_runs: Collection<ExamRunDoc>;
  wallet_transactions: Collection<WalletTxDoc>;
  shop_items: Collection<ShopItemDoc>;
  user_inventory: Collection<InventoryDoc>;
  inventory_transactions: Collection<InventoryTxDoc>;
  app_config: Collection<Document>;
  analytics_events: Collection<Document>;
  content_reports: Collection<Document>;
  auth_sessions: Collection<Document>;
  email_tokens: Collection<Document>;
  admin_audit_logs: Collection<Document>;
  feedback: Collection<Document>;
  invites: Collection<Document>;
  kpi_daily: Collection<Document>;
}

export const COLLECTION_NAMES = [
  "users", "lessons", "word_bank", "user_word_progress", "lesson_sessions", "wallet_transactions", "shop_items",
  "user_inventory", "inventory_transactions", "app_config", "analytics_events", "content_reports", "auth_sessions",
  "email_tokens", "admin_audit_logs", "feedback", "invites", "kpi_daily", "arcade_runs", "life_states", "life_runs", "review_runs", "exam_runs",
] as const;

export interface Database {
  client: MongoClient;
  db: Db;
  c: Collections;
}

const g = globalThis as unknown as { __lucyDb?: Promise<Database> };

/** Chờ Mongo tối đa 5 giây (mặc định của driver là 30 giây → trang treo rất lâu khi chưa chạy `pnpm db:up`). */
const CONNECT_TIMEOUT_MS = 5_000;

export function openDatabase(uri: string, dbName: string): Promise<Database> {
  const client = new MongoClient(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS, connectTimeoutMS: CONNECT_TIMEOUT_MS });
  return client.connect().then(() => {
    const db = client.db(dbName);
    const c = Object.fromEntries(COLLECTION_NAMES.map((n) => [n, db.collection(n)])) as unknown as Collections;
    return { client, db, c };
  }, async (e: unknown) => {
    await client.close().catch(() => {});
    throw e;
  });
}

/**
 * Kết nối dùng chung của app (giữ qua hot-reload ở dev).
 * Kết nối THẤT BẠI không được nhớ lại: nếu Mongo chưa lên lúc request đầu, lần sau tự thử lại
 * (trước đây promise lỗi bị cache vĩnh viễn → phải khởi động lại cả app).
 */
export function getDb(): Promise<Database> {
  if (!g.__lucyDb) {
    const p = openDatabase(env().MONGODB_URI, env().MONGODB_DB);
    g.__lucyDb = p;
    p.catch(() => { if (g.__lucyDb === p) g.__lucyDb = undefined; });
  }
  return g.__lucyDb;
}

/** Lỗi do không nối được Mongo (chưa chạy, sai cổng, mất mạng nội bộ) — khác với lỗi logic. */
export function isDbUnavailable(e: unknown): boolean {
  const name = (e as { name?: string } | null)?.name ?? "";
  return ["MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError", "MongoNotConnectedError", "MongoTopologyClosedError"].includes(name);
}

const TXN_OPTS: TransactionOptions = { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" };

function isDuplicateKey(e: unknown): boolean {
  return e instanceof MongoServerError && e.code === 11000;
}

/**
 * US-0.2: chạy `fn` trong transaction, tự retry lỗi tạm thời (TransientTransactionError — do driver)
 * và retry khi đua khóa idempotency (E11000), vì lần chạy lại sẽ thấy bản ghi đã có và trả kết quả cũ.
 * Lỗi ném từ `fn` làm rollback toàn bộ.
 */
export async function withTransaction<T>(database: Database, fn: (s: ClientSession) => Promise<T>, maxDupRetries = 3): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const session = database.client.startSession();
    try {
      let result!: T;
      await session.withTransaction(async () => {
        result = await fn(session);
      }, TXN_OPTS);
      return result;
    } catch (e) {
      if (isDuplicateKey(e) && attempt < maxDupRetries) continue;
      throw e;
    } finally {
      await session.endSession();
    }
  }
}
