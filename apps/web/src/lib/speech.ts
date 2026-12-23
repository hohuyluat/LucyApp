/** Giọng đọc của trình duyệt (dự phòng khi chưa có audio file). Chỉ phát sau thao tác của người dùng (NFR-15). */
export function speak(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = 0.9;
  window.speechSynthesis.speak(u);
}
