# Development image (issue 1.1): dependencies baked in, source mounted by docker-compose for hot reload.
# The slim multi-stage production image is issue 4.3.
FROM python:3.11-slim

COPY --from=ghcr.io/astral-sh/uv:0.11 /uv /uvx /bin/

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-install-project
COPY . .

EXPOSE 8000
# Validate settings first: with --reload, uvicorn would otherwise keep running after the app fails to start.
CMD ["sh", "-c", "python -c 'from cyberos_ai.core.config import get_settings; get_settings()' && exec uvicorn cyberos_ai.main:create_app --factory --host 0.0.0.0 --port 8000 --reload"]
