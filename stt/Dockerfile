# CamStudio speech-to-text sidecar: Moonshine (ONNX), Faster Whisper, FunASR SenseVoice.
# Only the engine picked in Settings -> Subtitles is loaded into RAM.
FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# CPU-only torch for FunASR (the default CUDA wheels add ~2 GB)
RUN pip install --no-cache-dir torch torchaudio --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py .

# All model downloads land in /models (a named volume), so they survive rebuilds
ENV PYTHONUNBUFFERED=1 \
    XDG_CACHE_HOME=/models \
    HF_HOME=/models/huggingface \
    MODELSCOPE_CACHE=/models/modelscope
VOLUME /models
EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import socket; socket.create_connection(('localhost', 8765), 2)" || exit 1

CMD ["python", "server.py"]
