/**
 * Dựng các kênh ti vi trong nhà Lucy (public/tv) từ video giấy phép mở; cần `ffmpeg` và `unzip`.
 * Chạy: pnpm --filter web tv:build      (nguồn tải một lần về content/.cache/tv)
 * Ghi công và giấy phép hiển thị cho người chơi nằm ở src/lib/tv.ts: đổi clip thì sửa cả hai chỗ.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const HERE = import.meta.dirname, CACHE = join(HERE, "../../../content/.cache/tv"), OUT = join(HERE, "../public/tv");
const SRC = {
  bbb: { url: "https://download.blender.org/peach/bigbuckbunny_movies/BigBuckBunny_320x180.mp4.zip", zip: "BigBuckBunny_320x180.mp4" },
  voa_brainer: { url: "https://voa-video.voanews.eu/pangeavideo/2025/02/2/2d/2d34abd4-64b9-45d2-ba72-651cab63f4af.mp4" },
  nasa: { url: "https://images-assets.nasa.gov/video/NHQ_2019_0626_Earth%20Views%20from%20the%20ISS/NHQ_2019_0626_Earth%20Views%20from%20the%20ISS~mobile.mp4" },
};
/** Chỉ cắt phần do chính nguồn làm ra: đoạn mở đầu và kết của VOA có ảnh mua của bên thứ ba nên bỏ. Clip NASA tua nhanh 6 lần, không tiếng. */
const CLIPS = [
  { id: "cartoon", src: "bbb", from: 48, len: 50 },
  { id: "lesson", src: "voa_brainer", from: 16.4, len: 26.3 },
  { id: "space", src: "nasa", from: 60, len: 180, speed: 6 },
];

mkdirSync(CACHE, { recursive: true }); mkdirSync(OUT, { recursive: true });
const run = (cmd, args, opt = {}) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1024 ** 3, ...opt });
for (const [id, s] of Object.entries(SRC)) {
  const file = join(CACHE, `${id}.mp4`);
  if (existsSync(file) && statSync(file).size > 1e6) continue;
  const got = join(CACHE, s.zip ? `${id}.zip` : `${id}.mp4`);
  if (!existsSync(got) || statSync(got).size < 1e6) run("curl", ["-sSfL", "-A", "lucy-content-builder/1.0", "-o", got, s.url]);
  if (s.zip) run("sh", ["-c", 'unzip -p "$1" "$2" > "$3"', "sh", got, s.zip, file]);
}
for (const c of CLIPS) {
  const input = ["-loglevel", "error", "-y", "-ss", String(c.from), "-t", String(c.len), "-i", join(CACHE, `${c.src}.mp4`)];
  const vf = ["-vf", `${c.speed ? `setpts=PTS/${c.speed},` : ""}scale=320:180:flags=lanczos,fps=24,format=yuv420p`], audio = (codec) => (c.speed ? ["-an"] : ["-ac", "1", "-c:a", codec, "-b:a", "56k"]);
  run("ffmpeg", [...input, ...vf, "-c:v", "libx264", "-profile:v", "main", "-preset", "veryslow", "-crf", "27", ...audio("aac"), "-map_metadata", "-1", "-movflags", "+faststart", join(OUT, `${c.id}.mp4`)]);
  run("ffmpeg", [...input, ...vf, "-c:v", "libvpx-vp9", "-crf", "37", "-b:v", "0", "-row-mt", "1", ...audio("libopus"), "-map_metadata", "-1", join(OUT, `${c.id}.webm`)]);
  console.log(`✓ ${c.id}: mp4 ${Math.round(statSync(join(OUT, `${c.id}.mp4`)).size / 1024)} KB, webm ${Math.round(statSync(join(OUT, `${c.id}.webm`)).size / 1024)} KB`);
}
