"""Mint a short-lived Supabase-style user token for local testing of the API (decision 3 on #266).

It is signed HS256 with SUPABASE_JWT_SECRET, so it is accepted only by an API configured with that same secret: use a
local secret in ai/.env, never a real project's. Against a real project, sign in through the app and use its token.

Usage:  TOKEN=$(docker compose exec -T api python -m scripts.dev_token)
        curl -H "Authorization: Bearer $TOKEN" ...
"""

import argparse
import time
import uuid

import jwt

from cyberos_ai.core.auth import AUDIENCE
from cyberos_ai.core.config import Settings, get_settings


def mint(settings: Settings, *, user_id: str, email: str | None, minutes: int) -> str:
    if settings.supabase_jwt_secret is None:
        raise SystemExit("SUPABASE_JWT_SECRET is not set: dev tokens need a local JWT secret")
    now = int(time.time())
    claims = {
        "sub": user_id,
        "email": email,
        "role": "authenticated",
        "aud": AUDIENCE,
        "iss": f"{settings.supabase_url.rstrip('/')}/auth/v1",
        "iat": now,
        "exp": now + minutes * 60,
    }
    return jwt.encode(claims, settings.supabase_jwt_secret.get_secret_value(), algorithm="HS256")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--user-id", default=str(uuid.UUID(int=1)))
    parser.add_argument("--email", default="dev@cyberskill.world")
    parser.add_argument("--minutes", type=int, default=60)
    args = parser.parse_args()
    print(mint(get_settings(), user_id=args.user_id, email=args.email, minutes=args.minutes))
