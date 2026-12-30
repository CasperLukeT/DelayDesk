FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS planner
WORKDIR /build
COPY web/package.json web/package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
RUN npm run build -- --mode service \
    && mv dist/replay.json /replay.json \
    && mv dist/explanations /explanations

FROM python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2 AS runtime
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
COPY api/requirements.txt api/requirements.txt
RUN python -m pip install --no-cache-dir --only-binary=:all: -r api/requirements.txt
COPY api/ api/
COPY --from=planner /replay.json web/public/replay.json
COPY --from=planner /explanations/ web/public/explanations/
COPY --from=planner /build/public/playbook.json web/public/playbook.json
COPY --from=planner /build/public/embeddings.json web/public/embeddings.json
COPY --from=planner /build/public/mornings.json web/public/mornings.json
COPY --from=planner /build/public/mornings/ web/public/mornings/
COPY --from=planner /build/dist/ web/dist/
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=8s --start-period=5s --retries=3 \
    CMD ["python", "-c", "from urllib.request import urlopen; urlopen('http://127.0.0.1:8000/readyz', timeout=7).close()"]
CMD ["python", "-m", "uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]

FROM runtime AS search
USER root
COPY api/search-requirements.txt api/search-requirements.txt
COPY pipeline/fetch_encoder.py pipeline/
RUN python -m pip install --no-cache-dir --only-binary=:all: -r api/search-requirements.txt \
    && python -m pipeline.fetch_encoder /opt/minilm
ENV DELAYDESK_ENCODER=/opt/minilm
COPY pipeline/build_briefings.py pipeline/
COPY --from=planner /build/public/briefings.json web/public/briefings.json
USER 10001:10001

FROM runtime AS app
