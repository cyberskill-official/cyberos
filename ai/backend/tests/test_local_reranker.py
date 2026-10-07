from httpx import ASGITransport, AsyncClient

from scripts.local_reranker import create_app


def fake_scorer(pairs):
    """Scores a pair by how often the query's first word appears in the text."""
    return [text.count(query.split()[0]) / 10 for query, text in pairs]


async def rerank(body):
    async with AsyncClient(transport=ASGITransport(app=create_app(fake_scorer)), base_url="http://test") as client:
        return await client.post("/rerank", json=body)


async def test_rerank_answers_like_tei_best_first_with_input_indexes():
    response = await rerank({"query": "email table", "texts": ["users", "email email", "email"], "truncate": True})

    assert response.status_code == 200
    assert response.json() == [{"index": 1, "score": 0.2}, {"index": 2, "score": 0.1}, {"index": 0, "score": 0.0}]


async def test_no_texts_gives_no_scores():
    assert (await rerank({"query": "q", "texts": []})).json() == []
