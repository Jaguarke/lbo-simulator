"""Unit and API tests for market_data, automated risk flags, and IC memo generation."""

from __future__ import annotations

import pandas as pd
from fastapi.testclient import TestClient

from backend.main import app
from backend.market_data import MarketDataError, fetch_company_financials
from backend.memo_generator import generate_ic_memo
from backend.models import DealMetadata, GenerateMemoRequest, LBOInputs


class _MockTicker:
    def __init__(self, info: dict, financials=None, cashflow=None, balance_sheet=None):
        self.info = info
        self.financials = financials
        self.cashflow = cashflow
        self.balance_sheet = balance_sheet


def test_market_data_mapping_and_cagr(monkeypatch) -> None:
    """Verify public company financials map cleanly to take-private LBOInputs."""
    cols = pd.to_datetime(["2025-12-31", "2024-12-31", "2023-12-31", "2022-12-31"])
    financials = pd.DataFrame(
        {
            cols[0]: [12000e6],
            cols[1]: [11000e6],
            cols[2]: [10000e6],
            cols[3]: [9000e6],
        },
        index=["Total Revenue"],
    )
    cashflow = pd.DataFrame(
        {
            cols[0]: [420e6, -360e6],
        },
        index=["Depreciation And Amortization", "Capital Expenditure"],
    )
    mock = _MockTicker(
        info={
            "longName": "Test Software Corp",
            "sector": "Technology",
            "currency": "USD",
            "currentPrice": 150.0,
            "marketCap": 45000e6,
            "totalDebt": 3000e6,
            "totalCash": 2000e6,
            "enterpriseValue": 46000e6,
            "totalRevenue": 12000e6,
            "ebitda": 4600e6,
        },
        financials=financials,
        cashflow=cashflow,
    )
    monkeypatch.setattr("backend.market_data.yf.Ticker", lambda _t: mock)

    res = fetch_company_financials("test")
    assert res.ticker == "TEST"
    assert res.company_name == "Test Software Corp"
    assert res.current_ev_ebitda == 10.0
    assert res.suggested_take_private_multiple == 12.5
    assert res.suggested_inputs.ltm_revenue == 12000.0
    assert res.suggested_inputs.ltm_ebitda == 4600.0
    assert abs(res.suggested_inputs.da_pct_of_revenue - 0.035) < 1e-4
    assert abs(res.suggested_inputs.capex_pct_of_revenue - 0.03) < 1e-4
    assert res.revenue_cagr_3y is not None and res.revenue_cagr_3y > 0.09


def test_market_data_error_handling(monkeypatch) -> None:
    """Verify invalid tickers and negative EBITDA return clean HTTP errors."""
    client = TestClient(app)

    bad_format = client.get("/api/company/bad ticker!!")
    assert bad_format.status_code == 400

    monkeypatch.setattr(
        "backend.market_data.yf.Ticker",
        lambda _t: _MockTicker(info={}),
    )
    not_found = client.get("/api/company/ZZZZ")
    assert not_found.status_code == 404

    monkeypatch.setattr(
        "backend.market_data.yf.Ticker",
        lambda _t: _MockTicker(
            info={
                "longName": "Loss Co",
                "marketCap": 500e6,
                "enterpriseValue": 600e6,
                "totalRevenue": 400e6,
                "ebitda": -25e6,
            }
        ),
    )
    neg_ebitda = client.get("/api/company/LOSS")
    assert neg_ebitda.status_code == 400


