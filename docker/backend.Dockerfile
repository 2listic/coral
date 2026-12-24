FROM python:3.13-slim-bookworm

LABEL org.opencontainers.image.source="https://github.com/2listic/coral"
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1

COPY backend/requirements.txt backend/
RUN python -m pip install --no-cache-dir --only-binary=:all: -r backend/requirements.txt

COPY schemas/*.schema.json schemas/
COPY backend/*.py backend/orchestrator backend/configuration.schema.json backend/
COPY backend/examples/browser*.json backend/examples/
COPY --chmod=755 docker/coral-directories /app/coral-directories
RUN python backend/orchestrator compile-profile backend/examples/browser-directories.profile.json > machine.json
RUN mkdir -p /var/lib/coral \
    && python backend/orchestrator compile-profile backend/examples/browser-demo.profile.json > /var/lib/coral/demo.config.json \
    && chown -R 65534:65534 /var/lib/coral

USER 65534:65534
EXPOSE 8765/tcp
STOPSIGNAL SIGINT
ENTRYPOINT ["python", "-u", "backend/demo_http.py", "--container", "--edit-demo-executable", "--configuration", "/var/lib/coral/demo.config.json"]
CMD ["--demo-url", "https://2listic.github.io/coral/demo/"]
