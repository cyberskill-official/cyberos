"""Data Management & Storage Hub APIs for CyberOS (/api/v1/data).

Supports Dynamic Storage Adapter:
- Qdrant Vector Engine (when memory_backend == 'qdrant-neo4j')
- PostgreSQL 17 + pgvector (when memory_backend == 'postgres')
- Local Disk (knowledge/*.md)
- Redis 7 (Session Cache)
- Proposals Staging (JSON Governance)
"""

import logging
import re
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from pydantic import BaseModel, Field
from qdrant_client import models

from cyberos_ai.api.deps import require_admin
from cyberos_ai.core.access import Access
from cyberos_ai.services.ingestion import ingest_normalized
from cyberos_ai.services.normalized import normalized_from_path

log = logging.getLogger(__name__)
DEFAULT_PROJECT = "CyberOS"

# the data hub reads and writes every document, whoever may read it: admins only (PoC-B)
router = APIRouter(prefix="/api/v1/data", tags=["data-hub"], dependencies=[Depends(require_admin)])


# --- Schemas ---

class CatalogItem(BaseModel):
    spec_id: str
    title: str
    project_id: str = "CyberOS"
    file_name: str
    file_size_bytes: int
    chunk_count: int
    in_vector_db: bool
    in_documents: bool
    last_modified: str


class CatalogResponse(BaseModel):
    total_specs: int
    total_chunks: int
    storage_backend: str
    projects: list[str] = []
    project_counts: dict[str, int] = {}
    items: list[CatalogItem]


class StorageTierStats(BaseModel):
    name: str
    engine: str
    status: str
    metrics: dict[str, Any]


class TopologyResponse(BaseModel):
    storage_backend: str
    embedding_model: str
    embedding_dimensions: int
    tiers: list[StorageTierStats]
    timestamp: str


class ConsistencyAuditResult(BaseModel):
    total_disk_files: int
    total_db_specs: int
    missing_in_db: list[str]  # files on disk without vectors in DB
    orphan_in_db: list[str]   # specs in DB without file on disk
    consistency_percentage: float
    audit_passed: bool
    timestamp: str


class ChunkItem(BaseModel):
    chunk_id: int | str
    chunk_key: str
    chunk_index: int
    headings: list[str]
    content: str
    token_estimate: int
    status: str
    valid_from: str | None = None


class ChunksListResponse(BaseModel):
    spec_id: str
    total_chunks: int
    chunks: list[ChunkItem]


class RetrievalTestRequest(BaseModel):
    query: str = Field(..., min_length=1, description="Search query to test")
    limit: int = Field(5, ge=1, le=20)
    project_id: str | None = Field(None, description="Lọc theo dự án nếu có")


class HitItem(BaseModel):
    spec_ids: list[str]
    headings: list[str]
    source: str
    score: float
    text_preview: str
    project_id: str = "CyberOS"


class RetrievalTestResponse(BaseModel):
    query: str
    took_ms: float
    total_hits: int
    results: list[HitItem]


# --- Helpers ---

def get_knowledge_dir() -> Path:
    candidates = [
        Path("mock_data"),
        Path("../mock_data"),
        Path("knowledge"),
        Path("../knowledge"),
    ]
    for cand in candidates:
        if cand.exists() and cand.is_dir():
            return cand.resolve()
    d = Path("mock_data")
    d.mkdir(parents=True, exist_ok=True)
    return d.resolve()


def extract_title(content: str, default: str) -> str:
    fm_match = re.search(r"^---\s*\n(.*?)\n---", content, re.DOTALL)
    if fm_match:
        title_line = re.search(r"^title:\s*(.*)$", fm_match.group(1), re.MULTILINE)
        if title_line:
            return title_line.group(1).strip().strip('"\'')
    h1_match = re.search(r"^#\s+(.+)$", content, re.MULTILINE)
    if h1_match:
        return h1_match.group(1).strip()
    return default


def extract_project(file_path: Path, content: str, default: str = "CyberOS") -> str:
    fm_match = re.search(r"^---\s*\n(.*?)\n---", content, re.DOTALL)
    if fm_match:
        proj_line = re.search(r"^(?:project|project_id):\s*(.*)$", fm_match.group(1), re.MULTILINE)
        if proj_line:
            val = proj_line.group(1).strip().strip('"\'')
            if val:
                return val
    parent_name = file_path.parent.name
    if parent_name not in ("knowledge", "proposals", "docs", "archive", "."):
        return parent_name
    return default


