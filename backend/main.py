"""FastAPI application and REST endpoints for the LBO Simulator."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.engine import run_lbo_model
from backend.market_data import MarketDataError, fetch_company_financials
from backend.memo_generator import evaluate_deal_risks, generate_ic_memo
from backend.models import (
    CalculateResponse,
    CompanyLookupResponse,
    GenerateMemoRequest,
    GenerateMemoResponse,
    LBOInputs,
)
from backend.sensitivity import compute_sensitivity_matrix

FRONTEND_DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"

app = FastAPI(
    title="Interactive LBO-Deal Screener & Returns Simulator",
    description="Institutional-grade 5-year Leveraged Buyout financial modeling API.",
    version="1.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Lightweight liveness / cloud health check endpoint."""
    return {"status": "ok"}


@app.get("/api/defaults", response_model=LBOInputs)
def get_defaults() -> LBOInputs:
    """Return sensible mid-market LBO default assumptions."""
    return LBOInputs()


@app.post("/api/calculate", response_model=CalculateResponse)
def calculate_lbo(inputs: LBOInputs) -> CalculateResponse:
    """Execute the 5-year LBO model, 5x5 sensitivity matrix, and automated risk checks."""
    try:
        model_result = run_lbo_model(inputs)
        sensitivity = compute_sensitivity_matrix(inputs)
        risk_flags = evaluate_deal_risks(model_result)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return CalculateResponse(
        model=model_result,
        sensitivity=sensitivity,
        risk_flags=risk_flags,
    )


@app.get("/api/company/{ticker}", response_model=CompanyLookupResponse)
def lookup_company(ticker: str) -> CompanyLookupResponse:
    """Fetch public company LTM financials and suggest take-private LBO inputs."""
    try:
        return fetch_company_financials(ticker)
    except MarketDataError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from exc


@app.post("/api/generate-memo", response_model=GenerateMemoResponse)
def create_ic_memo(request: GenerateMemoRequest) -> GenerateMemoResponse:
    """Evaluate screening risks and generate a 1-page IC Screening Memo."""
    try:
        return generate_ic_memo(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# Serve compiled React SPA in production / single-URL mode when frontend/dist exists
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    _dist_root = FRONTEND_DIST.resolve()
    _index_html = _dist_root / "index.html"

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found.")

        if full_path:
            candidate = (_dist_root / full_path).resolve()
            if candidate.is_relative_to(_dist_root) and candidate.is_file():
                return FileResponse(candidate)

        if _index_html.is_file():
            return FileResponse(_index_html)
        raise HTTPException(status_code=404, detail="Frontend build not found.")
