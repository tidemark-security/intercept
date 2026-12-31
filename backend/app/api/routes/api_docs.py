"""Authenticated browser documentation and the machine-readable API schema."""

import os
from pathlib import Path

from fastapi import APIRouter, Depends, Request
from fastapi.openapi.docs import get_redoc_html
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.api.routes.admin_auth import require_authenticated_user

router = APIRouter(include_in_schema=False, dependencies=[Depends(require_authenticated_user)])
assets = StaticFiles(
    directory=os.environ.get("INTERCEPT_API_DOCS_DIR", Path(__file__).resolve().parents[3] / ".api-docs"),
    check_dir=False,
)
PRIVATE = {"Cache-Control": "private, no-store"}
PAGE_HEADERS = {
    **PRIVATE,
    "Content-Security-Policy": (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
        "worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    ),
}


@router.get("/openapi.json")
async def openapi_schema(request: Request) -> JSONResponse:
    return JSONResponse(request.app.openapi(), headers=PRIVATE)


@router.get("/docs-assets/{filename}")
async def docs_asset(filename: str, request: Request) -> Response:
    # Keep the auth dependency on asset requests too. A mounted static app
    # would otherwise serve them outside the FastAPI dependency chain.
    response = await assets.get_response(filename, request.scope)
    response.headers.update(PRIVATE)
    return response


@router.get("/docs")
async def swagger() -> HTMLResponse:
    # The stock Swagger page uses an inline initializer blocked by our CSP.
    return HTMLResponse("""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Tidemark Intercept · Swagger UI</title>
  <link rel="icon" href="./docs-assets/favicon-32x32.png">
  <link rel="stylesheet" href="./docs-assets/swagger-ui.css">
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="./docs-assets/swagger-ui-bundle.js"></script>
  <script src="./docs-assets/swagger-init.js"></script>
</body>
</html>""", headers=PAGE_HEADERS)


@router.get("/redoc")
async def redoc() -> HTMLResponse:
    page = get_redoc_html(
        openapi_url="./openapi.json",
        title="Tidemark Intercept · ReDoc",
        redoc_js_url="./docs-assets/redoc.standalone.js",
        redoc_favicon_url="./docs-assets/favicon-32x32.png",
        with_google_fonts=False,
    )
    page.headers.update(PAGE_HEADERS)
    return page