def find_spec_path(knowledge_dir: Path, spec_id: str) -> Path | None:
    cleaned = re.sub(r"[^A-Za-z0-9_.-]", "_", spec_id)
    if not cleaned:
        return None
    direct = (knowledge_dir / f"{cleaned}.md").resolve()
    if direct.exists() and direct.is_file() and direct.is_relative_to(knowledge_dir):
        return direct
    for f in knowledge_dir.rglob(f"{cleaned}.md"):
        if f.is_file() and "proposals" not in f.parts and f.resolve().is_relative_to(knowledge_dir):
            return f.resolve()
    return None


def safe_create_spec_path(knowledge_dir: Path, spec_id: str, project_id: str = "CyberOS") -> Path:
    cleaned_spec = re.sub(r"[^A-Za-z0-9_.-]", "_", spec_id)
    cleaned_proj = re.sub(r"[^A-Za-z0-9_.-]", "_", project_id.strip()) if project_id else "CyberOS"
    if not cleaned_spec:
        raise HTTPException(status_code=400, detail="Mã tài liệu không hợp lệ")
    if cleaned_proj and cleaned_proj != "CyberOS":
        proj_dir = (knowledge_dir / cleaned_proj).resolve()
        if not proj_dir.is_relative_to(knowledge_dir):
            raise HTTPException(status_code=400, detail="Đường dẫn dự án không hợp lệ (path traversal)")
        proj_dir.mkdir(parents=True, exist_ok=True)
        file_path = (proj_dir / f"{cleaned_spec}.md").resolve()
    else:
        file_path = (knowledge_dir / f"{cleaned_spec}.md").resolve()
    if not file_path.is_relative_to(knowledge_dir):
        raise HTTPException(status_code=400, detail="Đường dẫn không hợp lệ (path traversal)")
    return file_path


def safe_spec_path(knowledge_dir: Path, spec_id: str) -> Path:
    found = find_spec_path(knowledge_dir, spec_id)
    if found:
        return found
    cleaned = re.sub(r"[^A-Za-z0-9_.-]", "_", spec_id)
    if not cleaned:
        raise HTTPException(status_code=400, detail="Mã tài liệu không hợp lệ")
    file_path = (knowledge_dir / f"{cleaned}.md").resolve()
    if not file_path.is_relative_to(knowledge_dir):
        raise HTTPException(status_code=400, detail="Đường dẫn không hợp lệ (path traversal)")
    return file_path


async def _run_async_ingestion(request: Request, spec_file: Path, spec_id: str) -> None:
    try:
        log.info("[DataHub] Bắt đầu background ingestion cho: %s", spec_id)
        embedder = getattr(request.app.state.retriever, "_embedder", None)
        stores = request.app.state.stores
        doc = normalized_from_path(spec_file)
        report = await ingest_normalized(
            [doc], embedder=embedder, vectors=stores.vectors, documents=stores.documents, observed_at=datetime.now(UTC)
        )
        await _stale(request, report.changed, doc.project_id)
        log.info("[DataHub] Hoàn tất background ingestion cho: %s", spec_id)
    except Exception as e:
        log.exception("[DataHub] Lỗi trong background ingestion cho %s: %s", spec_id, e)


async def _stale(request: Request, changed: bool, *project_ids: str) -> None:
    """Cached answers of these projects were built on what just changed: no longer served (PoC-B)."""
    cache = getattr(request.app.state, "cache", None)
    if changed and cache is not None:
        for project_id in project_ids:
            await cache.bump_version(project_id)


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8") if path.exists() else ""


# --- Endpoints ---

