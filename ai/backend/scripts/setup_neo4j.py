"""Create the uniqueness constraints of the knowledge graph in Neo4j (issue 1.3); safe to run again.

Usage:  docker compose exec ai-backend python -m scripts.setup_neo4j
"""

import asyncio
import logging

from neo4j import AsyncGraphDatabase

from cyberos_ai.core.config import get_settings
from cyberos_ai.infrastructure.neo4j import Neo4jService

log = logging.getLogger("setup_neo4j")


async def main() -> None:
    settings = get_settings()
    auth = (settings.neo4j_user, settings.neo4j_password.get_secret_value())
    async with AsyncGraphDatabase.driver(settings.neo4j_uri, auth=auth) as driver:
        await Neo4jService(driver).ensure_constraints()
    log.info("uniqueness constraints on id are in place for every node label")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    asyncio.run(main())
