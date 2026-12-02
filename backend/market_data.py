"""Public equity target data fetcher via yfinance with take-private LBO mapping."""

from __future__ import annotations

import math
import re
from typing import Any

import yfinance as yf

from backend.models import CompanyLookupResponse, LBOInputs

_TICKER_PATTERN = re.compile(r"^[A-Za-z0-9.^=-]{1,15}$")


class MarketDataError(Exception):
    """Domain exception mapped cleanly to HTTP error responses."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


def _to_finite_float(val: Any) -> float | None:
    if val is None:
        return None
    try:
        num = float(val)
    except (TypeError, ValueError):
        return None
    if math.isnan(num) or math.isinf(num):
        return None
    return num


def _extract_latest_row_value(df: Any, candidates: list[str]) -> float | None:
    """Extract the most recent finite value from a yfinance statement DataFrame."""
    if df is None or getattr(df, "empty", True):
        return None
    cols = sorted(list(df.columns), reverse=True)
    for label in candidates:
        if label in df.index:
            series = df.loc[label]
            for col in cols:
                val = _to_finite_float(series[col])
                if val is not None:
                    return val
    return None


def _compute_revenue_cagr_3y(financials: Any) -> float | None:
    """Compute up to 3-year historical revenue CAGR from annual income statements."""
    if financials is None or getattr(financials, "empty", True):
        return None
    row_label = None
    for candidate in ("Total Revenue", "Operating Revenue"):
        if candidate in financials.index:
            row_label = candidate
            break
    if row_label is None:
        return None

    cols = sorted(list(financials.columns))  # Oldest to newest
    revs: list[float] = []
    for col in cols:
        val = _to_finite_float(financials.loc[row_label, col])
        if val is not None and val > 0.0:
            revs.append(val)

    if len(revs) < 2:
        return None
    # Use up to 4 most recent fiscal years (max 3-year CAGR)
    revs = revs[-4:]
    periods = len(revs) - 1
    if periods <= 0 or revs[0] <= 0.0:
        return None
    cagr = (revs[-1] / revs[0]) ** (1.0 / periods) - 1.0
    return cagr if -0.5 < cagr < 1.5 else None


def _build_tapered_growth_schedule(base_growth: float) -> list[float]:
    """Build a 5-year revenue growth schedule tapering smoothly toward steady state."""
    g0 = _clamp(base_growth, -0.05, 0.20)
    steady = _clamp(g0 * 0.60, 0.02, 0.06) if g0 > 0.05 else g0
    schedule: list[float] = []
    for step in range(5):
        weight = step / 4.0
        g_yr = g0 * (1.0 - weight) + steady * weight
        schedule.append(round(g_yr, 4))
    return schedule


def fetch_company_financials(ticker: str) -> CompanyLookupResponse:
    """Fetch public financials for `ticker` and return smart take-private LBO inputs."""
    clean_ticker = ticker.strip().upper()
    if not clean_ticker or not _TICKER_PATTERN.match(clean_ticker):
        raise MarketDataError(
            status_code=400,
            detail="Invalid ticker format. Use 1–15 alphanumeric/symbol characters (e.g., ADBE, PAYX, ULVR.AS).",
        )

    try:
        stock = yf.Ticker(clean_ticker)
        info: dict[str, Any] = dict(stock.info or {})
    except Exception as exc:
        msg = str(exc).lower()
        status = 429 if "rate" in msg or "429" in msg else 502
        raise MarketDataError(
            status_code=status,
            detail=f"Unable to retrieve market data for '{clean_ticker}': {exc}",
        ) from exc

    if not info or (
        info.get("regularMarketPrice") is None
        and info.get("currentPrice") is None
        and info.get("marketCap") is None
        and info.get("totalRevenue") is None
    ):
        raise MarketDataError(
            status_code=404,
            detail=f"Ticker '{clean_ticker}' was not found or returned no financial data.",
        )

    try:
        financials = stock.financials
        cashflow = stock.cashflow
        balance_sheet = stock.balance_sheet
    except Exception:
        financials = None
        cashflow = None
        balance_sheet = None

    data_notes: list[str] = []

    company_name = str(
        info.get("longName") or info.get("shortName") or clean_ticker
    ).strip()
    sector = str(info.get("sector") or "Unspecified Sector").strip()
    currency = str(info.get("currency") or "USD").strip()

    share_price = _to_finite_float(
        info.get("currentPrice")
        or info.get("regularMarketPrice")
        or info.get("previousClose")
    )
    market_cap_raw = _to_finite_float(info.get("marketCap"))
    total_debt_raw = _to_finite_float(info.get("totalDebt"))
    if total_debt_raw is None:
        total_debt_raw = _extract_latest_row_value(
            balance_sheet, ["Total Debt", "Long Term Debt And Capital Lease Obligation"]
        ) or 0.0

    cash_raw = _to_finite_float(info.get("totalCash"))
    if cash_raw is None:
        cash_raw = _extract_latest_row_value(
            balance_sheet,
            ["Cash And Cash Equivalents", "Cash Cash Equivalents And Short Term Investments"],
        ) or 0.0

    ev_raw = _to_finite_float(info.get("enterpriseValue"))
    if ev_raw is None and market_cap_raw is not None:
        ev_raw = market_cap_raw + total_debt_raw - cash_raw
        data_notes.append("Enterprise Value derived from Market Cap + Total Debt - Cash.")

    if ev_raw is None or ev_raw <= 0.0:
        raise MarketDataError(
            status_code=404,
            detail=f"Insufficient valuation data (Market Cap / Enterprise Value) for '{clean_ticker}'.",
        )

    market_cap_m = (market_cap_raw or max(0.0, ev_raw - total_debt_raw + cash_raw)) / 1e6
    enterprise_value_m = ev_raw / 1e6
    total_debt_m = max(0.0, total_debt_raw) / 1e6
    cash_m = max(0.0, cash_raw) / 1e6

    # LTM Revenue & EBITDA
    rev_raw = _to_finite_float(info.get("totalRevenue"))
    if rev_raw is None:
        rev_raw = _extract_latest_row_value(
            financials, ["Total Revenue", "Operating Revenue"]
        )

    if rev_raw is None or rev_raw <= 0.0:
        raise MarketDataError(
            status_code=400,
            detail=f"Target '{clean_ticker}' is missing positive LTM Revenue.",
        )

    ebitda_raw = _to_finite_float(info.get("ebitda"))
    if ebitda_raw is None:
        ebitda_raw = _extract_latest_row_value(
            financials, ["EBITDA", "Normalized EBITDA"]
        )
    if ebitda_raw is None:
        ebit_raw = _extract_latest_row_value(
            financials, ["Operating Income", "EBIT"]
        )
        da_fallback_raw = _extract_latest_row_value(
            cashflow, ["Depreciation And Amortization", "Reconciled Depreciation"]
        )
        if ebit_raw is not None and da_fallback_raw is not None:
            ebitda_raw = ebit_raw + abs(da_fallback_raw)
            data_notes.append("LTM EBITDA computed as Operating Income + D&A.")

    if ebitda_raw is None or ebitda_raw <= 0.0:
        raise MarketDataError(
            status_code=400,
            detail=(
                f"Target '{clean_ticker}' has missing or non-positive LTM EBITDA; "
                "EV/EBITDA LBO screening is not applicable."
            ),
        )

    ltm_revenue_m = rev_raw / 1e6
    ltm_ebitda_m = ebitda_raw / 1e6

    # LTM D&A and CapEx
    da_raw = _extract_latest_row_value(
        cashflow,
        [
            "Depreciation And Amortization",
            "Reconciled Depreciation",
            "Depreciation Amortization Depletion",
        ],
    )
    if da_raw is None:
        da_raw = _extract_latest_row_value(
            financials, ["Reconciled Depreciation", "Depreciation And Amortization"]
        )
    if da_raw is not None and abs(da_raw) > 0.0:
        ltm_da_m = abs(da_raw) / 1e6
    else:
        ltm_da_m = ltm_revenue_m * 0.03
        data_notes.append("D&A unavailable in feed; defaulted to 3.0% of Revenue.")

    capex_raw = _extract_latest_row_value(
        cashflow, ["Capital Expenditure", "Capital Expenditures"]
    )
    if capex_raw is not None and abs(capex_raw) > 0.0:
        ltm_capex_m = abs(capex_raw) / 1e6
    else:
        ltm_capex_m = ltm_revenue_m * 0.035
        data_notes.append("CapEx unavailable in feed; defaulted to 3.5% of Revenue.")

    revenue_cagr_3y = _compute_revenue_cagr_3y(financials)
    fallback_growth = _to_finite_float(info.get("revenueGrowth"))
    base_growth = (
        revenue_cagr_3y
        if revenue_cagr_3y is not None
        else (fallback_growth if fallback_growth is not None else 0.06)
    )

    current_ev_ebitda = enterprise_value_m / ltm_ebitda_m
    raw_take_private = current_ev_ebitda * 1.25
    suggested_take_private = round(_clamp(raw_take_private, 5.0, 22.0), 2)
    if raw_take_private > 22.0:
        data_notes.append(
            f"Implied +25% take-private multiple ({raw_take_private:.1f}x) capped at 22.0x."
        )
    elif raw_take_private < 5.0:
        data_notes.append(
            f"Implied +25% take-private multiple ({raw_take_private:.1f}x) floored at 5.0x."
        )

    da_pct = round(_clamp(ltm_da_m / ltm_revenue_m, 0.005, 0.25), 4)
    capex_pct = round(_clamp(ltm_capex_m / ltm_revenue_m, 0.005, 0.25), 4)
    base_margin = _clamp(ltm_ebitda_m / ltm_revenue_m, 0.02, 0.75)

    suggested_inputs = LBOInputs(
        ltm_revenue=round(ltm_revenue_m, 2),
        ltm_ebitda=round(ltm_ebitda_m, 2),
        entry_ev_ebitda_multiple=suggested_take_private,
        exit_ev_ebitda_multiple=suggested_take_private,
        da_pct_of_revenue=da_pct,
        capex_pct_of_revenue=capex_pct,
        revenue_growth_rates=_build_tapered_growth_schedule(base_growth),
        ebitda_margins=[
            round(_clamp(base_margin + 0.0025 * i, 0.02, 0.80), 4)
            for i in range(5)
        ],
    )

    return CompanyLookupResponse(
        ticker=clean_ticker,
        company_name=company_name,
        sector=sector,
        currency=currency,
        share_price=round(share_price, 2) if share_price is not None else None,
        market_cap_m=round(market_cap_m, 2),
        enterprise_value_m=round(enterprise_value_m, 2),
        total_debt_m=round(total_debt_m, 2),
        cash_m=round(cash_m, 2),
        ltm_revenue_m=round(ltm_revenue_m, 2),
        ltm_ebitda_m=round(ltm_ebitda_m, 2),
        ltm_da_m=round(ltm_da_m, 2),
        ltm_capex_m=round(ltm_capex_m, 2),
        revenue_cagr_3y=round(revenue_cagr_3y, 4) if revenue_cagr_3y is not None else None,
        current_ev_ebitda=round(current_ev_ebitda, 2),
        suggested_take_private_multiple=suggested_take_private,
        suggested_inputs=suggested_inputs,
        data_notes=data_notes,
    )
