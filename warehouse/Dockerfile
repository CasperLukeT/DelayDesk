FROM python:3.12-slim-bookworm@sha256:632b142d1919e68b62ff253ce73cec78dc0ea7ae7809f096f50e36311ac3d0b2

ENV DBT_PROFILES_DIR=/warehouse DBT_SEND_ANONYMOUS_USAGE_STATS=false \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 HOME=/tmp
WORKDIR /warehouse
COPY requirements.txt .
RUN python -m pip install --no-cache-dir --only-binary=:all: -r requirements.txt \
    && chown 10001:10001 /warehouse
COPY dbt_project.yml profiles.yml load.py schema.sql ./
COPY export_segments.py export_monitor.py segment_report.sql ./
COPY models/ models/
COPY tests/ tests/
USER 10001:10001
CMD ["sh", "-c", "python load.py /input/replay.json && dbt build"]
