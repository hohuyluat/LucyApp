import { z } from "zod";
import type { NextRequest } from "next/server";
import { route } from "@/server/http";
import { setClip, updateWord } from "@/server/content";

const Patch = z.object({
  meaning_vi: z.string().min(1).max(200).optional(),
  phonetic: z.string().max(60).nullable().optional(),
  pos: z.enum(["noun", "verb", "adj", "adv", "prep", "conj", "phrase"]).optional(),
  examples: z.array(z.object({ id: z.string(), en: z.string().max(300).optional(), vi: z.string().max(300).optional(), tag: z.enum(["WORK", "LIFE"]).nullable().optional() })).optional(),
  cloze: z.object({ sentence: z.string().max(300).optional(), answer: z.string().max(60).optional(), distractors: z.array(z.string().max(60)).length(3).optional(), grammar_note: z.string().max(300).nullable().optional() }).optional(),
  audio_tts: z.literal("BROWSER").optional(),
  audio_url: z.string().max(300).optional(),
  audio_source: z.object({ type: z.string(), license: z.string(), attribution: z.string() }).optional(),
  clip: z.object({ youtube_id: z.string().regex(/^[\w-]{11}$/), start_sec: z.number().min(0), end_sec: z.number().min(0), subtitle_en: z.string().max(300), subtitle_vi: z.string().max(300).nullable().optional(), source: z.string().max(200).nullable().optional() }).nullable().optional(),
});
export async function PATCH(req: NextRequest, p: { params: Promise<{ id: string; wordId: string }> }) {
  const { id, wordId } = await p.params;
  return route({ admin: true, body: Patch, limit: [120, 60_000] }, async ({ db, userId }, b) => {
    const { clip, ...rest } = b;
    const out = Object.keys(rest).length ? await updateWord(db, userId, id, wordId, rest) : { warnings: [] as string[] };
    if (clip !== undefined) out.warnings.push(...(await setClip(db, userId, id, wordId, clip as never)).warnings);
    return out;
  })(req);
}
