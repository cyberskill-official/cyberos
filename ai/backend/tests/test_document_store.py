import os
import traceback
import uuid
from urllib.parse import urlsplit, urlunsplit

import pytest
from qdrant_client import AsyncQdrantClient

from cyberos_ai.core.access import Access
from cyberos_ai.core.exceptions import CollectionMismatchError, DependencyUnavailableError
from cyberos_ai.infrastructure.document_store import QdrantDocumentStore
from cyberos_ai.infrastructure.postgres.pg_document_store import PgDocumentStore
from cyberos_ai.infrastructure.postgres.pool import create_pool
from tests.conftest import make_settings


async def test_an_unreachable_qdrant_is_reported_as_unavailable():
    client = AsyncQdrantClient(url="http://127.0.0.1:9", timeout=1, check_compatibility=False)
    with pytest.raises(DependencyUnavailableError):
        await QdrantDocumentStore(client, collection="sdd_documents").get("SPC-1", access=Access.everything())
    await client.close()


async def test_an_unreachable_postgres_is_unavailable_and_never_shows_the_dsn(caplog):
    settings = make_settings(postgres_url="postgresql://u:s3cret-pass@127.0.0.1:9/db")

    with pytest.raises(DependencyUnavailableError) as raised:
        await create_pool(settings, schema="test_unreachable")

    assert "127.0.0.1:9" in str(raised.value)
    shown = "".join(traceback.format_exception(raised.value))  # the chained causes included
    assert "s3cret-pass" not in shown and "s3cret-pass" not in caplog.text


async def test_ensure_refuses_a_schema_built_for_another_embedding_size(pg_pool, pg_schema):
    await PgDocumentStore(pg_pool, schema=pg_schema, dimensions=4).ensure()

    with pytest.raises(CollectionMismatchError, match="4-dimensional"):
        await PgDocumentStore(pg_pool, schema=pg_schema, dimensions=8).ensure()


async def test_a_fresh_database_without_the_extension_gets_one(pg_pool):
    # per-test schemas cannot show this: the extension is database-wide, so a new database is needed
    name = f"test_db_{uuid.uuid4().hex[:8]}"
    await pg_pool.execute(f'CREATE DATABASE "{name}"')
    try:
        fresh = urlunsplit(urlsplit(os.environ["POSTGRES_URL"])._replace(path=f"/{name}"))
        pool = await create_pool(make_settings(postgres_url=fresh))
        try:
            store = PgDocumentStore(pool, schema="memory", dimensions=4)
            await store.ensure()
            await store.put("SPC-1", title="Đăng nhập", content="a", acl=["public"])
            assert (await store.get("SPC-1", access=Access.everything())).title == "Đăng nhập"
        finally:
            await pool.close()
    finally:
        await pg_pool.execute(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)')
