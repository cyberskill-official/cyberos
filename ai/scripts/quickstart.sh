#!/usr/bin/env bash
# CyberOS AI Core — 1-Click Zero-Config Quickstart (PoC-D, DEC-116)
# Starts the B4 architecture stack: PostgreSQL 17 (pgvector) + Redis + FastAPI Backend + Next.js Frontend
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
AI_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$AI_DIR"

ENV_ONLY=false
SKIP_INGEST=false
WITH_OLLAMA=false

print_usage() {
    cat <<EOF
Usage: ./scripts/quickstart.sh [OPTIONS]

Options:
  --env-only       Only generate and validate the ai/.env file, then exit without starting containers.
  --skip-ingest    Start the stack and initialize the database schema, but skip the document ingestion step.
  --with-ollama    Start an internal Ollama container (profile: ollama) alongside the B4 stack.
  -h, --help       Show this help message.

EOF
}

# Parse command line options
while [[ $# -gt 0 ]]; do
    case "$1" in
        --env-only)
            ENV_ONLY=true
            shift
            ;;
        --skip-ingest)
            SKIP_INGEST=true
            shift
            ;;
        --with-ollama)
            WITH_OLLAMA=true
            shift
            ;;
        -h|--help)
            print_usage
            exit 0
            ;;
        *)
            echo "Unknown option: $1" >&2
            print_usage
            exit 1
            ;;
    esac
done

echo "=========================================================================="
echo "🚀 CyberOS AI Core — Quickstart Onboarding (B4 Architecture: Postgres + Redis)"
echo "=========================================================================="

# 1. Environment file setup (.env)
ENV_FILE="$AI_DIR/.env"
EXAMPLE_FILE="$AI_DIR/.env.example"

if [[ ! -f "$ENV_FILE" ]]; then
    echo "⚙️ Creating ai/.env from ai/.env.example..."
    cp "$EXAMPLE_FILE" "$ENV_FILE"
fi

generate_random_hex() {
    local length="$1"
    if command -v openssl >/dev/null 2>&1; then
        openssl rand -hex "$((length / 2))"
    else
        python3 -c "import secrets; print(secrets.token_hex($((length / 2))))"
    fi
}

# Helper to ensure key=value exists and is non-empty in .env
ensure_env_var() {
    local key="$1"
    local default_val="$2"

    if ! grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
        echo "${key}=${default_val}" >> "$ENV_FILE"
    else
        local current_val
        current_val="$(grep "^${key}=" "$ENV_FILE" | head -n1 | cut -d'=' -f2-)"
        if [[ -z "${current_val// /}" ]]; then
            # Replace empty value
            if [[ "$OSTYPE" == "darwin"* ]]; then
                sed -i '' "s|^${key}=.*|${key}=${default_val}|" "$ENV_FILE"
            else
                sed -i "s|^${key}=.*|${key}=${default_val}|" "$ENV_FILE"
            fi
        fi
    fi
}

set_env_var_override() {
    local key="$1"
    local val="$2"
    if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
        if [[ "$OSTYPE" == "darwin"* ]]; then
            sed -i '' "s|^${key}=.*|${key}=${val}|" "$ENV_FILE"
        else
            sed -i "s|^${key}=.*|${key}=${val}|" "$ENV_FILE"
        fi
    else
        echo "${key}=${val}" >> "$ENV_FILE"
    fi
}

RANDOM_PG_PASS="$(generate_random_hex 24)"
RANDOM_NEO4J_PASS="$(generate_random_hex 16)"
RANDOM_JWT_SECRET="$(generate_random_hex 32)"

ensure_env_var "PG_MEMORY_PASSWORD" "$RANDOM_PG_PASS"
ensure_env_var "NEO4J_PASSWORD" "$RANDOM_NEO4J_PASS"
ensure_env_var "SUPABASE_JWT_SECRET" "$RANDOM_JWT_SECRET"
ensure_env_var "OPENAI_API_KEY" "ollama"

# Enforce B4 & Dev login requirements
set_env_var_override "MEMORY_BACKEND" "postgres"
set_env_var_override "DEV_LOGIN" "true"
set_env_var_override "NEXT_PUBLIC_DEV_LOGIN" "1"
set_env_var_override "ADMIN_USER_IDS" "00000000-0000-0000-0000-000000000001"

