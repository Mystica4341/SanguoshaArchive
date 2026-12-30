import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const k = trimmed.slice(0, idx).trim();
    let v = trimmed.slice(idx + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".webp") return "image/webp";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".woff2") return "font/woff2";
  if (ext === ".ttf") return "font/ttf";
  return "application/octet-stream";
}

function walkFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

const BUCKET_NAME = process.env.GAME_ASSETS_BUCKET || "game-assets";
const LOCAL_ASSETS_DIR = path.join(process.cwd(), "public", "game-assets");

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey || serviceKey.includes("your-")) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or valid SUPABASE_SERVICE_ROLE_KEY in .env.local.\n" +
        "Set SUPABASE_SERVICE_ROLE_KEY from Supabase Dashboard -> Project Settings -> API to upload game assets."
    );
    process.exit(1);
  }

  const files = walkFiles(LOCAL_ASSETS_DIR);
  if (files.length === 0) {
    console.error(`No files found in ${LOCAL_ASSETS_DIR}. Run "npm run game:assets" first.`);
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });

  // Ensure public bucket exists
  const { data: buckets } = await supabase.storage.listBuckets();
  if (!buckets?.some((b) => b.name === BUCKET_NAME)) {
    console.log(`Creating public Supabase Storage bucket "${BUCKET_NAME}"...`);
    const { error: createErr } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: true,
    });
    if (createErr) {
      console.error("Failed to create bucket:", createErr.message);
      process.exit(1);
    }
  }

  console.log(`Uploading ${files.length} files to Supabase Storage bucket "${BUCKET_NAME}"...`);
  let uploaded = 0;

  for (const fullPath of files) {
    const relPath = path
      .relative(LOCAL_ASSETS_DIR, fullPath)
      .split(path.sep)
      .join("/");
    const buf = fs.readFileSync(fullPath);
    const { error } = await supabase.storage.from(BUCKET_NAME).upload(relPath, buf, {
      contentType: getContentType(fullPath),
      cacheControl: "31536000",
      upsert: true,
    });
    if (error) {
      console.error(`  [FAIL] ${relPath}: ${error.message}`);
    } else {
      uploaded += 1;
      console.log(`  [OK]   ${relPath} (${(buf.length / 1024).toFixed(1)} KB)`);
    }
  }

  const publicBaseUrl = `${url.replace(/\/+$/, "")}/storage/v1/object/public/${BUCKET_NAME}`;
  console.log(`\nDone! Uploaded ${uploaded}/${files.length} files.`);
  console.log(`\nAdd this environment variable on Vercel / production:`);
  console.log(`NEXT_PUBLIC_GAME_ASSETS_BASE_URL=${publicBaseUrl}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
