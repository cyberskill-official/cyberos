---
id: PKB-05
title: Hướng dẫn Cài đặt, Vận hành & Triển khai Personal Knowledge Base
project: Personal-KB
owner: Ryan Truong
status: active
tags: [devops, setup, runbook, deployment, docker, pkb]
---

# 1. Yêu Cầu Môi Trường (Prerequisites)

Để chạy trọn vẹn hệ thống Personal-KB, môi trường máy phát triển cần:
- **Python:** 3.11.x (quản lý qua `uv`).
- **Node.js:** v20.x hoặc v22.x LTS (quản lý qua `pnpm` hoặc `npm`).
- **Docker & Docker Compose:** phiên bản 24.x trở lên.

---

# 2. Cấu Hình Biến Môi Trường (.env)

Tạo file `.env` tại thư mục gốc dự án:
```bash
# OpenAI API Key (sinh embedding & chat completion)
OPENAI_API_KEY=sk-...
LLM_MODEL=gpt-4o-mini
EMBEDDING_MODEL=text-embedding-3-small
EMBEDDING_DIMENSIONS=1536

# Cơ sở dữ liệu Vector & Relational
MEMORY_BACKEND=postgres
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=personal_kb
POSTGRES_HOST=localhost
POSTGRES_PORT=5433

# Caching & Session Memory
REDIS_URL=redis://localhost:6379/0

# Qdrant Vector DB (tuỳ chọn nếu dùng backend qdrant)
QDRANT_URL=http://localhost:6333

# Dev Login (phát triển local không cần Supabase cloud)
DEV_LOGIN=true
CORS_ORIGINS=http://localhost:3000,http://localhost:3001
```

---

# 3. Khởi Động Dịch Vụ Hệ Thống

### 3.1 Khởi động Hạ tầng Docker (Databases & Services)
```bash
docker compose up -d
```
Lệnh trên khởi chạy:
- PostgreSQL 17 + pgvector trên cổng `5433`.
- Redis 8 trên cổng `6379`.
- Qdrant trên cổng `6333`.

### 3.2 Chạy Backend Core API (FastAPI)
```bash
cd backend
uv run --env-file ../.env uvicorn cyberos_ai.main:create_app --factory --port 8000 --reload
```
Kiểm tra sức khỏe dịch vụ:
```bash
curl http://localhost:8000/health
# Trả về: {"status": "ok"}
```

### 3.3 Chạy Frontend Web Chat & Governance UI (Next.js)
```bash
cd frontend
npm install
npm run dev
```
Truy cập giao diện:
- Giao diện trò chuyện: `http://localhost:3001/`
- Giao diện phê duyệt tri thức: `http://localhost:3001/approvals`

---

# 4. Hướng Dẫn Nạp Tri Thức Mới (Ingestion)

Bất kỳ khi nào bạn thêm hoặc sửa đổi file Markdown trong thư mục `knowledge/`:

Chạy script tự động:
```bash
./scripts/ingest.sh
```
Hoặc chạy trực tiếp bằng `uv`:
```bash
cd backend
uv run --env-file ../.env python -m scripts.ingest_sdd_to_vector ../knowledge
```

Nếu muốn xóa hoàn toàn một spec khỏi kho tri thức:
```bash
uv run --env-file ../.env python -m scripts.ingest_sdd_to_vector --delete PKB-01
```

---

# 5. Kiểm Thử Chất Lượng Hệ Thống (Quality Gates)

### 5.1 Backend Pytest Suite
```bash
cd backend
uv run pytest tests/
```

### 5.2 Frontend Vitest & TypeScript Typecheck
```bash
cd frontend
npm run typecheck
npm test -- --run
```