def test_memo_generator_flags_and_verdicts() -> None:
    """Verify automated risk flags, verdicts, and Markdown output."""
    # Base case should clear 20% hurdle and proceed to diligence
    base_memo = generate_ic_memo(
        GenerateMemoRequest(
            inputs=LBOInputs(),
            metadata=DealMetadata(
                company_name="Project Atlas",
                ticker_or_source="Base Model",
                analyst_notes="Strong recurring cash flows.",
            ),
        )
    )
    assert base_memo.verdict == "Proceed to Diligence"
    assert "Project Atlas" in base_memo.markdown
    assert "Strong recurring cash flows." in base_memo.markdown
    assert len(base_memo.risk_flags) == 5

    # Aggressive leverage + tight coverage + negative FCF stress
    stressed_inputs = LBOInputs(
        senior_debt_multiple=4.5,
        mezzanine_debt_multiple=2.0,
        senior_interest_rate=0.11,
        entry_ev_ebitda_multiple=9.0,
        exit_ev_ebitda_multiple=11.0,
        revenue_growth_rates=[-0.05, -0.05, 0.0, 0.0, 0.0],
        ebitda_margins=[0.10, 0.10, 0.12, 0.12, 0.12],
    )
    stressed_memo = generate_ic_memo(GenerateMemoRequest(inputs=stressed_inputs))
    by_id = {f.id: f for f in stressed_memo.risk_flags}
    assert by_id["leverage_risk"].severity in {"warning", "risk"}
    assert by_id["interest_coverage"].severity == "risk"
    assert by_id["negative_fcf"].severity == "risk"

    # High multiple expansion reliance (> 50% of positive equity gain)
    mult_inputs = LBOInputs(
        entry_ev_ebitda_multiple=8.0,
        exit_ev_ebitda_multiple=15.0,
        revenue_growth_rates=[0.01, 0.01, 0.01, 0.01, 0.01],
        ebitda_margins=[0.20, 0.20, 0.20, 0.20, 0.20],
    )
    mult_memo = generate_ic_memo(GenerateMemoRequest(inputs=mult_inputs))
    mult_by_id = {f.id: f for f in mult_memo.risk_flags}
    assert mult_by_id["multiple_reliance"].severity == "warning"

    # Extreme distress case: 6.5x Senior + 2.0x Mezz + -5% growth + 10% margin
    extreme_inputs = LBOInputs(
        senior_debt_multiple=6.5,
        mezzanine_debt_multiple=2.0,
        revenue_growth_rates=[-0.05, -0.05, -0.05, -0.05, -0.05],
        ebitda_margins=[0.10, 0.10, 0.10, 0.10, 0.10],
    )
    extreme_memo = generate_ic_memo(GenerateMemoRequest(inputs=extreme_inputs))
    ex_by_id = {f.id: f for f in extreme_memo.risk_flags}
    assert extreme_memo.verdict == "Pass"
    assert extreme_memo.model.returns.irr is None
    assert ex_by_id["return_hurdle"].severity == "risk"
    assert ex_by_id["leverage_risk"].severity == "risk"
    assert ex_by_id["interest_coverage"].severity == "risk"
    assert ex_by_id["negative_fcf"].severity == "risk"
    assert ex_by_id["multiple_reliance"].severity == "warning"
    assert "Negative Equity Gain" in ex_by_id["multiple_reliance"].title

    # API test for /api/generate-memo and /api/calculate risk_flags
    client = TestClient(app)
    calc_resp = client.post("/api/calculate", json=LBOInputs().model_dump())
    assert calc_resp.status_code == 200
    assert len(calc_resp.json()["risk_flags"]) == 5

    memo_resp = client.post(
        "/api/generate-memo",
        json={
            "inputs": LBOInputs().model_dump(),
            "metadata": {
                "company_name": "Acme Corp",
                "ticker_or_source": "ACME",
                "analyst_notes": "Check customer concentration.",
            },
        },
    )
    assert memo_resp.status_code == 200
    data = memo_resp.json()
    assert data["verdict"] == "Proceed to Diligence"
    assert "Acme Corp" in data["markdown"]

    # Health check & API 404 isolation
    health_resp = client.get("/api/health")
    assert health_resp.status_code == 200
    assert health_resp.json() == {"status": "ok"}

    missing_api = client.get("/api/nonexistent-endpoint")
    assert missing_api.status_code == 404

    # Single-URL SPA serving when frontend/dist exists
    from backend.main import FRONTEND_DIST

    if FRONTEND_DIST.is_dir():
        root_resp = client.get("/")
        assert root_resp.status_code == 200
        assert "LBO Deal Screener" in root_resp.text
