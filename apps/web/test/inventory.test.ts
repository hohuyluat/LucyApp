import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction, type Database } from "@/server/db";
import { consumeItem, equipItem, grantItem, unequipItem } from "@/server/inventory";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => {
  db = await makeTestDb();
  await db.c.shop_items.updateOne({ sku: "SHIELD_STREAK" }, { $set: { is_active: true } });
});
afterAll(async () => { await dropTestDb(db); });

const grant = (userId: any, sku: string, key: string, extra: object = {}) =>
  withTransaction(db, (s) => grantItem(db, s, { userId, sku, source: "LEVEL_UP", key, mode: "GIFT", duplicateRatio: 0.5, ...extra }));

describe("grantItem", () => {
  it("adds to inventory and records the ledger", async () => {
    const u = await makeUser(db);
    const r = await grant(u._id, "HAT_PILOT", `G:${u._id}:1`);
    expect(r).toMatchObject({ applied: true, granted: 1, refund_coins: 0 });
    expect(await db.c.user_inventory.findOne({ user_id: u._id, sku: "HAT_PILOT" })).toMatchObject({ quantity: 1, is_equipped: false, slot: "OUTFIT" });
  });
  it("unknown sku -> NOT_FOUND", async () => {
    const u = await makeUser(db);
    await expect(grant(u._id, "NOPE", "G:x")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
  it("replay with the same key does not grant twice", async () => {
    const u = await makeUser(db);
    await grant(u._id, "FRAME_BRONZE", `R:${u._id}`);
    const again = await grant(u._id, "FRAME_BRONZE", `R:${u._id}`);
    expect(again.applied).toBe(false);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "FRAME_BRONZE" }))!.quantity).toBe(1);
  });
  it("gifting a non-stackable item already owned refunds price × ratio in coins", async () => {
    const u = await makeUser(db);
    await grant(u._id, "HAT_PILOT", `D:${u._id}:1`);
    const r = await grant(u._id, "HAT_PILOT", `D:${u._id}:2`);
    expect(r).toMatchObject({ granted: 0, refund_coins: 225 });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(225);
    expect(await db.c.wallet_transactions.findOne({ user_id: u._id, type: "REFUND_DUPLICATE_GIFT" })).toMatchObject({ amount: 225 });
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "HAT_PILOT" }))!.quantity).toBe(1);
    // refund không tính vào trần ngày
    expect((await db.c.users.findOne({ _id: u._id }))!.daily.coins_earned).toBe(0);
  });
  it("stackable items cap at max_stack; overflow is refunded", async () => {
    const u = await makeUser(db);
    const r = await grant(u._id, "SHIELD_STREAK", `S:${u._id}`, { qty: 7 });
    expect(r).toMatchObject({ granted: 5, refund_coins: 80 }); // 2 × floor(80×0.5)
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "SHIELD_STREAK" }))!.quantity).toBe(5);
  });
  it("PURCHASE mode throws instead of refunding", async () => {
    const u = await makeUser(db);
    await grant(u._id, "HAT_PILOT", `PM:${u._id}:1`);
    await expect(grant(u._id, "HAT_PILOT", `PM:${u._id}:2`, { mode: "PURCHASE" })).rejects.toMatchObject({ code: "ALREADY_OWNED" });
    await grant(u._id, "SHIELD_STREAK", `PM:${u._id}:3`, { qty: 5 });
    await expect(grant(u._id, "SHIELD_STREAK", `PM:${u._id}:4`, { mode: "PURCHASE" })).rejects.toMatchObject({ code: "INVENTORY_FULL" });
  });
  it("50 parallel grants with the same key -> granted exactly once", async () => {
    const u = await makeUser(db);
    const rs = await Promise.all(Array.from({ length: 50 }, () => grant(u._id, "PET_CAT", `PAR:${u._id}`)));
    expect(rs.filter((r) => r.applied)).toHaveLength(1);
    expect(await db.c.user_inventory.countDocuments({ user_id: u._id, sku: "PET_CAT" })).toBe(1);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "PET_CAT" }))!.quantity).toBe(1);
    expect(await db.c.inventory_transactions.countDocuments({ idempotency_key: `PAR:${u._id}` })).toBe(1);
  });
});

