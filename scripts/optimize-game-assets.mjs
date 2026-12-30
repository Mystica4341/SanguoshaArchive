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
  { src: "Thuan Thu Khien Duong.png", out: path.join(OUT_CARDS_DIR, "thuan-thu-khien-duong.webp"), width: 320, quality: 86 },
  { src: "Vo Trung Sinh Huu.png", out: path.join(OUT_CARDS_DIR, "vo-trung-sinh-huu.webp"), width: 320, quality: 86 },
  { src: "Quyet Dau.png", out: path.join(OUT_CARDS_DIR, "quyet-dau.webp"), width: 320, quality: 86 },
  { src: "Nam Man Nhap Xam.png", out: path.join(OUT_CARDS_DIR, "nam-man-xam-nhap.webp"), width: 320, quality: 86 },
  { src: "Van Tien Te Phat.png", out: path.join(OUT_CARDS_DIR, "van-tien-te-phat.webp"), width: 320, quality: 86 },
  { src: "Dao Vien Ket Nghia.png", out: path.join(OUT_CARDS_DIR, "dao-vien-ket-nghia.webp"), width: 320, quality: 86 },
  { src: "Vo Giai Kha Kich.png", out: path.join(OUT_CARDS_DIR, "vo-giai-kha-kich.webp"), width: 320, quality: 86 },
  { src: "Gia Cat Lien No.png", out: path.join(OUT_CARDS_DIR, "gia-cat-lien-no.webp"), width: 320, quality: 86 },
  { src: "Thanh Cong Kiem.png", out: path.join(OUT_CARDS_DIR, "thanh-hong-kiem.webp"), width: 320, quality: 86 },
  { src: "Chu Tuoc Vu Phien.png", out: path.join(OUT_CARDS_DIR, "chu-tuoc-vu-phien.webp"), width: 320, quality: 86 },
  { src: "Quan Thach Phu.png", out: path.join(OUT_CARDS_DIR, "quan-thach-phu.webp"), width: 320, quality: 86 },
  { src: "Truong Bat Xa Mau.png", out: path.join(OUT_CARDS_DIR, "truong-bat-xa-mau.webp"), width: 320, quality: 86 },
  { src: "Bat Quai Tran.png", out: path.join(OUT_CARDS_DIR, "bat-quai-tran.webp"), width: 320, quality: 86 },
  { src: "Nhan Vuong Thuan.png", out: path.join(OUT_CARDS_DIR, "nhan-vuong-thuan.webp"), width: 320, quality: 86 },
  { src: "Dang Giap.png", out: path.join(OUT_CARDS_DIR, "dang-giap.webp"), width: 320, quality: 86 },
  { src: "Moc Nguu Luu Ma.png", out: path.join(OUT_CARDS_DIR, "moc-nguu-luu-ma.webp"), width: 320, quality: 86 },
  { src: "Xinh Tho.png", out: path.join(OUT_CARDS_DIR, "xich-tho.webp"), width: 320, quality: 86 },
  { src: "Dai Uyen.png", out: path.join(OUT_CARDS_DIR, "dai-uyen.webp"), width: 320, quality: 86 },
  { src: "Tu Tuynh.png", out: path.join(OUT_CARDS_DIR, "tu-tuynh.webp"), width: 320, quality: 86 },
  { src: "Kinh Pham.png", out: path.join(OUT_CARDS_DIR, "kinh-pham.webp"), width: 320, quality: 86 },
  { src: "Dich Lo.png", out: path.join(OUT_CARDS_DIR, "dich-lo.webp"), width: 320, quality: 86 },
  { src: "Tuyet Anh.png", out: path.join(OUT_CARDS_DIR, "tuyet-anh.webp"), width: 320, quality: 86 },
  { src: "Trao Hoanh Phi Dien.png", out: path.join(OUT_CARDS_DIR, "trao-hoang-phi-dien.webp"), width: 320, quality: 86 },
  { src: "Hoa Lu.png", out: path.join(OUT_CARDS_DIR, "hoa-lu.webp"), width: 320, quality: 86 },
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
