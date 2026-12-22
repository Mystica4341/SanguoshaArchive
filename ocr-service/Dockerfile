FROM python:3.10-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HOME=/app/.cache/huggingface \
    TORCH_HOME=/app/.cache/torch \
    PADDLEOCR_HOME=/app/.cache/paddleocr \
    PORT=7860

RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender1 \
    libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt /app/requirements.txt

# Install CPU-only PyTorch + Gradio + OCR dependencies
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir torch==2.8.0 torchvision==0.23.0 --index-url https://download.pytorch.org/whl/cpu && \
    pip install --no-cache-dir gradio==4.44.1 && \
    pip install --no-cache-dir -r /app/requirements.txt

COPY ocr_core /app/ocr_core
COPY app.py /app/app.py

# Create writable cache dir for non-root user (uid 1000)
RUN mkdir -p /app/.cache /home/user/.paddleocr /root/.paddleocr && \
    chmod -R 777 /app/.cache /home/user /app

# Optional build-time warmup (downloads VietOCR vgg_seq2seq weights into image cache)
ARG PRELOAD_MODELS=1
RUN if [ "$PRELOAD_MODELS" = "1" ]; then \
      python -c "from ocr_core.engines import warmup_models; warmup_models()" || true; \
    fi

EXPOSE 7860

CMD ["python", "app.py"]
