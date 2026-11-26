# CamStudio speech sidecar: subtitles (Moonshine / Faster Whisper / FunASR), translation (Argos /
# OpenRouter) and cloned-voice dub (Pocket TTS / Chatterbox). Only the models picked in
# Settings -> Subtitles are loaded into RAM.
# Python 3.13: the one version where Pocket TTS (numpy>=2) and Chatterbox (torch==2.6) both install.
FROM python:3.13-slim

RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# CPU-only torch (the default CUDA wheels add ~2 GB); 2.6.0 is the version Chatterbox pins
RUN pip install --no-cache-dir torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server.py .

# All model downloads land in /models (a named volume), so they survive rebuilds
ENV PYTHONUNBUFFERED=1 \
    XDG_CACHE_HOME=/models \
    HF_HOME=/models/huggingface \
    MODELSCOPE_CACHE=/models/modelscope \
    ARGOS_PACKAGES_DIR=/models/argos \
    VOICE_DIR=/models/voices
VOLUME /models
EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import socket; socket.create_connection(('localhost', 8765), 2)" || exit 1

CMD ["python", "server.py"]
