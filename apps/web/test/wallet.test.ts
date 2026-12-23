import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withTransaction, type Database } from "@/server/db";
import { credit, debit, reconcileWallets } from "@/server/wallet";
import { dropTestDb, makeTestDb, makeUser } from "./helpers";

let db: Database;
beforeAll(async () => { db = await makeTestDb(); });
afterAll(async () => { await dropTestDb(db); });

describe("withTransaction", () => {
  it("rolls back everything when fn throws", async () => {
    const u = await makeUser(db);
    await expect(
      withTransaction(db, async (s) => {
        await credit(db, s, { userId: u._id, amount: 100, type: "ADMIN_ADJUST", key: "RB:1" });
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(0);
    expect(await db.c.wallet_transactions.countDocuments({ idempotency_key: "RB:1" })).toBe(0);
  });
});

describe("wallet ledger", () => {
  it("credit writes ledger with balance_after and updates balance", async () => {
    const u = await makeUser(db);
    const r = await withTransaction(db, (s) => credit(db, s, { userId: u._id, amount: 50, type: "EARN_WELCOME", key: `W:${u._id}` }));
    expect(r).toEqual({ applied: true, balance_after: 50 });
    const tx = await db.c.wallet_transactions.findOne({ idempotency_key: `W:${u._id}` });
    expect(tx).toMatchObject({ amount: 50, balance_after: 50, type: "EARN_WELCOME" });
  });
  it("debit needs enough balance and never goes negative", async () => {
    const u = await makeUser(db, { coins: 30 });
    await expect(withTransaction(db, (s) => debit(db, s, { userId: u._id, amount: 31, type: "SPEND_SHOP", key: "D:1" }))).rejects.toMatchObject({ code: "INSUFFICIENT_FUNDS" });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(30);
    await withTransaction(db, (s) => debit(db, s, { userId: u._id, amount: 30, type: "SPEND_SHOP", key: "D:2" }));
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(0);
  });
  it("rejects non-positive / non-integer amounts", async () => {
    const u = await makeUser(db);
    for (const amount of [0, -5, 1.5]) {
      await expect(withTransaction(db, (s) => credit(db, s, { userId: u._id, amount, type: "ADMIN_ADJUST", key: `bad:${amount}` }))).rejects.toMatchObject({ code: "VALIDATION" });
    }
  });
  it("same key twice -> one ledger row (replay returns old result)", async () => {
    const u = await makeUser(db);
    const a = await withTransaction(db, (s) => credit(db, s, { userId: u._id, amount: 10, type: "ADMIN_ADJUST", key: `K:${u._id}` }));
    const b = await withTransaction(db, (s) => credit(db, s, { userId: u._id, amount: 10, type: "ADMIN_ADJUST", key: `K:${u._id}` }));
    expect(a.applied).toBe(true);
    expect(b).toEqual({ applied: false, balance_after: 10 });
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(10);
  });
  it("50 parallel calls with the same key -> exactly one ledger row", async () => {
    const u = await makeUser(db);
    const results = await Promise.all(Array.from({ length: 50 }, () => withTransaction(db, (s) => credit(db, s, { userId: u._id, amount: 7, type: "ADMIN_ADJUST", key: `P:${u._id}` }))));
    expect(results.filter((r) => r.applied)).toHaveLength(1);
    expect(await db.c.wallet_transactions.countDocuments({ idempotency_key: `P:${u._id}` })).toBe(1);
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(7);
  });
  it("parallel debits cannot overdraw", async () => {
    const u = await makeUser(db, { coins: 100 });
    const results = await Promise.allSettled(Array.from({ length: 10 }, (_, i) => withTransaction(db, (s) => debit(db, s, { userId: u._id, amount: 30, type: "SPEND_SHOP", key: `OD:${u._id}:${i}` }))));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect((await db.c.users.findOne({ _id: u._id }))!.wallet.coins).toBe(10);
  });
  it("reconciliation: ledger sum equals wallet for every user; detects drift", async () => {
    expect(await reconcileWallets(db)).toEqual([]);
    const u = await makeUser(db, { coins: 5 });
    await db.c.users.updateOne({ _id: u._id }, { $inc: { "wallet.coins": 99 } }); // gian lận trực tiếp
    const bad = await reconcileWallets(db);
    expect(bad).toEqual([{ user_id: String(u._id), wallet_coins: 104, ledger_sum: 5 }]);
  });
});
