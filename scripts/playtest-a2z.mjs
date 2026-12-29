import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const OUT_DIR = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.resolve(process.cwd(), "playtest-out");
const EDGE_PATH = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const BASE_URL = "http://localhost:3000/play";

fs.mkdirSync(OUT_DIR, { recursive: true });

const errors = {
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  layoutIssues: [],
};

async function checkLayout(page, label) {
  const report = await page.evaluate(() => {
    const docOverflowX =
      document.documentElement.scrollWidth > window.innerWidth + 2;
    const docOverflowY =
      document.documentElement.scrollHeight > window.innerHeight + 2;
    const brokenImgs = Array.from(document.querySelectorAll("img"))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute("src"));
    return {
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      scrollH: document.documentElement.scrollHeight,
      docOverflowX,
      docOverflowY,
      brokenImgs,
    };
  });
  if (report.brokenImgs.length > 0) {
    errors.layoutIssues.push({ label, kind: "broken_imgs", imgs: report.brokenImgs });
  }
  return report;
}

async function main() {
  const browser = await chromium.launch({
    executablePath: EDGE_PATH,
    headless: true,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });

  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    recordVideo: {
      dir: OUT_DIR,
      size: { width: 1280, height: 720 },
    },
  });

  const page = await context.newPage();

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      errors.consoleErrors.push(msg.text());
    }
  });
  page.on("pageerror", (err) => {
    errors.pageErrors.push(String(err));
  });
  page.on("response", (res) => {
    if (res.status() >= 400) {
      errors.failedRequests.push({ status: res.status(), url: res.url() });
    }
  });

  const shot = async (name) => {
    const file = path.join(OUT_DIR, `${name}.png`);
    await page.screenshot({ path: file });
    const layout = await checkLayout(page, name);
    console.log(
      `[shot] ${name}.png | brokenImgs=${layout.brokenImgs.length} | overflowX=${layout.docOverflowX} | overflowY=${layout.docOverflowY}`
    );
  };

  console.log("1. Opening Lobby:", BASE_URL);
  await page.goto(BASE_URL, { waitUntil: "networkidle" });
  await page.getByText("Game Server Online").waitFor({ timeout: 10000 });
  await page.waitForTimeout(450);
  await shot("01_lobby");

  console.log("2. Creating Quốc Chiến Test Room...");
  await page.getByRole("button", { name: /TẠO PHÒNG/i }).click();
  await page.waitForURL(/\/play\/[A-Z0-9]+/, { timeout: 10000 });
  await page.getByRole("button", { name: /\+ Thêm Bot AI/i }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(350);
  await page.getByRole("button", { name: /\+ Thêm Bot AI/i }).click();
  await page.waitForTimeout(450);
  await shot("02_waiting_room");

  console.log("3. Starting Match -> General Draft Modal...");
  await page.getByRole("button", { name: /BẮT ĐẦU TRẬN ĐẤU/i }).click();
  await page.getByRole("heading", { name: "CHỌN CHỦ TƯỚNG VÀ PHÓ TƯỚNG" }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1400);
  await shot("03_draft_modal");

  // Pick a valid pair (click first card, then click the first remaining enabled/bright card)
  const draftCards = page.locator("div.grid.grid-cols-2 > div");
  const cardCount = await draftCards.count();
  console.log(`   Draft cards visible: ${cardCount}`);
  let picked = false;
  for (let i = 0; i < cardCount && !picked; i += 1) {
    await draftCards.nth(i).click();
    await page.waitForTimeout(250);
    for (let j = 0; j < cardCount; j += 1) {
      if (j === i) continue;
      const cls = (await draftCards.nth(j).getAttribute("class")) || "";
      if (!cls.includes("cursor-not-allowed")) {
        await draftCards.nth(j).click();
        await page.waitForTimeout(350);
        const confirmBtn = page.getByRole("button", { name: /Xác nhận tướng/i });
        if (await confirmBtn.isEnabled()) {
          picked = true;
          break;
        }
      }
    }
    if (!picked) {
      await page.getByRole("button", { name: /Chọn lại/i }).click();
      await page.waitForTimeout(150);
    }
  }
  await shot("04_draft_selected");

  console.log("4. Confirming generals -> Entering live GameTable...");
  await page.getByRole("button", { name: /Xác nhận tướng/i }).click();
  await page.getByRole("button", { name: /KẾT THÚC LƯỢT/i }).waitFor({ timeout: 10000 });
  await page.waitForTimeout(1100);
  await shot("05_table_start");

  // Reveal primary general to test Quốc Chiến reveal + Tiên phong badge
  const revealPrimaryBtn = page.getByRole("button", { name: /Lật Chủ/i });
  if (await revealPrimaryBtn.isVisible() && await revealPrimaryBtn.isEnabled()) {
    console.log("5. Clicking Lật Chủ...");
    await revealPrimaryBtn.click();
    await page.waitForTimeout(600);
  }

  // Test Audio mixer popover & Stack Log & Test Sandbox Drawer
  console.log("6. Checking Audio Mixer, Stack Log & Test Sandbox...");
  await page.getByRole("button", { name: /Âm thanh/i }).click();
  await page.waitForTimeout(450);
  await shot("06_audio_and_reveal");
  await page.getByRole("button", { name: /Âm thanh/i }).click();
  await page.waitForTimeout(250);

  await page.getByRole("button", { name: /Tùy chọn/i }).click();
  await page.waitForTimeout(450);
  await shot("07_sandbox_drawer");
  // Click "Soi bài & tướng úp của Bot AI" so video shows both sides clearly too!
  const spyBtn = page.getByRole("button", { name: /Soi bài/i });
  if (await spyBtn.isVisible()) {
    await spyBtn.click();
    await page.waitForTimeout(350);
  }
  // Close drawer (X button inside drawer)
  await page.locator("div.fixed.inset-y-0.left-0 button").first().click();
  await page.waitForTimeout(350);

  // Try manually playing a card in hand if playable (to showcase target reticle + flying card!)
  console.log("7. Attempting manual card play + targeting...");
  const handCards = page.locator("[data-hand-anchor] button[data-card-anchor]");
  const hCount = await handCards.count();
  for (let i = 0; i < hCount; i += 1) {
    const cls = (await handCards.nth(i).getAttribute("class")) || "";
    if (!cls.includes("brightness-50")) {
      await handCards.nth(i).click();
      await page.waitForTimeout(350);
      // If opponent seat became targetable, click opponent seat!
      const oppSeat = page.locator('[data-seat-anchor="1"]');
      const oppCursor = (await oppSeat.getAttribute("class")) || "";
      if (oppCursor.includes("cursor-pointer")) {
        await shot("08_target_reticle");
        await oppSeat.click();
        await page.waitForTimeout(350);
      }
      const confirmBtn = page.getByRole("button", { name: /XÁC NHẬN/i });
      if (await confirmBtn.isEnabled()) {
        await confirmBtn.click();
        await page.waitForTimeout(420);
        await shot("09_card_flight_action");
        await page.waitForTimeout(900);
        break;
      }
    }
  }

  // Enable Ủy thác so the entire rest of the match plays out autonomously from A -> Z!
  console.log("8. Enabling Ủy thác -> Watching full A-to-Z match play out to Victory...");
  const delegateBtn = page.getByRole("button", { name: /Ủy thác/i });
  if (await delegateBtn.isVisible()) {
    await delegateBtn.click();
  }

  const maxWaitMs = 95_000;
  const startWait = Date.now();
  let midShotTaken = false;
  let finished = false;
  while (Date.now() - startWait < maxWaitMs) {
    const victoryVisible = await page.getByText("Trận đấu kết thúc").first().isVisible().catch(() => false);
    if (victoryVisible) {
      finished = true;
      await page.waitForTimeout(1000);
      await shot("11_victory");
      break;
    }
    if (!midShotTaken && Date.now() - startWait > 6000) {
      midShotTaken = true;
      await shot("10_midgame_combat");
    }
    await page.waitForTimeout(600);
  }

  if (!finished) {
    console.log("   Match still ongoing after 95s — capturing current live combat state.");
    await shot("11_end_snapshot");
  }

  // Also test short laptop viewport (1024x600) check
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.waitForTimeout(400);
  await shot("12_viewport_1024x600");

  const videoPath = await page.video()?.path();
  await context.close();
  await browser.close();

  const summary = {
    finishedMatch: finished,
    videoPath,
    errors,
  };
  fs.writeFileSync(path.join(OUT_DIR, "report.json"), JSON.stringify(summary, null, 2));
  console.log("\n=== PLAYTEST SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