@router.get("/catalog", response_model=CatalogResponse)
async def list_catalog(request: Request, project: str | None = Query(None)) -> CatalogResponse:
    """Liệt kê toàn bộ tài liệu nguồn trong kho và trạng thái đồng bộ sang Vector DB."""
    knowledge_dir = get_knowledge_dir()
    stores = request.app.state.stores
    settings = request.app.state.settings

    chunk_counts: dict[str, int] = {}

    # 1. Query chunks from PostgreSQL if active
    if stores.pg is not None:
        try:
            schema = settings.postgres_schema
            query = f"SELECT spec_id, count(*)::int as count FROM {schema}.chunks WHERE valid_to IS NULL GROUP BY spec_id;"
            rows = await stores.pg.fetch(query)
            for r in rows:
                chunk_counts[r["spec_id"]] = r["count"]
        except Exception as e:
            log.warning("[DataHub] Không thể lấy chunk count từ Postgres: %s", e)

    # 2. Query chunks from Qdrant if active
    elif stores.qdrant is not None:
        try:
            coll = settings.qdrant_collection
            # Scroll points with valid_to is null
            scroll_res = await stores.qdrant.scroll(
                collection_name=coll,
                scroll_filter=models.Filter(
                    must=[models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))]
                ),
                limit=1000,
                with_payload=True,
                with_vectors=False,
            )
            for p in scroll_res[0]:
                sid = (p.payload or {}).get("spec_id")
                if sid:
                    chunk_counts[sid] = chunk_counts.get(sid, 0) + 1
        except Exception as e:
            log.warning("[DataHub] Không thể lấy chunk count từ Qdrant: %s", e)

    # Query documents in DocumentStore
    doc_ids: set[str] = set()
    try:
        all_docs = await stores.documents.all(access=Access.everything())  # admin only (PoC-B)
        doc_ids = {d.spec_id for d in all_docs}
    except Exception as e:
        log.warning("[DataHub] Không thể lấy all docs từ DocumentStore: %s", e)

    items: list[CatalogItem] = []
    total_chunks = 0
    all_projects: set[str] = set()
    project_counts: dict[str, int] = {}

    if knowledge_dir.exists():
        for p in sorted(knowledge_dir.rglob("*.md")):
            if p.is_file() and not p.name.startswith(".") and "proposals" not in p.parts:
                spec_id = p.stem
                file_size = p.stat().st_size
                mtime = datetime.fromtimestamp(p.stat().st_mtime, tz=UTC).isoformat()
                try:
                    content = p.read_text(encoding="utf-8")
                    title = extract_title(content, default=spec_id)
                    spec_project = extract_project(p, content, default="CyberOS")
                except Exception:
                    title = spec_id
                    spec_project = "CyberOS"

                all_projects.add(spec_project)
                project_counts[spec_project] = project_counts.get(spec_project, 0) + 1

                c_count = chunk_counts.get(spec_id, 0)
                total_chunks += c_count

                # Filter by project query param if specified (and not 'ALL')
                if project and project != "ALL" and spec_project != project:
                    continue

                items.append(
                    CatalogItem(
                        spec_id=spec_id,
                        title=title,
                        project_id=spec_project,
                        file_name=p.name,
                        file_size_bytes=file_size,
                        chunk_count=c_count,
                        in_vector_db=c_count > 0,
                        in_documents=spec_id in doc_ids,
                        last_modified=mtime,
                    )
                )

    projects_list = sorted(list(all_projects))
    if not projects_list:
        projects_list = ["CyberOS"]

    return CatalogResponse(
        total_specs=len(items),
        total_chunks=total_chunks,
        storage_backend=stores.backend,
        projects=projects_list,
        project_counts=project_counts,
        items=items,
    )


