import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const OCR_DIR = path.join(ROOT, "ocr-service");

function readEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function collectPyFiles(dir) {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__pycache__" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectPyFiles(full));
    } else if (entry.name.endsWith(".py")) {
      files.push(full);
    }
  }
  return files;
}

const envLocal = readEnvFile(path.join(ROOT, ".env.local"));
const envDefault = readEnvFile(path.join(ROOT, ".env"));

const hfToken =
  process.env.HF_TOKEN || envLocal.HF_TOKEN || envDefault.HF_TOKEN || "";
const spaceRepo =
  process.env.HF_OCR_SPACE ||
  envLocal.HF_OCR_SPACE ||
  envDefault.HF_OCR_SPACE ||
  "Mirera/sanguosha-ocr";

const cachedTokenPath = path.join(
  os.homedir(),
  ".cache",
  "huggingface",
  "token"
);
const hasCachedToken = fs.existsSync(cachedTokenPath);

if (!hfToken && !hasCachedToken) {
  console.error("\n❌ Chưa tìm thấy HF_TOKEN để push lên Hugging Face Space!");
  console.error("\nCách thêm token (chỉ làm 1 lần, an toàn & không bao giờ bị push lên GitHub):");
  console.error("  1. Mở https://huggingface.co/settings/tokens → Create new token → chọn loại 'Write' (hoặc Fine-grained có quyền Write tới Space Mirera/sanguosha-ocr).");
  console.error("  2. Mở file .env.local ở thư mục gốc dự án và thêm dòng:");
  console.error("       HF_TOKEN=hf_xxxxxxxxxxxxxxxxxxxxxxxxx");
  console.error("  3. Chạy lại: npm run deploy:ocr\n");
  process.exit(1);
}

if (!fs.existsSync(OCR_DIR)) {
  console.error(`❌ Không tìm thấy thư mục: ${OCR_DIR}`);
  process.exit(1);
}

// Step 1: Syntax-check all Python files before uploading so a syntax typo never breaks the Space
const pyFiles = collectPyFiles(OCR_DIR);
console.log(`🔍 Đang kiểm tra cú pháp ${pyFiles.length} file Python trong ocr-service/...`);
const pyCheck = spawnSync("python", ["-m", "py_compile", ...pyFiles], {
  stdio: "inherit",
});
if (pyCheck.status !== 0) {
  console.error("❌ Kiểm tra cú pháp Python thất bại — đã hủy push lên Hugging Face.");
  process.exit(pyCheck.status ?? 1);
}

// Step 2: Upload ocr-service/ to Hugging Face Space (excluding __pycache__, *.pyc, Dockerfile)
const customMsg = process.argv.slice(2).join(" ").trim();
const commitMessage = customMsg || "Sync ocr-service from SanguoshaArchive";

console.log(`🚀 Đang đồng bộ ocr-service/ lên Space "${spaceRepo}"...`);
const uploadArgs = [
  "upload",
  spaceRepo,
  OCR_DIR,
  ".",
  "--repo-type",
  "space",
  "--exclude",
  "**/__pycache__/*",
  "**/__pycache__/**",
  "__pycache__/*",
  "**/*.pyc",
  "Dockerfile",
  ".DS_Store",
  "--commit-message",
  commitMessage,
];

const childEnv = { ...process.env };
if (hfToken) {
  childEnv.HF_TOKEN = hfToken;
}

const res = spawnSync("huggingface-cli", uploadArgs, {
  stdio: "inherit",
  env: childEnv,
});

if (res.status !== 0) {
  console.error("\n❌ Push lên Hugging Face Space thất bại.");
  process.exit(res.status ?? 1);
}

console.log(`\n✅ Đã push thành công lên https://huggingface.co/spaces/${spaceRepo}`);
console.log(`⏳ Space đang tự khởi động lại (~30–60 giây). Xem log tại: https://huggingface.co/spaces/${spaceRepo}?logs=container\n`);
