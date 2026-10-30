import pytest
from httpx import ASGITransport, AsyncClient

from cyberos_ai.api.proposals import get_proposal_store
from cyberos_ai.main import create_app
from cyberos_ai.services.proposals import ProposalStore
from tests.conftest import auth_headers, make_settings


@pytest.fixture
def proposal_store(tmp_path):
    store = ProposalStore(knowledge_dir=tmp_path)
    return store


@pytest.fixture
def app(proposal_store):
    # the default test user reviews proposals: an admin (PoC-B)
    app = create_app(make_settings(admin_user_ids="7b1e0000-0000-4000-8000-000000000001"))
    app.dependency_overrides[get_proposal_store] = lambda: proposal_store
    return app


async def test_list_proposals_includes_seeded_samples(app):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/proposals", headers=auth_headers())
        assert res.status_code == 200
        data = res.json()
        assert len(data) >= 2
        ids = [p["id"] for p in data]
        assert "PROP-SEED-001" in ids
        assert "PROP-SEED-002" in ids


async def test_create_get_approve_and_reject_proposals(app):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Create a proposal
        create_res = await client.post(
            "/api/v1/proposals",
            headers=auth_headers(),
            json={
                "spec_id": "SPC-1",
                "title": "Cập nhật chính sách thai sản mới",
                "section": "Chế độ thai sản",
                "proposed_content": "Thời gian nghỉ thai sản hưởng nguyên lương là 6 tháng.",
                "rationale": "Căn cứ Luật Lao động sửa đổi.",
            },
        )
        assert create_res.status_code == 201
        prop = create_res.json()
        prop_id = prop["id"]
        assert prop["status"] == "PENDING"
        assert prop["spec_id"] == "SPC-1"

        # 2. Get detail
        get_res = await client.get(f"/api/v1/proposals/{prop_id}", headers=auth_headers())
        assert get_res.status_code == 200
        assert get_res.json()["title"] == "Cập nhật chính sách thai sản mới"

        # 3. Approve
        approve_res = await client.post(
            f"/api/v1/proposals/{prop_id}/approve",
            headers=auth_headers(),
            json={"reviewer": "System Architect", "force": True},
        )
        assert approve_res.status_code == 200
        approved = approve_res.json()
        assert approved["status"] == "APPROVED"
        assert approved["reviewed_by"] == "System Architect"

        # 4. Reject another proposal (use PROP-SEED-001)
        reject_res = await client.post(
            "/api/v1/proposals/PROP-SEED-001/reject",
            headers=auth_headers(),
            json={"reviewer": "System Architect", "note": "Chưa phù hợp với ngân sách công ty."},
        )
        assert reject_res.status_code == 200
        rejected = reject_res.json()
        assert rejected["status"] == "REJECTED"
        assert rejected["review_note"] == "Chưa phù hợp với ngân sách công ty."


async def test_proposals_require_authentication(app):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.get("/api/v1/proposals")
        assert res.status_code == 401


async def test_duplicate_proposal_rejected_with_409(app):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        payload = {
            "spec_id": "SPC-1",
            "title": "Bổ sung chính sách phụ cấp ca đêm",
            "section": "Chế độ ca đêm",
            "proposed_content": "Trợ cấp làm việc ban đêm bằng 30% tiền lương giờ thực trả.",
            "rationale": "Căn cứ thỏa ước lao động tập thể.",
        }

        # First creation succeeds (201 Created)
        res1 = await client.post("/api/v1/proposals", headers=auth_headers(), json=payload)
        assert res1.status_code == 201

        # Second creation with identical content is rejected (409 Conflict)
        res2 = await client.post("/api/v1/proposals", headers=auth_headers(), json=payload)
        assert res2.status_code == 409
        assert "đang chờ duyệt với cùng nội dung" in res2.json()["detail"]


async def test_approve_proposal_triggers_store_approve_and_reingest(proposal_store, tmp_path):
    from types import SimpleNamespace
    from unittest.mock import AsyncMock, MagicMock

    from cyberos_ai.services.retrieval import HybridRetriever

    app = create_app(make_settings(admin_user_ids="7b1e0000-0000-4000-8000-000000000001"))
    app.dependency_overrides[get_proposal_store] = lambda: proposal_store

    mock_embedder = MagicMock()
    mock_vectors = MagicMock()
    mock_documents = MagicMock()
    mock_term_extractor = MagicMock()
    mock_graph = MagicMock()
    mock_reranker = MagicMock()

    retriever = HybridRetriever(
        embedder=mock_embedder,
        vectors=mock_vectors,
        term_extractor=mock_term_extractor,
        graph=mock_graph,
        reranker=mock_reranker,
        documents=mock_documents,
    )

    # Test retriever.embedder property
    assert retriever.embedder is mock_embedder

    app.state.stores = SimpleNamespace(vectors=mock_vectors, documents=mock_documents)
    app.state.retriever = retriever

    # Mock store.approve to verify it is called
    proposal_store.approve = AsyncMock(
        return_value=SimpleNamespace(
            id="PROP-MOCK-1",
            project_id="CyberOS",
            status="APPROVED",
            reviewed_by="System Architect",
            spec_id="SPC-1",
            reviewed_at="2026-10-30T00:00:00Z",
            review_note=None,
            action="UPDATE_SECTION",
            title="Mock Title",
            section="Mock Section",
            proposed_content="Mock Content",
            rationale="Mock Rationale",
            base_hash="mockhash",
            author="mock_author",
            created_at="2026-10-30T00:00:00Z",
            supersedes_spec_id=None,
        )
    )

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        res = await client.post(
            "/api/v1/proposals/PROP-MOCK-1/approve",
            headers=auth_headers(),
            json={"reviewer": "System Architect", "force": True},
        )
        assert res.status_code == 200
        proposal_store.approve.assert_awaited_once_with(
            "PROP-MOCK-1",
            reviewer="System Architect",
            embedder=mock_embedder,
            vectors=mock_vectors,
            documents=mock_documents,
            force=True,
        )