@router.post("/upload", status_code=status.HTTP_202_ACCEPTED)
async def upload_document(
    request: Request,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    project_id: str = Form("CyberOS"),
) -> dict[str, Any]:
    """Tải lên tài liệu mới (.md, .txt), lưu vào kho knowledge và trigger nhúng vector tự động."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="Không có file được chọn")

    filename = file.filename
    if not (filename.endswith(".md") or filename.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ file định dạng Markdown (.md) hoặc Text (.txt)")

    raw_stem = Path(filename).stem
    cleaned_spec_id = re.sub(r"[^A-Za-z0-9_.-]", "_", raw_stem)
    if not cleaned_spec_id:
        cleaned_spec_id = f"doc_{int(time.time())}"

    safe_project = re.sub(r"[^A-Za-z0-9_.-]", "_", project_id.strip()) if project_id else "CyberOS"
    knowledge_dir = get_knowledge_dir()
    target_path = safe_create_spec_path(knowledge_dir, cleaned_spec_id, safe_project)

    content_bytes = await file.read()
    content_str = content_bytes.decode("utf-8", errors="replace")

    # If file does not have project frontmatter, ensure it is added
    if not re.search(r"^---\s*\n.*?(?:project|project_id):\s*.*?\n---", content_str, re.DOTALL):
        if content_str.startswith("---\n"):
            parts = content_str.split("---\n", 2)
            if len(parts) >= 3:
                content_str = f"---\nproject: {safe_project}\n{parts[1]}---\n{parts[2]}"
            else:
                content_str = f"---\nproject: {safe_project}\n---\n\n{content_str}"
        else:
            content_str = f"---\nproject: {safe_project}\n---\n\n{content_str}"

    target_path.write_text(content_str, encoding="utf-8")

    # Queue background ingestion
    background_tasks.add_task(_run_async_ingestion, request, target_path, cleaned_spec_id)

    return {
        "status": "processing",
        "spec_id": cleaned_spec_id,
        "project_id": safe_project,
        "file_name": target_path.name,
        "message": f"Tài liệu {cleaned_spec_id} thuộc dự án [{safe_project}] đã được lưu và đang xử lý cắt đoạn/nhúng vector trong nền.",
    }

    filename = file.filename
    if not (filename.endswith(".md") or filename.endswith(".txt")):
        raise HTTPException(status_code=400, detail="Chỉ hỗ trợ file định dạng Markdown (.md) hoặc Text (.txt)")

    raw_stem = Path(filename).stem
    cleaned_spec_id = re.sub(r"[^A-Za-z0-9_.-]", "_", raw_stem)
    if not cleaned_spec_id:
        cleaned_spec_id = f"doc_{int(time.time())}"

    knowledge_dir = get_knowledge_dir()
    target_path = safe_spec_path(knowledge_dir, cleaned_spec_id)

    content_bytes = await file.read()
    target_path.write_bytes(content_bytes)

    # Queue background ingestion
    background_tasks.add_task(_run_async_ingestion, request, target_path, cleaned_spec_id)

    return {
        "status": "processing",
        "spec_id": cleaned_spec_id,
        "file_name": target_path.name,
        "message": f"Tài liệu {cleaned_spec_id} đã được lưu và đang xử lý cắt đoạn/nhúng vector trong nền.",
    }


@router.post("/reindex/{spec_id}", status_code=status.HTTP_202_ACCEPTED)
async def reindex_spec(
    spec_id: str,
    request: Request,
    background_tasks: BackgroundTasks,
) -> dict[str, Any]:
    """Kích hoạt chạy lại quá trình phân mảnh và sinh embedding cho tài liệu."""
    knowledge_dir = get_knowledge_dir()
    target_path = safe_spec_path(knowledge_dir, spec_id)

    if not target_path.exists():
        raise HTTPException(status_code=404, detail=f"Không tìm thấy file tài liệu {spec_id}.md")

    background_tasks.add_task(_run_async_ingestion, request, target_path, spec_id)

    return {
        "status": "processing",
        "spec_id": spec_id,
        "message": f"Đã kích hoạt re-index cho {spec_id}. Đang chạy trong nền.",
    }


@router.delete("/documents/{spec_id}")
async def delete_document(spec_id: str, request: Request) -> dict[str, Any]:
    """Xóa tài liệu khỏi đĩa cứng và dọn sạch dữ liệu liên quan trong Vector Store."""
    knowledge_dir = get_knowledge_dir()
    target_path = safe_spec_path(knowledge_dir, spec_id)

    stores = request.app.state.stores

    try:
        await stores.vectors.delete_source(spec_id)
    except Exception as e:
        log.warning("[DataHub] Lỗi khi delete_source trong vectors: %s", e)

    try:
        await stores.documents.delete(spec_id)
    except Exception as e:
        log.warning("[DataHub] Lỗi khi delete trong document store: %s", e)

    await _stale(request, True, *{DEFAULT_PROJECT, extract_project(target_path, _read(target_path))})

    file_deleted = False
    if target_path.exists():
        target_path.unlink()
        file_deleted = True

    return {
        "status": "deleted",
        "spec_id": spec_id,
        "file_deleted": file_deleted,
        "message": f"Đã xóa tài liệu {spec_id} và dọn sạch các vector liên quan.",
    }


@router.get("/topology", response_model=TopologyResponse)
async def get_storage_topology(request: Request) -> TopologyResponse:
    """Trả về chi tiết hiện trạng phân bổ lưu trữ trên toàn bộ các tầng dữ liệu (Dynamic Adapter)."""
    settings = request.app.state.settings
    stores = request.app.state.stores
    knowledge_dir = get_knowledge_dir()

    tiers: list[StorageTierStats] = []

    # 1. Local Disk Store
    local_files = [p for p in knowledge_dir.rglob("*.md") if p.is_file() and not p.name.startswith(".") and "proposals" not in p.parts] if knowledge_dir.exists() else []
    local_bytes = sum(p.stat().st_size for p in local_files)
    tiers.append(
        StorageTierStats(
            name="Kho Tệp Tin Cục Bộ (Local Files)",
            engine="POSIX File System",
            status="Active",
            metrics={
                "path": str(knowledge_dir),
                "total_documents": len(local_files),
                "total_bytes": local_bytes,
                "human_size": f"{local_bytes / 1024:.1f} KB",
            },
        )
    )

    # 2. Qdrant Vector Engine
    if stores.qdrant is not None:
        qdrant_metrics: dict[str, Any] = {
            "collection": settings.qdrant_collection,
            "url": settings.qdrant_url,
            "dimensions": settings.embedding_dimensions,
        }
        try:
            info = await stores.qdrant.get_collection(settings.qdrant_collection)
            qdrant_metrics["points_count"] = info.points_count
            qdrant_metrics["indexed_vectors"] = info.indexed_vectors_count
            qdrant_metrics["segments_count"] = info.segments_count
            qdrant_status = "Online"
        except Exception as e:
            qdrant_metrics["error"] = str(e)
            qdrant_status = "Degraded"

        tiers.append(
            StorageTierStats(
                name="Cơ Sở Dữ Liệu Vector (Qdrant)",
                engine=f"Qdrant Engine ({settings.embedding_dimensions}d Cosine)",
                status=qdrant_status,
                metrics=qdrant_metrics,
            )
        )

    # 3. PostgreSQL 17 + pgvector (Khi active hoặc khi được cấu hình)
    if stores.pg is not None:
        schema = settings.postgres_schema
        pg_metrics: dict[str, Any] = {
            "schema": schema,
            "dimensions": settings.embedding_dimensions,
            "hnsw_index": "cosine (chunks_embedding)",
        }
        try:
            chunks_cnt = await stores.pg.fetchval(f"SELECT count(*)::int FROM {schema}.chunks WHERE valid_to IS NULL;")
            closed_cnt = await stores.pg.fetchval(f"SELECT count(*)::int FROM {schema}.chunks WHERE valid_to IS NOT NULL;")
            docs_cnt = await stores.pg.fetchval(f"SELECT count(*)::int FROM {schema}.documents;")
            chunks_size = await stores.pg.fetchval(f"SELECT pg_total_relation_size('{schema}.chunks');") or 0
            docs_size = await stores.pg.fetchval(f"SELECT pg_total_relation_size('{schema}.documents');") or 0

            pg_metrics["active_chunks"] = chunks_cnt
            pg_metrics["historical_chunks"] = closed_cnt
            pg_metrics["stored_documents"] = docs_cnt
            pg_metrics["table_chunks_size_bytes"] = chunks_size
            pg_metrics["table_chunks_human"] = f"{chunks_size / (1024 * 1024):.2f} MB"
            pg_metrics["table_docs_size_bytes"] = docs_size
            status_pg = "Online"
        except Exception as e:
            pg_metrics["error"] = str(e)
            status_pg = "Degraded"

        tiers.append(
            StorageTierStats(
                name="Cơ Sở Dữ Liệu Quan Hệ & Vector (PostgreSQL 17)",
                engine=f"PostgreSQL 17 + pgvector ({settings.embedding_dimensions}d)",
                status=status_pg,
                metrics=pg_metrics,
            )
        )
    elif stores.backend != "postgres":
        tiers.append(
            StorageTierStats(
                name="Cơ Sở Dữ Liệu Quan Hệ & Vector (PostgreSQL 17)",
                engine="PostgreSQL 17 pgvector (Dual-Mode Ready)",
                status="Standby",
                metrics={"note": "Đang chạy chế độ Qdrant-Neo4j. Kích hoạt MEMORY_BACKEND=postgres để hợp nhất vào PG17."},
            )
        )

    # 4. Redis Cache
    redis_metrics: dict[str, Any] = {
        "url": settings.redis_url.split("@")[-1] if "@" in settings.redis_url else settings.redis_url,
    }
    try:
        redis_client = getattr(request.app.state.memory, "_redis", None)
        if redis_client:
            info = await redis_client.info()
            dbsize = await redis_client.dbsize()
            redis_metrics["total_keys"] = dbsize
            redis_metrics["used_memory_human"] = info.get("used_memory_human", "N/A")
            redis_metrics["connected_clients"] = info.get("connected_clients", 1)
            status_redis = "Online"
        else:
            status_redis = "Not available"
    except Exception as e:
        redis_metrics["error"] = str(e)
        status_redis = "Unavailable"

    tiers.append(
        StorageTierStats(
            name="Bộ Nhớ Đệm Phiên & Truy Hồi (Redis)",
            engine="Redis 7 (In-Memory Key-Value)",
            status=status_redis,
            metrics=redis_metrics,
        )
    )

    # 5. Governance & Proposals Store
    proposals_dir = knowledge_dir / "proposals"
    prop_pending, prop_approved, prop_rejected = 0, 0, 0
    if proposals_dir.exists():
        for f in proposals_dir.glob("*.json"):
            name = f.name.lower()
            if "approved" in name:
                prop_approved += 1
            elif "rejected" in name:
                prop_rejected += 1
            else:
                prop_pending += 1

    tiers.append(
        StorageTierStats(
            name="Phân Hệ Duyệt Tri Thức (Proposals)",
            engine="JSON Staging / Proposals Store",
            status="Active",
            metrics={
                "pending": prop_pending,
                "approved": prop_approved,
                "rejected": prop_rejected,
                "total": prop_pending + prop_approved + prop_rejected,
            },
        )
    )

    return TopologyResponse(
        storage_backend=stores.backend,
        embedding_model=settings.embedding_model,
        embedding_dimensions=settings.embedding_dimensions,
        tiers=tiers,
        timestamp=datetime.now(UTC).isoformat(),
    )


@router.post("/audit", response_model=ConsistencyAuditResult)
async def run_consistency_audit(request: Request) -> ConsistencyAuditResult:
    """Đối soát tính nhất quán giữa các tệp nguồn trên đĩa và các vector trong cơ sở dữ liệu."""
    knowledge_dir = get_knowledge_dir()
    settings = request.app.state.settings
    stores = request.app.state.stores

    disk_files = (
        {p.stem for p in knowledge_dir.rglob("*.md") if p.is_file() and not p.name.startswith(".") and "proposals" not in p.parts}
        if knowledge_dir.exists()
        else set()
    )
    db_specs: set[str] = set()

    # 1. Check in Postgres
    if stores.pg is not None:
        try:
            schema = settings.postgres_schema
            rows = await stores.pg.fetch(f"SELECT DISTINCT spec_id FROM {schema}.chunks WHERE valid_to IS NULL;")
            db_specs = {r["spec_id"] for r in rows}
        except Exception as e:
            log.warning("[DataHub] Lỗi khi query db_specs trong audit (pg): %s", e)

    # 2. Check in Qdrant
    elif stores.qdrant is not None:
        try:
            coll = settings.qdrant_collection
            res = await stores.qdrant.scroll(
                collection_name=coll,
                scroll_filter=models.Filter(
                    must=[models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to"))]
                ),
                limit=1000,
                with_payload=True,
                with_vectors=False,
            )
            for p in res[0]:
                sid = (p.payload or {}).get("spec_id")
                if sid:
                    db_specs.add(sid)
        except Exception as e:
            log.warning("[DataHub] Lỗi khi query db_specs trong audit (qdrant): %s", e)

    missing_in_db = sorted(list(disk_files - db_specs))
    orphan_in_db = sorted(list(db_specs - disk_files))

    all_known = disk_files | db_specs
    consistent_count = len(all_known) - len(missing_in_db) - len(orphan_in_db)
    consistency_pct = (consistent_count / len(all_known) * 100) if all_known else 100.0

    return ConsistencyAuditResult(
        total_disk_files=len(disk_files),
        total_db_specs=len(db_specs),
        missing_in_db=missing_in_db,
        orphan_in_db=orphan_in_db,
        consistency_percentage=round(consistency_pct, 1),
        audit_passed=(len(missing_in_db) == 0 and len(orphan_in_db) == 0),
        timestamp=datetime.now(UTC).isoformat(),
    )


@router.get("/documents/{spec_id}/chunks", response_model=ChunksListResponse)
async def get_document_chunks(spec_id: str, request: Request) -> ChunksListResponse:
    """Trích xuất danh sách tất cả các chunks đã phân đoạn của một spec cụ thể (từ PG hoặc Qdrant)."""
    settings = request.app.state.settings
    stores = request.app.state.stores

    chunks: list[ChunkItem] = []

    # 1. From PostgreSQL
    if stores.pg is not None:
        schema = settings.postgres_schema
        query = f"""
            SELECT id, chunk_key, chunk_index, headings, content, status, valid_from
            FROM {schema}.chunks
            WHERE spec_id = $1 AND valid_to IS NULL
            ORDER BY chunk_index ASC;
        """
        rows = await stores.pg.fetch(query, spec_id)
        for r in rows:
            content = r["content"]
            chunks.append(
                ChunkItem(
                    chunk_id=r["id"],
                    chunk_key=r["chunk_key"],
                    chunk_index=r["chunk_index"],
                    headings=r["headings"] or [],
                    content=content,
                    token_estimate=len(content.split()),
                    status=r["status"],
                    valid_from=r["valid_from"].isoformat() if r["valid_from"] else None,
                )
            )

    # 2. From Qdrant
    elif stores.qdrant is not None:
        coll = settings.qdrant_collection
        res = await stores.qdrant.scroll(
            collection_name=coll,
            scroll_filter=models.Filter(
                must=[
                    models.FieldCondition(key="spec_id", match=models.MatchValue(value=spec_id)),
                    models.IsEmptyCondition(is_empty=models.PayloadField(key="valid_to")),
                ]
            ),
            limit=500,
            with_payload=True,
            with_vectors=False,
        )
        sorted_points = sorted(res[0], key=lambda x: (x.payload or {}).get("chunk_index", 0))
        for p in sorted_points:
            pl = p.payload or {}
            content = pl.get("content", "")
            chunks.append(
                ChunkItem(
                    chunk_id=str(p.id),
                    chunk_key=pl.get("chunk_key", str(p.id)),
                    chunk_index=pl.get("chunk_index", 0),
                    headings=pl.get("headings", []),
                    content=content,
                    token_estimate=len(content.split()),
                    status=pl.get("status", "ACTIVE"),
                    valid_from=pl.get("valid_from"),
                )
            )

    return ChunksListResponse(
        spec_id=spec_id,
        total_chunks=len(chunks),
        chunks=chunks,
    )


@router.post("/sandbox/retrieve", response_model=RetrievalTestResponse)
async def test_retrieval(body: RetrievalTestRequest, request: Request) -> RetrievalTestResponse:
    """Sandbox kiểm thử truy hồi trực tiếp từ Hybrid Retriever để đánh giá độ chính xác và tốc độ."""
    retriever = getattr(request.app.state, "retriever", None)
    if retriever is None:
        raise HTTPException(status_code=503, detail="Retriever chưa sẵn sàng")

    start_time = time.perf_counter()
    try:
        hits = await retriever.search(body.query, project_id=body.project_id, access=Access.everything())
    except Exception as e:
        log.exception("[DataHub] Lỗi trong sandbox retrieve: %s", e)
        raise HTTPException(status_code=500, detail=f"Lỗi khi thực hiện truy hồi: {e}")

    took_ms = (time.perf_counter() - start_time) * 1000

    results: list[HitItem] = []
    for h in hits[:body.limit]:
        results.append(
            HitItem(
                spec_ids=h.spec_ids,
                headings=h.headings,
                source=h.source,
                score=round(h.score, 4),
                text_preview=h.text[:250] + ("..." if len(h.text) > 250 else ""),
                project_id=getattr(h, "project_id", "CyberOS") or "CyberOS",
            )
        )

    return RetrievalTestResponse(
        query=body.query,
        took_ms=round(took_ms, 2),
        total_hits=len(results),
        results=results,
    )
