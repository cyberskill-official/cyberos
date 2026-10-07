"""Errors the API maps to fixed responses, so callers can rely on status codes and error names."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class DependencyUnavailableError(Exception):
    """A backing service (Qdrant, Neo4j, Redis, OpenAI) cannot be reached."""

    def __init__(self, dependency: str, detail: str = "") -> None:
        super().__init__(f"{dependency} unavailable: {detail}".rstrip(": "))
        self.dependency = dependency


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(DependencyUnavailableError)
    async def dependency_unavailable(_: Request, exc: DependencyUnavailableError) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"error": f"{exc.dependency.upper()}_UNAVAILABLE", "message": str(exc)},
        )
