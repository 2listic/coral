FROM python:3.13-slim-bookworm

LABEL org.opencontainers.image.source="https://github.com/2listic/coral"
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1

COPY backends/python/requirements.txt backends/python/
RUN python -m pip install --no-cache-dir --only-binary=:all: -r backends/python/requirements.txt

COPY --chmod=755 tools/coral-serve/coral-serve /usr/local/bin/coral-serve
COPY schemas/*.schema.json schemas/
COPY backends/python/src/*.py backends/python/src/orchestrator backends/python/src/
COPY backends/python/configuration.schema.json backends/python/
COPY backends/python/examples/browser*.json backends/python/examples/
COPY --chmod=755 docker/coral-directories /app/coral-directories
RUN python backends/python/src/orchestrator compile-profile backends/python/examples/browser-directories.profile.json > machine.json
RUN mkdir -p /var/lib/coral \
    && python backends/python/src/orchestrator compile-profile backends/python/examples/browser-demo.profile.json > /var/lib/coral/demo.config.json \
    && chown -R 65534:65534 /var/lib/coral

USER 65534:65534
EXPOSE 8765/tcp
STOPSIGNAL SIGINT
# Keep docker run arguments before the backend command separator.
ENTRYPOINT ["sh", "-c", "exec coral-serve --container --configuration /var/lib/coral/demo.config.json \"$@\" -- python /app/backends/python/src/orchestrator --service-mode demo", "coral-serve"]
CMD ["--demo-url", "https://2listic.github.io/coral/demo/"]
