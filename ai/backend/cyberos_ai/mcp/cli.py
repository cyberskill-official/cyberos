"""CLI entrypoint for running CyberOS AI MCP server over stdio.

Usage:
    python -m cyberos_ai.mcp.cli

IMPORTANT:
    All logging is redirected to sys.stderr to maintain strict JSON-RPC protocol
    integrity over sys.stdout. No stdout print calls are permitted.
"""

import asyncio
import logging
import sys

from cyberos_ai.bootstrap import services
from cyberos_ai.core.access import PUBLIC, Access
from cyberos_ai.core.config import get_settings
from cyberos_ai.mcp.server import get_mcp_server, setup_mcp_context


def main() -> None:
    # 1. Direct all logging to stderr to keep stdout 100% clean for JSON-RPC framing
    logging.basicConfig(
        stream=sys.stderr,
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] [MCP] %(name)s: %(message)s",
    )
    log = logging.getLogger("cyberos_ai.mcp.cli")
    log.info("Starting CyberOS AI MCP server via stdio transport...")

    settings = get_settings()

    async def _run() -> None:
        async with services(settings) as built:
            # stdio carries no user: the MCP server reads public documents only (PoC-B)
            setup_mcp_context(built.tool_context.scoped(Access.of({PUBLIC})))
            server = get_mcp_server()
            log.info(
                "MCP Server initialized with tools: search_knowledge, get_spec_content, list_specs, verify_citation, recall_guardrails, recall_exemplar, propose_knowledge_update"
            )
            log.info("Ready for JSON-RPC messages on stdio.")
            await server.run_stdio_async()

    try:
        asyncio.run(_run())
    except (KeyboardInterrupt, SystemExit):
        log.info("MCP server stopped.")
    except Exception as exc:
        log.error("MCP server encountered fatal error: %s", exc, exc_info=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
