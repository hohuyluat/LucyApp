"use client";
import { Art } from "@/components/ui/Art";
import { useState } from "react";
import { t } from "@/i18n";
import { api, ApiError, type Me } from "@/lib/api";
import { GameButton } from "./ui/GameButton";
import { Mascot } from "./ui/Mascot";

/** US-1.7: 2 bước — chọn mục tiêu TOEIC, nhận quà tân thủ (server cấp qua ví/kho, idempotent). */
export function Onboarding({ me, onDone }: { me: Me; onDone: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [target, setTarget] = useState<500 | 750 | 850 | null>(null);
  const [gift, setGift] = useState<{ welcome_coins: number; starter_item: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function claim() {
    setBusy(true); setErr("");
    try {
      if (target) await api("/api/me/settings", "PATCH", { toeic_target: target });
      setGift(await api("/api/me/onboarding", "POST", {}));
      setStep(2);
    } catch (e) { setErr(e instanceof ApiError ? e.message : t("common.network_error")); } finally { setBusy(false); }
  }
  return (
    <main id="main" className="mx-auto max-w-md p-4 min-h-screen justify-center flex flex-col gap-4 items-center text-center">
      <Mascot mood={step === 1 ? "idle" : "cheer"} size={120} />
      {step === 1 ? (
        <>
          <h1 className="text-2xl font-extrabold">{t("onboarding.hello", { name: me.display_name })}</h1>
          <p className="muted">{t("onboarding.pick_goal")}</p>
          <div className="flex flex-col gap-3 w-full" role="radiogroup" aria-label={t("onboarding.pick_goal")}>
            {([500, 750, 850] as const).map((g) => (
              <button key={g} role="radio" aria-checked={target === g} className={`btn3d ${target === g ? "purple" : "alt"}`} onClick={() => setTarget(g)}>{t(`onboarding.goal_${g}`)}</button>
            ))}
          </div>
          {err && <p role="alert" style={{ color: "var(--bad)" }}>{err}</p>}
          <GameButton block loading={busy} onClick={claim}>{t("onboarding.continue")}</GameButton>
          <button className="underline text-sm muted" onClick={() => { setTarget(null); void claim(); }}>{t("onboarding.skip")}</button>
        </>
      ) : (
        <>
          <h1 className="text-2xl font-extrabold">{t("onboarding.gift_title")}</h1>
          <div className="card w-full flex flex-col gap-2"><span className="pill self-center"><Art emoji="🪙" size={22} />+{gift?.welcome_coins} {t("common.coins")}</span><span className="flex items-center justify-center gap-1"><Art emoji="🎁" size={22} />{gift?.starter_item}</span></div>
          <GameButton block variant="warn" size="lg" onClick={onDone}>{t("onboarding.start")}</GameButton>
        </>
      )}
    </main>
  );
}
