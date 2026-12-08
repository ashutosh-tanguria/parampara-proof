FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/opt/hf-cache \
    HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 UPLOAD_DIR=/data/uploads DATA_DIR=/data/app \
    PYTHONDONTWRITEBYTECODE=1 PORT=8000
WORKDIR /app
COPY requirements.txt ./
RUN pip install torch==2.13.0 --index-url https://download.pytorch.org/whl/cpu && pip install -r requirements.txt
COPY backend ./backend
COPY scripts ./scripts
RUN python scripts/verify_model.py \
    && useradd --create-home --uid 10001 app \
    && mkdir -p /data/uploads /data/app /opt/hf-cache \
    && chown -R app /data /opt/hf-cache
COPY --from=frontend /app/frontend/dist ./frontend/dist
USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/ready', timeout=4).close()"
CMD ["sh", "-c", "exec uvicorn backend.main:app --host 0.0.0.0 --port ${PORT} --no-access-log"]
