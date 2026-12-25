"use client";
/** Ba kênh ti vi trong nhà Lucy: đoạn phim thật, nguồn mở (cắt bằng `pnpm --filter web tv:build`). Ghi công hiện cạnh ti vi và ở trang Nguồn nội dung. */
export const CHANNELS = [
  { id: "cartoon", title: "Big Buck Bunny", credit: "© 2008 Blender Foundation / www.bigbuckbunny.org", license: "CC BY 3.0", url: "https://peach.blender.org/about/" },
  { id: "lesson", title: "English in a Minute: No Brainer", credit: "VOA Learning English", license: "Public Domain", url: "https://learningenglish.voanews.com/a/7967134.html" },
  { id: "space", title: "Earth Views from the ISS", credit: "NASA", license: "Public Domain", url: "https://images.nasa.gov/details/NHQ_2019_0626_Earth%20Views%20from%20the%20ISS" },
] as const;
let el: HTMLVideoElement | null = null, now = -1;
/** Một thẻ video dùng chung: màn hình ti vi 3D lấy hình từ đây, bản 2D gắn thẳng vào trang. */
export function tvVideo(): HTMLVideoElement {
  if (!el) { el = document.createElement("video"); el.loop = true; el.playsInline = true; el.preload = "none"; el.setAttribute("aria-hidden", "true"); }
  return el;
}
/** `volume` 0–3 như nút vặn; `sound` = cài đặt âm thanh của người chơi. Gọi ngay trong lúc bấm nút thì trình duyệt cho phát có tiếng; bị chặn thì phát câm. */
export function tune(on: boolean, channel: number, volume: number, sound: boolean): void {
  if (!on && !el) return;
  const v = tvVideo();
  if (!on) { v.pause(); return; }
  if (now !== channel) { now = channel; v.src = `/tv/${CHANNELS[channel]!.id}.${v.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') ? "mp4" : "webm"}`; }
  v.muted = !sound || volume === 0; v.volume = [0, 0.25, 0.55, 1][volume] ?? 0.5;
  if (v.paused) void v.play().catch(() => { v.muted = true; void v.play().catch(() => {}); });
}
