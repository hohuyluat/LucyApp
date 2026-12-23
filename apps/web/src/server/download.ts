import { readFile, stat } from "node:fs/promises";
import path from "node:path";

/** Gói Windows tự chạy do `pnpm pack:windows` dựng ra (thư mục dist/, không nằm trong git). */
export const WINDOWS_ZIP = "Lucy-Windows.zip";
export const downloadDir = (): string => process.env.LUCY_DOWNLOAD_DIR || path.resolve(process.cwd(), "../../dist");
export const windowsZipPath = (): string => path.join(downloadDir(), WINDOWS_ZIP);

export interface WindowsPackage { available: boolean; size: number; version: string | null; sha256: string | null }

export async function windowsPackage(): Promise<WindowsPackage> {
  try {
    const st = await stat(windowsZipPath());
    if (!st.isFile()) throw new Error("not a file");
    let meta: { version?: string; sha256?: string } = {};
    try { meta = JSON.parse(await readFile(path.join(downloadDir(), "Lucy-Windows.json"), "utf8")); } catch { /* không có file mô tả: vẫn cho tải */ }
    return { available: true, size: st.size, version: meta.version ?? null, sha256: meta.sha256 ?? null };
  } catch {
    return { available: false, size: 0, version: null, sha256: null };
  }
}
