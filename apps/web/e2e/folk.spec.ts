import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { loginUI, makeUser } from "./helpers";

const compose = async (box: Locator, say: string) => { for (const w of say.split(" ")) await box.locator(".cmd-tiles").first().getByRole("button", { name: w, exact: true }).click(); };
const axe = async (page: Page, sel: string) => expect((await new AxeBuilder({ page }).include(sel).withTags(["wcag2a", "wcag2aa"]).analyze()).violations.filter((v) => ["serious", "critical"].includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes[0]?.html.slice(0, 120)}`)).toEqual([]);

test("tình huống ngoài phố: ghép từ ra lệnh từng bước, câu bẫy có lời giải thích, xong thì nhận thưởng", async ({ page }) => {
  const u = await makeUser(); await loginUI(page, u.email);
  await page.getByRole("button", { name: "Đời sống" }).click();
  await page.getByRole("button", { name: /Tình huống ngoài phố/ }).click();
  const box = page.getByRole("region", { name: "Tình huống ngoài phố" });
  await box.getByRole("button", { name: "Giúp cụ bà qua đường" }).click();
  const field = box.getByLabel("Câu tiếng Anh cho việc này");
  await field.fill("Run across the street"); await field.press("Enter");
  await expect(box.getByRole("status").first()).toContainText("rất nguy hiểm");
  await expect(box.locator(".cmd-tiles").first()).toBeInViewport();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/street-${test.info().project.name}.png` });
  await compose(box, "Hold her hand"); await box.getByRole("button", { name: "Nói", exact: true }).click();
  await expect(box.getByText("Thank you, dear.")).toBeVisible(); await axe(page, ".life-quiz");
  for (const s of ["Wait for the green light", "Look left and right", "Walk across the street"]) { await field.fill(s); await field.press("Enter"); }
  await expect(box.getByRole("button", { name: "Tình huống tiếp theo" })).toBeVisible(); await expect(box.getByText("3/4").first()).toBeVisible();
});
test("ô ăn quan: ghép câu để đi quân, Max đi lại; bấm ô cũng được; oẳn tù tì", async ({ page }) => {
  test.setTimeout(90_000);
  const u = await makeUser(); await loginUI(page, u.email); await page.goto("/folk");
  const box = page.getByRole("region", { name: "Ô ăn quan" });
  await axe(page, "main");
  await compose(box, "Take square three and go left"); await box.getByRole("button", { name: "Đi", exact: true }).click();
  await expect(box.getByRole("status").first()).toContainText(/turn/, { timeout: 25_000 });
  await expect(box.getByRole("status").first()).toContainText(/our turn/, { timeout: 40_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/oaq-${test.info().project.name}.png`, fullPage: true });
  await box.getByRole("button", { name: /của bạn, [1-9]\d* quân/ }).first().click();
  await expect(box.getByText("Đi hướng nào?")).toBeVisible();
  await page.getByRole("button", { name: "Oẳn tù tì" }).click();
  const rps = page.getByRole("region", { name: "Oẳn tù tì" }); await compose(rps, "I choose rock"); await rps.getByRole("button", { name: "Đi", exact: true }).click();
  await expect(rps.getByRole("status").first()).toContainText(/You win!|I win!|tie/, { timeout: 8_000 });
});
