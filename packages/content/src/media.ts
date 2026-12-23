import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { FetchLike } from "./sources";

/** Nơi lưu media. Triển khai cục bộ; R2/S3 chỉ cần một adapter cùng interface (tên file theo hash nội dung → idempotent). */
export interface MediaStore { put(name: string, data: Uint8Array, contentType: string): Promise<string> }

export class LocalMediaStore implements MediaStore {
  constructor(private dir: string, private publicPrefix = "/media") { mkdirSync(dir, { recursive: true }); }
  async put(name: string, data: Uint8Array): Promise<string> {
    const p = join(this.dir, name);
    if (!existsSync(p)) writeFileSync(p, data);
    return `${this.publicPrefix}/${name}`;
  }
}

export const MAX_WORD_AUDIO = 100 * 1024;
export const MAX_SENTENCE_AUDIO = 300 * 1024;

export type AudioResult = { tts: "FILE"; url: string; bytes: number } | { tts: "BROWSER"; url: null; reason: string };

/** US-2.4: tải audio có giấy phép, giới hạn kích thước; thiếu/lỗi/quá lớn → BROWSER (không gọi dịch vụ TTS ngoài). */
export async function fetchAudio(url: string | null, store: MediaStore, fetchImpl: FetchLike, maxBytes = MAX_WORD_AUDIO): Promise<AudioResult> {
  if (!url) return { tts: "BROWSER", url: null, reason: "không có audio nguồn" };
  try {
    const res = await fetchImpl(url);
    const ct = res.headers.get("content-type") ?? "";
    if (res.status !== 200 || !/audio|mpeg|ogg|wav/i.test(ct)) return { tts: "BROWSER", url: null, reason: `HTTP ${res.status} ${ct}` };
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) return { tts: "BROWSER", url: null, reason: `file ${buf.byteLength}B vượt ${maxBytes}B` };
    const hash = createHash("sha256").update(buf).digest("hex").slice(0, 24);
    const ext = /ogg/i.test(ct) ? "ogg" : /wav/i.test(ct) ? "wav" : "mp3";
    return { tts: "FILE", url: await store.put(`${hash}.${ext}`, buf, ct), bytes: buf.byteLength };
  } catch (e) {
    return { tts: "BROWSER", url: null, reason: `lỗi tải: ${(e as Error).message}` };
  }
}

/** US-2.5: hình từ emoji (visual_hint); từ trừu tượng → NONE (không bịa hình). */
export function imageFromHint(hint: string): { kind: "EMOJI"; emoji: string } | { kind: "NONE" } {
  const h = hint.trim();
  // chấp nhận chuỗi chứa ký tự emoji (Extended_Pictographic)
  return h && /\p{Extended_Pictographic}/u.test(h) ? { kind: "EMOJI", emoji: h } : { kind: "NONE" };
}
