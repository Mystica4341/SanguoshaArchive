---
title: Sanguosha Archive OCR
emoji: 📚
colorFrom: purple
colorTo: green
sdk: gradio
sdk_version: "4.44.1"
python_version: "3.10"
app_file: app.py
pinned: false
---

# Sanguosha Archive — Python OCR Service (VietOCR + PaddleOCR)

Self-hosted, **100% free / zero-quota** high-accuracy OCR backend for **Sanguosha Archive**:
- **Vietnamese (`vie`):** PaddleOCR DBNet line detection + **VietOCR (`vgg_seq2seq`)** (~98–99% diacritic accuracy) + 4-suit (`♥ ♦ ♣ ♠`) CV detector.
- **Chinese (`chi_sim`, `chi_tra`, `chi_sim_vert`):** PaddleOCR PP-OCRv4.
- **Structured Card Auto-Fill (`/ocr/auto-fill`):** Extracts Mode, DIY, Faction (single & dual), Card Code, Pack Number, HP (Yin-Yang / Magatama / 2-mode Position HP), Title, Calligraphy General Name, Companion (`Châu Liên`), and structured Skills (`Diễn Sinh Kỹ`, tags, frequencies, `♥ ♦ ♣ ♠`).

## Option 1: 100% Free Deploy on Hugging Face Spaces — Gradio SDK (Recommended)

> **Free tier:** Hugging Face Spaces provides **Gradio SDK + CPU basic (2 vCPU · 16 GB RAM)** completely free — no credit card required! Our `app.py` mounts Gradio on top of FastAPI so `/health`, `/ocr/scan`, and `/ocr/auto-fill` work out of the box.

1. Sign in at [huggingface.co/spaces](https://huggingface.co/spaces) and click **Create new Space**.
2. Set:
   - **Space name:** e.g. `sanguosha-ocr`
   - **Space SDK:** **Gradio** (Blank template)
   - **Hardware:** **CPU basic — 2 vCPU · 16 GB RAM (Free)**
   - **Visibility:** Public
3. Upload these files from `ocr-service/` to the root of your Space (via Git or **Files → Add file → Upload files**):
   - `README.md` (keeps `python_version: 3.10` & `sdk: gradio`!)
   - `app.py`
   - `requirements.txt`
   - `packages.txt`
   - `ocr_core/` folder (`__init__.py`, `main.py`, `engines.py`, `suit_detector.py`, `card_analyzer.py`)
4. *(Optional)* In Space **Settings → Variables and secrets**, add a secret `OCR_SERVICE_SECRET` (any random password) so only your Next.js app can call the OCR API.
5. Wait ~3–5 minutes for the Space to install dependencies and reach **Running**. Copy your Space direct URL:
   ```
   https://<your-username>-sanguosha-ocr.hf.space
   ```
   *(You can also get it via the `•••` menu → **Embed this Space** → **Direct URL**.)*
6. Paste that URL into **Sanguosha Archive → `/admin` → Cài đặt → Python OCR Server** (or set `OCR_SERVICE_URL` in Vercel `.env`) and click **Test kết nối**!

## Option 2: Run Locally with Python (3.10)

```bash
cd ocr-service
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

Then set `OCR_SERVICE_URL=http://localhost:7860` in `.env.local` (or in `/admin` Settings).

## Option 3: Run on a VPS with Docker

```bash
cd ocr-service
docker build -t sanguosha-ocr .
docker run -p 7860:7860 -e OCR_SERVICE_SECRET=my-secret sanguosha-ocr
```
