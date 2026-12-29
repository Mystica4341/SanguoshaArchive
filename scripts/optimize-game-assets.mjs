import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, "Assets");
const OUT_DIR = path.join(ROOT, "public", "game-assets");
const OUT_CARDS_DIR = path.join(OUT_DIR, "cards");

fs.mkdirSync(OUT_CARDS_DIR, { recursive: true });

const JOBS = [
  { src: "Player Frame.png", out: path.join(OUT_DIR, "player-frame.webp"), width: 520, quality: 88 },
  { src: "S0114 文和乱武·战备游戏牌牌背.png", out: path.join(OUT_DIR, "card-back.webp"), width: 400, quality: 88, cropBox: { leftPct: 0.048, rightPct: 0.048, topPct: 0.036, bottomPct: 0.036 } },
  { src: "HP-Green.png", out: path.join(OUT_DIR, "hp-green.webp"), width: 96, quality: 90 },
  { src: "HP-Orange.png", out: path.join(OUT_DIR, "hp-orange.webp"), width: 96, quality: 90 },
  { src: "HP-Red.png", out: path.join(OUT_DIR, "hp-red.webp"), width: 96, quality: 90 },
  { src: "HP-Half.png", out: path.join(OUT_DIR, "hp-half.webp"), width: 96, quality: 90 },
  { src: "Normal-Sat.png", out: path.join(OUT_CARDS_DIR, "normal-sat.webp"), width: 400, quality: 85 },
  { src: "Fire-Sat.png", out: path.join(OUT_CARDS_DIR, "fire-sat.webp"), width: 400, quality: 85 },
  { src: "Thunder-Sat.png", out: path.join(OUT_CARDS_DIR, "thunder-sat.webp"), width: 400, quality: 85 },
  { src: "Thiem.png", out: path.join(OUT_CARDS_DIR, "thiem.webp"), width: 400, quality: 85 },
  { src: "Dao.png", out: path.join(OUT_CARDS_DIR, "dao.webp"), width: 400, quality: 85 },
  { src: "Tuu.png", out: path.join(OUT_CARDS_DIR, "tuu.webp"), width: 400, quality: 85 },
  { src: "Qua Ha Sach Kieu.png", out: path.join(OUT_CARDS_DIR, "qua-ha-sach-kieu.webp"), width: 400, quality: 85 },
];

let totalSrc = 0;
let totalOut = 0;

for (const job of JOBS) {
  const srcPath = path.join(SRC_DIR, job.src);
  if (!fs.existsSync(srcPath)) {
    console.warn(`[skip] Missing ${srcPath}`);
    continue;
  }
  const srcStat = fs.statSync(srcPath);
  totalSrc += srcStat.size;

  let pipeline = sharp(srcPath);
  if (job.cropBox) {
    const meta = await pipeline.metadata();
    if (meta.width && meta.height) {
      const left = Math.round(meta.width * job.cropBox.leftPct);
      const right = Math.round(meta.width * job.cropBox.rightPct);
      const top = Math.round(meta.height * job.cropBox.topPct);
      const bottom = Math.round(meta.height * job.cropBox.bottomPct);
      pipeline = pipeline.extract({
        left,
        top,
        width: meta.width - left - right,
        height: meta.height - top - bottom,
      });
    }
  } else if (job.trimPct) {
    const meta = await pipeline.metadata();
    if (meta.width && meta.height) {
      const dx = Math.round(meta.width * job.trimPct);
      const dy = Math.round(meta.height * job.trimPct);
      pipeline = pipeline.extract({
        left: dx,
        top: dy,
        width: meta.width - dx * 2,
        height: meta.height - dy * 2,
      });
    }
  }

  await pipeline
    .resize({ width: job.width, withoutEnlargement: true })
    .webp({ quality: job.quality, alphaQuality: 95 })
    .toFile(job.out);

  const outStat = fs.statSync(job.out);
  totalOut += outStat.size;
  console.log(
    `${job.src.padEnd(22)} -> ${path.relative(ROOT, job.out).padEnd(44)} ${(srcStat.size / 1024).toFixed(0)} KB -> ${(outStat.size / 1024).toFixed(1)} KB`
  );
}

console.log(
  `\nDone! Total: ${(totalSrc / 1024 / 1024).toFixed(2)} MB -> ${(totalOut / 1024).toFixed(1)} KB (${(
    (1 - totalOut / totalSrc) *
    100
  ).toFixed(1)}% smaller)`
);
