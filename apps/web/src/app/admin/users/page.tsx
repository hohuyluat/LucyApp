"use client";
import { useCallback, useEffect, useState } from "react";
import { t } from "@/i18n";
import { api, ApiError } from "@/lib/api";

interface Row { id: string; email: string; display_name: string; role: string; level: number; coins: number; created_at: string; status: "active" | "locked" | "deleted" }
interface Page { total: number; page: number; pages: number; users: Row[] }
interface U { user: { id: string; email: string; display_name: string; role: string; level: number; total_xp: number; coins: number; streak: number; deleted: boolean; locked: boolean; toeic_target: number | null }; wallet: { type: string; amount: number; balance_after: number; key: string; at: string; reason: string | null }[]; inventory: { sku: string; quantity: number; equipped: boolean; via: string }[]; sessions: { lesson_id: string; status: string; stars: number | null }[] }

/** US-8.8 + 8.10: danh sách, tạo, khóa, đặt lại mật khẩu, xóa tài khoản; điều chỉnh Xu/vật phẩm. */
export default function UsersAdmin() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [list, setList] = useState<Page | null>(null);
  const [u, setU] = useState<U | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [secret, setSecret] = useState<{ email: string; password: string } | null>(null);
  const [delta, setDelta] = useState(0);
  const [reason, setReason] = useState("");
  const [sku, setSku] = useState("");
  const [edit, setEdit] = useState({ display_name: "", toeic_target: "" });
  const [confirmEmail, setConfirmEmail] = useState("");
  const [fresh, setFresh] = useState({ email: "", display_name: "" });

  const fail = (x: unknown) => setErr(x instanceof ApiError ? x.message : t("common.network_error"));
  const load = useCallback(async (page: number, query: string, st: string) => {
    const d = await api<Page>(`/api/admin/accounts?page=${page}&status=${st}&q=${encodeURIComponent(query)}`);
    setList(d);
    return d;
  }, []);
  useEffect(() => { load(1, "", "all").catch(fail); }, [load]);

  const open = async (email: string) => {
    setErr("");
    try {
      const d = await api<U>(`/api/admin/users?email=${encodeURIComponent(email)}`);
      setU(d); setEdit({ display_name: d.user.display_name, toeic_target: String(d.user.toeic_target ?? "") }); setConfirmEmail("");
    } catch (x) { setU(null); fail(x); }
  };
  const search = async () => {
    setErr(""); setMsg(""); setU(null);
    try {
      const d = await load(1, q, status);
      const exact = d.users.find((x) => x.email === q.trim().toLowerCase());
      if (exact) await open(exact.email);
    } catch (x) { fail(x); }
  };
  /** Thao tác trên tài khoản đang mở, rồi tải lại. */
  const act = async (url: string, body: object, after: "reload" | "close" = "reload") => {
    setErr(""); setMsg(""); setSecret(null);
    try {
      const r = await api<{ password?: string }>(url, "POST", body);
      setMsg(t("admin.saved"));
      if (r.password && u) setSecret({ email: u.user.email, password: r.password });
      if (after === "close") setU(null); else if (u) await open(u.user.email);
      await load(list?.page ?? 1, q, status);
    } catch (x) { fail(x); }
  };
  const account = (body: object, after?: "reload" | "close") => act("/api/admin/accounts", { user_id: u?.user.id, ...body }, after);
  const create = async () => {
    setErr(""); setMsg(""); setSecret(null);
    try {
      const r = await api<{ password: string }>("/api/admin/accounts", "POST", { do: "create", ...fresh });
      setSecret({ email: fresh.email.trim().toLowerCase(), password: r.password });
      setFresh({ email: "", display_name: "" });
      await load(1, q, status);
    } catch (x) { fail(x); }
  };
  const noReason = reason.trim().length < 5;
  const locked = u?.user.role === "admin" || u?.user.deleted;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-extrabold">{t("admin.nav.users")}{list && ` (${list.total})`}</h1>
      <form className="flex gap-2 flex-wrap" onSubmit={(e) => { e.preventDefault(); void search(); }}>
        <input className="input !w-auto flex-1" placeholder="email" aria-label={t("admin.users.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input !w-auto" aria-label={t("admin.users.status")} value={status} onChange={(e) => { setStatus(e.target.value); load(1, q, e.target.value).catch(fail); }}>
          {["all", "active", "locked", "deleted"].map((s) => <option key={s} value={s}>{t(`admin.users.st.${s}`)}</option>)}
        </select>
        <button className="btn3d">{t("admin.users.lookup")}</button>
      </form>
      <details className="card"><summary className="font-bold cursor-pointer">{t("admin.users.create")}</summary>
        <form className="flex gap-2 flex-wrap items-end mt-2" onSubmit={(e) => { e.preventDefault(); void create(); }}>
          <label className="text-sm flex flex-col">{t("admin.users.new_email")}<input className="input" type="email" required value={fresh.email} onChange={(e) => setFresh({ ...fresh, email: e.target.value })} /></label>
          <label className="text-sm flex flex-col">{t("admin.users.name")}<input className="input" required minLength={2} maxLength={20} value={fresh.display_name} onChange={(e) => setFresh({ ...fresh, display_name: e.target.value })} /></label>
          <button className="btn3d sm">{t("admin.users.create_btn")}</button>
        </form>
      </details>
      {msg && <p role="status" style={{ color: "var(--brand)" }}>{msg}</p>}{err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
      {secret && <p className="card" role="status">{t("admin.users.temp_password", { email: secret.email })} <code className="font-bold select-all">{secret.password}</code></p>}

      {u && (
        <>
          <section className="card"><b>{u.user.display_name}</b> · {u.user.email} · Lv {u.user.level} · {u.user.total_xp} XP · 🪙 {u.user.coins} · 🔥 {u.user.streak}
            {u.user.deleted && <span className="pill ml-2">{t("admin.users.deleted")}</span>}{u.user.locked && <span className="pill ml-2">{t("admin.users.st.locked")}</span>}{u.user.role === "admin" && <span className="pill ml-2">admin</span>}
            <button className="btn3d sm alt ml-2" onClick={() => setU(null)}>{t("admin.users.close")}</button>
          </section>
          <label className="text-sm flex flex-col">{t("admin.users.reason")}<input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></label>
          {locked ? <p className="muted text-sm">{t("admin.users.protected")}</p> : (
            <section className="card flex flex-col gap-3"><h2 className="font-bold">{t("admin.users.account")}</h2>
              <div className="flex gap-2 items-end flex-wrap">
                <label className="text-sm flex flex-col">{t("admin.users.name")}<input className="input" value={edit.display_name} onChange={(e) => setEdit({ ...edit, display_name: e.target.value })} /></label>
                <label className="text-sm flex flex-col">{t("admin.users.toeic")}<input className="input" type="number" min={10} max={990} value={edit.toeic_target} onChange={(e) => setEdit({ ...edit, toeic_target: e.target.value })} /></label>
                <button className="btn3d sm" onClick={() => void account({ do: "update", display_name: edit.display_name, toeic_target: edit.toeic_target ? Number(edit.toeic_target) : null })}>{t("admin.users.save")}</button>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button className="btn3d sm bad" disabled={noReason} onClick={() => void account({ do: u.user.locked ? "unlock" : "lock", reason })}>{u.user.locked ? t("admin.users.unlock") : t("admin.users.lock")}</button>
                <button className="btn3d sm alt" disabled={noReason} onClick={() => void account({ do: "reset_password", reason })}>{t("admin.users.reset")}</button>
                <button className="btn3d sm alt" onClick={() => void account({ do: "sign_out" })}>{t("admin.users.sign_out")}</button>
              </div>
              <div className="flex gap-2 items-end flex-wrap">
                <label className="text-sm flex flex-col">{t("admin.users.confirm_email")}<input className="input" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} /></label>
                <button className="btn3d sm bad" disabled={noReason || confirmEmail.trim().toLowerCase() !== u.user.email} onClick={() => void account({ do: "delete", confirm_email: confirmEmail, reason }, "close")}>{t("admin.users.delete")}</button>
              </div>
            </section>
          )}
          <section className="card flex flex-col gap-2"><h2 className="font-bold">{t("admin.users.adjust")}</h2>
            <label className="text-sm flex flex-col">{t("admin.users.delta")}<input className="input" type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value))} /></label>
            <button className="btn3d sm self-start" disabled={!delta || noReason} onClick={() => void act("/api/admin/users", { do: "adjust", user_id: u.user.id, delta, reason })}>{t("admin.users.adjust_btn")}</button>
            <div className="flex gap-2 items-end flex-wrap"><label className="text-sm flex flex-col">SKU<input className="input" value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} /></label>
              <button className="btn3d sm" disabled={!sku || noReason} onClick={() => void act("/api/admin/users", { do: "grant", user_id: u.user.id, sku, reason })}>{t("admin.users.grant")}</button>
              <button className="btn3d sm bad" disabled={!sku || noReason} onClick={() => void act("/api/admin/users", { do: "revoke", user_id: u.user.id, sku, reason })}>{t("admin.users.revoke")}</button></div>
          </section>
          <section className="card overflow-x-auto"><h2 className="font-bold mb-1">{t("admin.users.wallet")}</h2><table className="text-sm w-full"><tbody>{u.wallet.map((w) => <tr key={w.key}><td>{new Date(w.at).toLocaleString("vi-VN")}</td><td>{w.type}</td><td style={{ color: w.amount >= 0 ? "var(--brand)" : "var(--bad)" }}>{w.amount > 0 ? "+" : ""}{w.amount}</td><td>= {w.balance_after}</td><td className="muted">{w.reason ?? ""}</td></tr>)}</tbody></table></section>
          <section className="card"><h2 className="font-bold mb-1">{t("admin.users.inventory")}</h2>{u.inventory.map((i) => <div key={i.sku} className="text-sm">{i.sku} ×{i.quantity}{i.equipped ? " ✓" : ""} · {i.via}</div>)}</section>
        </>
      )}

      {!u && list && (
        <section className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left"><th scope="col" className="p-2">{t("admin.users.new_email")}</th><th scope="col">{t("admin.users.name")}</th><th scope="col">Lv</th><th scope="col">{t("admin.users.coins")}</th><th scope="col">{t("admin.users.status")}</th><th scope="col">{t("admin.users.joined")}</th></tr></thead>
            <tbody>{list.users.map((r) => (
              <tr key={r.id} className="border-t" style={{ borderColor: "var(--line)" }}>
                <td className="p-2"><button className="underline text-left" onClick={() => void open(r.email)}>{r.email}</button></td><td>{r.display_name}{r.role === "admin" && " ★"}</td><td>{r.level}</td><td>{r.coins}</td><td>{t(`admin.users.st.${r.status}`)}</td><td>{new Date(r.created_at).toLocaleDateString("vi-VN")}</td>
              </tr>))}</tbody>
          </table>
          <div className="flex gap-2 items-center mt-2">
            <button className="btn3d sm alt" disabled={list.page <= 1} onClick={() => load(list.page - 1, q, status).catch(fail)}>{t("admin.users.prev")}</button>
            <span className="text-sm">{list.page}/{list.pages}</span>
            <button className="btn3d sm alt" disabled={list.page >= list.pages} onClick={() => load(list.page + 1, q, status).catch(fail)}>{t("admin.users.next")}</button>
          </div>
        </section>
      )}
    </div>
  );
}
