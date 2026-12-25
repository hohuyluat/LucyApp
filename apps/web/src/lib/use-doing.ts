"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LifeAct } from "@lucy/game-engine";
import { t } from "@/i18n";
import type { Pose } from "@/components/three/Person";
import { ApiError } from "./api";
import type { LifeWord } from "./life";
import type { Life } from "./use-life";

/** Dáng của Lucy khi làm từng việc. */
const POSE: Record<string, Pose> = {
  SLEEP: "sleep", WASH: "wash", BRUSH: "wash", COOK: "work", DRINK: "eat", READ: "work", STUDY: "work", PLAY: "sing", LISTEN: "dance", SWEEP: "work", REST: "sit", SIT: "sit", DANCE: "dance", SING: "sing",
  EAT_SOUP: "eat", EAT_FISH: "eat", EAT_CAKE: "eat", DRINK_COFFEE: "eat", WORK: "work", CARRY: "work", WAIT: "sit", NAP: "sleep", WEAR: "wave", CHECKUP: "sit", WRITE: "work", LEARN: "work",
};
const HOLD_MS = 6_000;

/** Lucy đang làm gì ở một nơi: chạm vật để học từ, hoặc làm một việc hằng ngày. `focus` = vật đang đứng cạnh, `pop` = thẻ từ đang hiện. */
export function useDoing(life: Life, place: string, onPaid?: () => void) {
  const [focus, setFocus] = useState<string | null>(null), [pop, setPop] = useState<{ w: LifeWord; title?: string } | null>(null), [pose, setPose] = useState<Pose>(null), [busy, setBusy] = useState<string | null>(null), [note, setNote] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); window.speechSynthesis?.cancel(); }, []);
  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); setPose(null); setNote(""); }, []);
  const pick = useCallback((word: string) => { const w = life.words.get(word); if (!w) return; stop(); setFocus(word); setPop({ w }); life.touch(place, word); }, [life, place, stop]);
  const doAct = useCallback(async (a: LifeAct) => {
    stop(); setBusy(a.id);
    try {
      await life.act(a.id);
      const verb = life.words.get(a.words[0]!);
      setFocus(a.words[1] ?? null); setPose(POSE[a.id] ?? null);
      if (verb) setPop({ w: verb, title: t("life.doing", { act: t(`life.act.${a.id}`) }) });
      timer.current = setTimeout(() => setPose(null), HOLD_MS);
      if (a.price) onPaid?.();
    } catch (e) { setNote(e instanceof ApiError ? e.message : t("common.network_error")); }
    finally { setBusy(null); }
  }, [life, onPaid, stop]);
  const clear = useCallback(() => { stop(); setPop(null); setFocus(null); }, [stop]);
  return { focus, pop, pose, busy, note, pick, doAct, clear, closePop: useCallback(() => setPop(null), []) };
}
