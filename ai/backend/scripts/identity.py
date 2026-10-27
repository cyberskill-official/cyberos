"""Link a CyberOS user to their identity on a source, or unlink it (PoC-B, #297): what an admin seeds.

Usage:  uv run --env-file ../.env python -m scripts.identity link USER_ID github_user:u1
        uv run --env-file ../.env python -m scripts.identity unlink USER_ID github_user:u1
        uv run --env-file ../.env python -m scripts.identity show USER_ID
"""

import argparse
import asyncio

from cyberos_ai.bootstrap import services
from cyberos_ai.core.config import get_settings


async def main(action: str, user_id: str, principal: str | None) -> None:
    async with services(get_settings()) as built:
        await built.stores.vectors.ensure()  # creates the identity tables on a database from before PoC-B
        if action == "link":
            await built.identities.link(user_id, principal)
        elif action == "unlink":
            await built.identities.unlink(user_id, principal)
        print("\n".join(sorted((await built.identities.resolve(user_id)).principals)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("action", choices=["link", "unlink", "show"])
    parser.add_argument("user_id")
    parser.add_argument("principal", nargs="?")
    options = parser.parse_args()
    if options.action != "show" and not options.principal:
        parser.error("link and unlink need a principal")
    asyncio.run(main(options.action, options.user_id, options.principal))