# Ensure local host URLs for dev mode
PG_PASS_ACTUAL="$(grep "^PG_MEMORY_PASSWORD=" "$ENV_FILE" | head -n1 | cut -d'=' -f2-)"
set_env_var_override "POSTGRES_URL" "postgresql://cyberos:${PG_PASS_ACTUAL}@localhost:5433/memory"

CURRENT_SUPABASE_URL="$(grep "^SUPABASE_URL=" "$ENV_FILE" | head -n1 | cut -d'=' -f2-)"
if [[ -z "${CURRENT_SUPABASE_URL// /}" ]]; then
    set_env_var_override "SUPABASE_URL" "http://localhost:54321"
fi

echo "✅ Environment configuration ai/.env verified (B4 PostgreSQL mode active)."

if [[ "$ENV_ONLY" == true ]]; then
    echo "💡 --env-only specified. Exiting successfully."
    exit 0
fi

# 2. Check Docker availability
if ! command -v docker >/dev/null 2>&1; then
    echo "❌ Error: Docker is not installed or not available in PATH." >&2
    exit 1
fi

if ! docker info >/dev/null 2>&1; then
    echo "❌ Error: Docker daemon is not running. Please start Docker." >&2
    exit 1
fi

# 3. Start containers
COMPOSE_PROFILES="--profile postgres"
if [[ "$WITH_OLLAMA" == true ]]; then
    COMPOSE_PROFILES="$COMPOSE_PROFILES --profile ollama"
    echo "📦 Starting services (Postgres, Redis, Ollama, Backend, Frontend)..."
    docker compose $COMPOSE_PROFILES up -d --build pg-memory memory-redis ollama
else
    echo "📦 Starting B4 services (Postgres, Redis, Backend, Frontend)..."
    docker compose $COMPOSE_PROFILES up -d --build pg-memory memory-redis
fi

# Start app services without pulling in vector-db/graph-db
docker compose $COMPOSE_PROFILES up -d --no-deps --build ai-backend ai-frontend

# 4. Wait for health checks
echo "⏳ Waiting for services to become healthy..."

wait_for_url() {
    local url="$1"
    local name="$2"
    local max_retries="${3:-30}"
    local count=0

    while [[ $count -lt $max_retries ]]; do
        if curl -s -f -o /dev/null "$url"; then
            echo "   ✓ $name is ready ($url)"
            return 0
        fi
        sleep 2
        count=$((count + 1))
    done

    echo "❌ Timeout waiting for $name at $url. Check logs with 'docker compose logs'." >&2
    return 1
}

wait_for_url "http://127.0.0.1:8000/health" "AI Backend API" 30
wait_for_url "http://127.0.0.1:3000/login" "AI Chat Frontend" 20

# 5. Initialize Schema
echo "⚙️ Initializing database schema on PostgreSQL (pgvector)..."
TOKEN="$(docker compose exec -T ai-backend python -m scripts.dev_token | tr -d '\r\n')"
INIT_RES="$(curl -s -X POST http://127.0.0.1:8000/api/v1/system/init-db -H "Authorization: Bearer $TOKEN")"
echo "   Schema init response: $INIT_RES"

# 6. Ingest Mock Data
if [[ "$SKIP_INGEST" == false ]]; then
    echo "📚 Ingesting SDD mock data into PostgreSQL..."
    set +e
    docker compose exec -T ai-backend python -m scripts.ingest_sdd_to_vector
    INGEST_CODE=$?
    set -e
    if [[ $INGEST_CODE -ne 0 ]]; then
        echo "⚠️ Note: Ingestion exited with code $INGEST_CODE (likely LLM/embedding model is downloading or not yet loaded)."
        echo "   You can run ingestion manually at any time with:"
        echo "   docker compose exec -T ai-backend python -m scripts.ingest_sdd_to_vector"
    else
        echo "   ✓ Ingestion completed successfully."
    fi
else
    echo "⏩ Ingestion skipped (--skip-ingest specified)."
fi

# 7. Ready Summary
echo ""
echo "=========================================================================="
echo "🎉 CyberOS AI Core is LIVE and ready!"
echo "=========================================================================="
echo "🖥️  Chat UI:    http://localhost:3000 (Sign in with 1-click 'Dev Sign-in' button)"
echo "📖 Swagger API: http://localhost:8000/docs"
echo "🔍 Healthcheck: http://localhost:8000/health"
echo "=========================================================================="
echo "To stop the stack:  docker compose --profile postgres down"
echo "To view logs:       docker compose logs -f"
echo "=========================================================================="