describe("consumeItem", () => {
  it("consumes, never goes negative, idempotent", async () => {
    const u = await makeUser(db);
    await grant(u._id, "SHIELD_STREAK", `C:${u._id}`, { qty: 2 });
    const use = (key: string) => withTransaction(db, (s) => consumeItem(db, s, { userId: u._id, sku: "SHIELD_STREAK", key }));
    expect((await use("U1")).applied).toBe(true);
    expect((await use("U1")).applied).toBe(false);
    expect((await use("U2")).applied).toBe(true);
    await expect(use("U3")).rejects.toThrow();
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "SHIELD_STREAK" }))!.quantity).toBe(0);
  });
  it("parallel consumes with distinct keys cannot exceed stock", async () => {
    const u = await makeUser(db);
    await grant(u._id, "SHIELD_STREAK", `CP:${u._id}`, { qty: 3 });
    const rs = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => withTransaction(db, (s) => consumeItem(db, s, { userId: u._id, sku: "SHIELD_STREAK", key: `CPK:${u._id}:${i}` }))));
    expect(rs.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect((await db.c.user_inventory.findOne({ user_id: u._id, sku: "SHIELD_STREAK" }))!.quantity).toBe(0);
  });
});

describe("equip", () => {
  it("only one equipped item per slot; equipping swaps atomically", async () => {
    const u = await makeUser(db);
    await grant(u._id, "HAT_WOOL", `E:${u._id}:1`);
    await grant(u._id, "HAT_PILOT", `E:${u._id}:2`);
    await grant(u._id, "FRAME_BRONZE", `E:${u._id}:3`);
    await withTransaction(db, (s) => equipItem(db, s, u._id, "HAT_WOOL"));
    await withTransaction(db, (s) => equipItem(db, s, u._id, "HAT_PILOT"));
    await withTransaction(db, (s) => equipItem(db, s, u._id, "FRAME_BRONZE"));
    const eq = await db.c.user_inventory.find({ user_id: u._id, is_equipped: true }).toArray();
    expect(eq.map((x) => x.sku).sort()).toEqual(["FRAME_BRONZE", "HAT_PILOT"]);
  });
  it("cannot equip what you do not own, nor consumables", async () => {
    const u = await makeUser(db);
    await expect(withTransaction(db, (s) => equipItem(db, s, u._id, "HAT_PILOT"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await grant(u._id, "SHIELD_STREAK", `EC:${u._id}`);
    await expect(withTransaction(db, (s) => equipItem(db, s, u._id, "SHIELD_STREAK"))).rejects.toMatchObject({ code: "VALIDATION" });
  });
  it("parallel equips in one slot leave exactly one equipped", async () => {
    const u = await makeUser(db);
    for (const [i, sku] of ["HAT_WOOL", "HAT_BOW", "HAT_PARTY", "HAT_PILOT"].entries()) await grant(u._id, sku, `EP:${u._id}:${i}`);
    await Promise.allSettled(["HAT_WOOL", "HAT_BOW", "HAT_PARTY", "HAT_PILOT"].map((sku) => withTransaction(db, (s) => equipItem(db, s, u._id, sku))));
    expect(await db.c.user_inventory.countDocuments({ user_id: u._id, slot: "OUTFIT", is_equipped: true })).toBe(1);
  });
  it("unequip", async () => {
    const u = await makeUser(db);
    await grant(u._id, "HAT_WOOL", `UQ:${u._id}`);
    await withTransaction(db, (s) => equipItem(db, s, u._id, "HAT_WOOL"));
    await withTransaction(db, (s) => unequipItem(db, s, u._id, "HAT_WOOL"));
    await expect(withTransaction(db, (s) => unequipItem(db, s, u._id, "HAT_WOOL"))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
