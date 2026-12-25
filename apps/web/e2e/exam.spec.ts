import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ObjectId } from "mongodb";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExamBank } from "@lucy/schemas";
import type { ExamStartView } from "../src/lib/exam-types";
import { db, loginUI, makeUser } from "./helpers";

/** Tệp WAV cho micro giả: mỗi giây có 0,8 giây "tiếng nói" và 0,2 giây nghỉ. */
function speechWav(): string {
  const rate = 16_000, sec = 5, pcm = Buffer.alloc(rate * sec * 2), head = Buffer.alloc(44);
  for (let i = 0; i < rate * sec; i++) pcm.writeInt16LE((i % rate) / rate < 0.8 ? Math.round(9000 * Math.sin((2 * Math.PI * 220 * i) / rate)) : 0, i * 2);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  // một tệp dùng chung cho mọi worker (nội dung như nhau): ghi xong mới đổi tên
  const file = join(tmpdir(), "lucy-speech.wav");
  writeFileSync(`${file}.${process.pid}`, Buffer.concat([head, pcm])); renameSync(`${file}.${process.pid}`, file);
  return file;
}
// micro giả của Chrome phát tệp trên, không hỏi quyền
test.use({ actionTimeout: 10_000, launchOptions: { args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-audio-capture=${speechWav()}`] } });

const bank = JSON.parse(readFileSync(join(import.meta.dirname, "../src/content/exam.json"), "utf8")) as ExamBank;
const items = new Map(bank.items.map((i) => [i.id, i]));
const axe = async (page: Page) => {
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))).then(() => undefined));
  return (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()).violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]!.html.slice(0, 200)}`);
};
const shot = async (page: Page, name: string) => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/exam-${name}-${test.info().project.name}.png` }); };
// so với bề rộng máy, không so với innerWidth: trên di động innerWidth tự giãn ra theo phần bị tràn
const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);

async function open(page: Page) {
  const u = await makeUser(), d = await db();
  await d.c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: { "settings.reduced_effects": true } });
  await loginUI(page, u.email);
  await page.goto("/exam");
  await expect(page.getByRole("button", { name: /^Part 1/ })).toBeVisible();
  return { ...u, _id: new ObjectId(u.id) };
}
async function begin(page: Page, part: RegExp, minutes = 10): Promise<ExamStartView> {
  await page.getByRole("button", { name: part }).click();
  await page.getByRole("radio", { name: `${minutes} phút` }).check({ force: true });
  const resp = page.waitForResponse((r) => r.url().endsWith("/api/exam/start"));
  await page.getByRole("button", { name: /^Làm .* trong/ }).click();
  return (await (await resp).json()) as ExamStartView;
}
/** Trả lời cả đề; `wrong` = số câu đầu cố ý chọn sai. */
async function answerAll(page: Page, s: ExamStartView, wrong = 0) {
  let no = 0;
  for (const [i, set] of s.sets.entries()) {
    await expect(page.getByRole("heading", { name: `Part ${set.part} · bộ ${i + 1}/${s.sets.length}` })).toBeVisible();
    for (const [k, q] of set.questions.entries()) {
      const src = items.get(set.id)!.questions[k]!, right = q.options.indexOf(src.options[src.answer]!), pick = no < wrong ? (right + 1) % q.options.length : right;
      await page.getByRole("group", { name: new RegExp(`^Câu ${++no}(:|$)`) }).getByRole("radio").nth(pick).check({ force: true });
    }
    if (i < s.sets.length - 1) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
  }
}
const submit = async (page: Page) => { await page.getByRole("button", { name: "Nộp bài" }).last().click(); await page.getByRole("button", { name: "Nộp và xem điểm" }).click(); };
/** Giả giọng đọc của trình duyệt và ghi lại mọi câu được đọc. */
const fakeVoices = (page: Page) => page.addInitScript(() => {
  const said: string[] = []; (window as unknown as { said: string[] }).said = said;
  const voices = [{ name: "Test Female", lang: "en-US" }, { name: "Test Male", lang: "en-US" }];
  class U { text: string; onend?: () => void; constructor(t: string) { this.text = t; } }
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: U });
  Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => voices, cancel() {}, speak(u: U & { voice?: { name: string } }) { said.push(`${u.voice?.name}|${u.text}`); setTimeout(() => u.onend?.(), 5); }, addEventListener() {}, removeEventListener() {} } });
});
const said = (page: Page) => page.evaluate(() => (window as unknown as { said: string[] }).said);

test("chọn Part 5 trong 10 phút → làm bài → chấm điểm, giải thích, thưởng, lịch sử; axe sạch", async ({ page }) => {
  const u = await open(page);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "hub");
  const s = await begin(page, /^Part 5/);
  expect(s.total).toBeGreaterThanOrEqual(10);
  expect(JSON.stringify(s)).not.toMatch(/"(answer|note|evidence|why)":/); // đáp án không được gửi trước khi nộp
  await expect(page.getByRole("timer")).toContainText(/^(10:00|9:5\d)$/);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "run-p5");
  await answerAll(page, s, 2);
  await expect(page.getByRole("status").filter({ hasText: `Đã làm ${s.total}/${s.total}` })).toBeVisible();
  await submit(page);
  await expect(page.getByRole("heading", { name: "Kết quả: Part 5" })).toBeVisible();
  await expect(page.getByText(`Đúng ${s.total - 2}/${s.total} câu`)).toBeVisible();
  await expect(page.getByText("Chuỗi 1 ngày")).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(2); // mặc định chỉ hiện câu sai
  await expect(page.getByRole("article").first().getByText("Vì sao:")).toBeVisible();
  await expect(page.getByRole("article").first().getByText("Đáp án đúng")).toBeVisible();
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "result");
  await page.getByRole("checkbox", { name: /Chỉ câu sai/ }).uncheck();
  await expect(page.getByRole("article")).toHaveCount(s.sets.length);
  const run = await (await db()).c.exam_runs.findOne({ user_id: u._id }), ledger = await (await db()).c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_EXAM" });
  expect([run?.result?.correct, ledger]).toEqual([s.total - 2, 1]);
  await page.getByRole("button", { name: "Chọn phần khác" }).click();
  await expect(page.getByText(`${s.total - 2}/${s.total} ·`)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Part 5/ })).toContainText(`Đã gặp ${s.total}/`);
});

test("Part 1 không có giọng đọc: hiện lời thoại để vẫn làm được; ảnh tải được, ghi tên tác giả ở phần chữa", async ({ page }) => {
  await open(page);
  const s = await begin(page, /^Part 1/);
  await expect(page.getByText(/Máy này chưa có giọng đọc tiếng Anh/)).toBeVisible();
  const photo = page.getByRole("img", { name: /Ảnh của câu hỏi/ });
  await expect.poll(() => photo.evaluate((x: HTMLImageElement) => x.naturalWidth)).toBeGreaterThan(200);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "run-p1");
  await answerAll(page, s, 1); await submit(page);
  await expect(page.getByRole("article").getByText(/Ảnh: .* trên Flickr/)).toBeVisible();
});

test("Part 3 có giọng đọc: tự phát, hai giọng, nghe tối đa 2 lần, không in lời thoại; chữa bài có lời thoại và bản dịch câu hỏi", async ({ page }) => {
  await fakeVoices(page); await open(page);
  const s = await begin(page, /^Part 3/, 15), set = s.sets[0]!, lines = set.script!;
  await expect.poll(async () => (await said(page)).length).toBe(lines.length);
  expect(await said(page)).toEqual(lines.map((l) => `Test ${l.s === "W" ? "Female" : "Male"}|${l.t}`));
  await expect(page.getByText(lines[0]!.t)).toHaveCount(0);
  await page.getByRole("button", { name: "Nghe (còn 1 lần)" }).click();
  await expect(page.getByRole("button", { name: "Hết lượt nghe" })).toBeDisabled({ timeout: 20_000 });
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "run-p3");
  await answerAll(page, s, 1); await submit(page);
  const first = page.getByRole("article").first();
  await expect(first.getByText(items.get(set.id)!.questions[0]!.q_vi!)).toBeVisible();
  await expect(first.locator("mark").first()).toBeVisible();
  expect(await axe(page)).toEqual([]); await shot(page, "result-p3");
});

test("Part 2 có giọng đọc: màn hình chỉ có chữ cái, không lộ câu trả lời", async ({ page }) => {
  await fakeVoices(page); await open(page);
  const s = await begin(page, /^Part 2/), q = s.sets[0]!.questions[0]!;
  await expect(page.getByRole("radio", { name: "A", exact: true })).toBeVisible();
  for (const o of q.options) await expect(page.getByText(o)).toHaveCount(0);
  await expect.poll(async () => (await said(page)).length, { timeout: 15_000 }).toBe(4);
});

test("Part 6 và Part 7: bài đọc cạnh câu hỏi; tải lại trang vẫn giữ bài đang làm; thoát thì bỏ bài", async ({ page }) => {
  await open(page);
  await begin(page, /^Part 7/, 20);
  await page.getByRole("radio").nth(1).check({ force: true });
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "run-p7");
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Part 7 · bộ 1/ })).toBeVisible();
  await expect(page.getByRole("radio").nth(1)).toBeChecked();
  await expect(page.getByRole("timer")).toContainText(/^19:/);
  await page.getByRole("button", { name: "Thoát" }).click();
  await page.getByRole("button", { name: "Thoát, bỏ bài này" }).click();
  await expect(page.getByRole("button", { name: /^Part 1/ })).toBeVisible();
  await page.reload();
  const s = await begin(page, /^Part 6/);
  await answerAll(page, s, 1); await submit(page);
  await expect(page.getByRole("heading", { name: "Kết quả: Part 6" })).toBeVisible();
  await expect(page.getByRole("article").first().locator("mark").first()).toBeVisible();
  await noSideScroll(page); // địa chỉ bài gốc rất dài không được làm tràn trang
});

test("Part 7 có bảng biểu: bảng có tiêu đề cột và hàng cho trình đọc màn hình; chữa bài tô đúng dòng có đáp án", async ({ page }) => {
  const u = await open(page), now = new Date();
  // coi như đã gặp hết các bài đọc thường: lượt này máy ưu tiên bài có bảng
  await (await db()).c.exam_runs.insertOne({ _id: new ObjectId(), user_id: u._id, section: "P7", minutes: 10, item_ids: bank.items.filter((i) => i.part === 7 && !i.table).map((i) => i.id), key: [], picks: {}, status: "OPEN", rewarded: false, local_date: "2026-01-01", result: null, deadline_at: now, started_at: now, completed_at: null });
  const s = await begin(page, /^Part 7/), set = s.sets[0]!, d = set.table!;
  // ba bài có bảng là 9 câu; máy được thêm một bài một câu cho đủ 10
  expect(s.sets.slice(0, 3).every((x) => x.table)).toBe(true);
  const table = page.getByRole("table", { name: d.title });
  await expect(table.getByRole("columnheader")).toHaveText(d.head);
  await expect(table.getByRole("rowheader")).toHaveText(d.rows.map((r) => r[0]!));
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "run-p7-table");
  await answerAll(page, s, 1); await submit(page);
  const card = page.getByRole("article").first(), hit = items.get(set.id)!.questions.map((q) => q.evidence).filter((e) => d.rows.some((r) => r[0] === e));
  await expect(card.locator("mark")).toHaveCount(new Set(hit).size);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "result-p7-table");
});

test("Part 6 có câu chọn cả câu văn: bốn câu trọn vẹn, chữa bài điền câu đúng vào chỗ trống", async ({ page }) => {
  await open(page);
  const s = await begin(page, /^Part 6/), at = s.sets.findIndex((x) => x.questions.some((q) => q.q?.startsWith("Which sentence")));
  expect(at).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < at; i++) await page.getByRole("button", { name: "Tiếp", exact: true }).click();
  const set = s.sets[at]!, k = set.questions.findIndex((q) => q.q?.startsWith("Which sentence")), q = set.questions[k]!;
  expect(set.passage).toContain(`[${k + 1}]`); // chỗ trống được hỏi phải có trong bài
  expect(q.q).toContain(`[${k + 1}]`);
  const group = page.getByRole("group", { name: /Which sentence best fits blank/ });
  await expect(group.getByRole("radio")).toHaveCount(4);
  for (const o of q.options) expect(o.split(" ").length).toBeGreaterThanOrEqual(4);
  for (let i = 0; i < at; i++) await page.getByRole("button", { name: "Trước", exact: true }).click();
  await answerAll(page, s, s.total); await submit(page); // sai hết để bài chữa hiện đủ
  const src = items.get(set.id)!.questions[k]!, card = page.getByRole("article").nth(at);
  await expect(card.locator("mark").filter({ hasText: src.options[src.answer]! }).first()).toBeVisible();
  await noSideScroll(page); await shot(page, "result-p6-sentence");
});

test("mất mạng lúc nộp thì Nộp lại được và chỉ thưởng một lần; hết giờ thì tự nộp", async ({ page }) => {
  await page.clock.install();
  const u = await open(page);
  const s = await begin(page, /^Part 5/);
  await answerAll(page, s);
  await page.route("**/api/exam/finish", (r) => r.abort());
  await submit(page);
  await expect(page.getByText(/Chưa nộp được/)).toBeVisible();
  await page.unroute("**/api/exam/finish");
  await page.getByRole("button", { name: "Nộp lại" }).click();
  await expect(page.getByText(`Đúng ${s.total}/${s.total} câu`)).toBeVisible();
  expect(await (await db()).c.wallet_transactions.countDocuments({ user_id: u._id, type: "EARN_EXAM" })).toBe(1);
  await page.getByRole("button", { name: "Làm đề khác" }).click();
  await expect(page.getByRole("heading", { name: /^Part 5 · bộ 1/ })).toBeVisible();
  await page.clock.fastForward("10:01");
  await expect(page.getByRole("heading", { name: "Kết quả: Part 5" })).toBeVisible();
  await expect(page.getByText(/Đúng 0\//)).toBeVisible();
});

test("Nói: ghi âm trong máy, nghe lại, máy kiểm thời lượng, tự chấm; không gọi API lưu và không ghi DB", async ({ page }) => {
  test.setTimeout(150_000);
  const u = await open(page), posts: string[] = [];
  page.on("request", (r) => { if (r.method() !== "GET" && /\/api\/(exam|wallet)/.test(r.url())) posts.push(r.url()); });
  await page.getByRole("button", { name: /^Nói/ }).click();
  await page.getByRole("button", { name: /^Làm Nói trong 10 phút/ }).click();
  await page.getByRole("button", { name: "Bật micro" }).click();
  await page.getByRole("button", { name: "Xem đề và bắt đầu" }).click();
  expect(await axe(page)).toEqual([]); await shot(page, "speak");
  await page.getByRole("button", { name: "Nói luôn" }).click();
  await expect(page.getByText("Đang ghi âm, hãy nói đi!")).toBeVisible();
  await page.waitForTimeout(3200);
  await page.getByRole("button", { name: "Nói xong" }).click();
  await expect(page.getByText(/Bản ghi của bạn/)).toBeVisible();
  const heard = Number(/khoảng (\d+) giây/.exec(await page.getByText(/Bản ghi của bạn/).innerText())![1]);
  expect(heard).toBeGreaterThanOrEqual(2); expect(heard).toBeLessThanOrEqual(4); // đo được tiếng nói, bỏ qua lúc nghỉ
  await expect.poll(() => page.locator("audio").evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(0); // CSP cho phát blob:
  await expect(page.getByText("Nói đủ thời lượng, không im lặng quá lâu: chưa đạt")).toBeAttached();
  await page.getByRole("checkbox").first().check({ force: true });
  await expect(page.getByText(/^Chấm theo tiêu chí: 1\//)).toBeVisible();
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "speak-review");
  for (;;) {
    const more = page.getByRole("button", { name: "Tiếp", exact: true });
    if (!(await more.isVisible())) break;
    await more.click();
    await page.getByRole("button", { name: "Xem đề và bắt đầu" }).click();
    await page.getByRole("button", { name: "Nói luôn" }).click();
    await page.getByRole("button", { name: "Nói xong" }).click();
    await expect(page.getByText(/^Chấm theo tiêu chí/)).toBeVisible();
  }
  await page.getByRole("button", { name: "Xem tổng điểm" }).click();
  await expect(page.getByRole("heading", { name: "Kết quả: Nói" })).toBeVisible();
  await expect(page.getByText("/200")).toBeVisible();
  expect(posts).toEqual([]);
  expect(await (await db()).c.exam_runs.countDocuments({ user_id: u._id })).toBe(0);
});

test("Viết: máy kiểm từ bắt buộc, độ dài, lời chào; phần còn lại tự chấm; điểm theo thang 200", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /^Viết/ }).click();
  const resp = page.waitForResponse((r) => r.url().includes("/api/exam/tasks"));
  await page.getByRole("button", { name: /^Làm Viết trong 10 phút/ }).click();
  const { tasks } = (await (await resp).json()) as { tasks: { kind: string; words?: string[]; samples: string[] }[] }, at = tasks.findIndex((x) => x.kind === "PHOTO_SENTENCE");
  expect(at).toBeGreaterThanOrEqual(0);
  await page.getByRole("textbox", { name: `Bài viết câu ${at + 1}` }).fill(tasks[at]!.samples[0]!);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "write");
  await page.getByRole("button", { name: "Nộp và chấm" }).first().click();
  await expect(page.getByRole("heading", { name: "Kết quả: Viết" })).toBeVisible();
  const box = page.getByRole("region", { name: new RegExp(`^Câu ${at + 1}/`) });
  await expect(box.getByText("Dùng đủ hai từ đã cho: đạt")).toBeAttached();
  await expect(box.getByText(/^Chấm theo tiêu chí: 2\/3/)).toBeVisible();
  const before = await page.locator(".exam-score b").innerText();
  await box.getByRole("checkbox").check({ force: true });
  await expect(page.locator(".exam-score b")).not.toHaveText(before);
  expect(await axe(page)).toEqual([]); await noSideScroll(page); await shot(page, "write-result");
});

test("vào Luyện đề từ thanh điều hướng; thanh dưới đủ chỗ cho mọi mục", async ({ page }) => {
  await open(page);
  await page.goto("/profile");
  const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Luyện đề" }) }).filter({ visible: true }).first(), link = nav.getByRole("link", { name: "Luyện đề" });
  for (const l of await nav.getByRole("link").all()) { const b = (await l.boundingBox())!; expect(b.x).toBeGreaterThanOrEqual(0); expect(b.x + b.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1); expect(b.height).toBeGreaterThanOrEqual(44); }
  await shot(page, "nav");
  await link.click();
  await expect(page.getByRole("heading", { name: "Luyện đề", exact: true })).toBeVisible();
});

test("điện thoại hẹp 360 px: thanh nút một hàng, thanh điều hướng 7 mục của admin không bị cắt chữ", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const u = await makeUser({ admin: true }), d = await db();
  await d.c.users.updateOne({ _id: new ObjectId(u.id) }, { $set: { "settings.reduced_effects": true } });
  await loginUI(page, u.email);
  await page.goto("/exam");
  await begin(page, /^Part 5/, 20);
  const middle = async (x: ReturnType<Page["getByRole"]>) => { const b = (await x.boundingBox())!; return b.y + b.height / 2; };
  const at = await Promise.all([page.getByRole("timer"), page.getByRole("button", { name: "Thoát" }), page.getByRole("button", { name: "Nộp bài" }).first()].map(middle));
  expect(Math.max(...at) - Math.min(...at)).toBeLessThan(8);
  await noSideScroll(page); await shot(page, "narrow-run");
  await page.goto("/profile");
  const nav = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Quản trị" }) }).filter({ visible: true }).first(), links = await nav.getByRole("link").all();
  expect(links.length).toBe(7);
  for (const l of links) expect(await l.evaluate((x) => x.scrollWidth - x.clientWidth)).toBeLessThanOrEqual(1);
  await noSideScroll(page); await shot(page, "narrow-nav");
});
