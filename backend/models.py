"""Pydantic v2 schemas for LBO inputs, schedules, returns, and sensitivity outputs."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field, field_validator


class LBOInputs(BaseModel):
    """Input assumptions for a 5-year Leveraged Buyout (LBO) model.

    Monetary amounts are in $ millions, multiples in x, and rates/margins as decimals
    (e.g., 0.065 represents 6.5%).
    """

    # 1. Entry Valuation & Transaction Assumptions
    ltm_revenue: float = Field(default=100.0, gt=0.0, description="LTM Revenue ($M)")
    ltm_ebitda: float = Field(default=20.0, gt=0.0, description="LTM EBITDA ($M)")
    entry_ev_ebitda_multiple: float = Field(
        default=10.0, gt=0.0, description="Entry EV / LTM EBITDA multiple (x)"
    )
    transaction_fees_pct: float = Field(
        default=0.02, ge=0.0, le=0.25, description="Transaction fees (% of Purchase EV)"
    )
    financing_fees_pct: float = Field(
        default=0.025, ge=0.0, le=0.25, description="Financing fees (% of Total Debt)"
    )

    # 2. Debt Structure (Sources & Uses)
    senior_debt_multiple: float = Field(
        default=3.5, ge=0.0, description="Senior Debt multiple (x LTM EBITDA)"
    )
    senior_interest_rate: float = Field(
        default=0.065, ge=0.0, le=1.0, description="Senior Debt cash interest rate"
    )
    senior_mandatory_amortization_pct: float = Field(
        default=0.05,
        ge=0.0,
        le=1.0,
        description="Annual mandatory amortization (% of initial Senior principal)",
    )
    senior_cash_sweep_pct: float = Field(
        default=0.75,
        ge=0.0,
        le=1.0,
        description="Percentage of remaining positive FCF swept to prepay Senior Debt",
    )
    mezzanine_debt_multiple: float = Field(
        default=1.5, ge=0.0, description="Mezzanine Debt multiple (x LTM EBITDA)"
    )
    mezzanine_cash_interest_rate: float = Field(
        default=0.08, ge=0.0, le=1.0, description="Mezzanine Debt cash interest rate"
    )
    mezzanine_pik_interest_rate: float = Field(
        default=0.03,
        ge=0.0,
        le=1.0,
        description="Mezzanine Debt PIK interest rate (accrues onto principal)",
    )

    # 3. Operating Projections (Years 1-5)
    revenue_growth_rates: list[float] = Field(
        default_factory=lambda: [0.08, 0.08, 0.07, 0.06, 0.05],
        description="Annual revenue growth rates for Years 1-5",
    )
    ebitda_margins: list[float] = Field(
        default_factory=lambda: [0.20, 0.21, 0.215, 0.22, 0.225],
        description="Annual EBITDA margins for Years 1-5",
    )
    da_pct_of_revenue: float = Field(
        default=0.03, ge=0.0, le=1.0, description="D&A as % of Revenue"
    )
    capex_pct_of_revenue: float = Field(
        default=0.035, ge=0.0, le=1.0, description="CapEx as % of Revenue"
    )
    nwc_pct_of_revenue: float = Field(
        default=0.10, ge=-1.0, le=1.0, description="Net Working Capital as % of Revenue"
    )
    tax_rate: float = Field(
        default=0.25, ge=0.0, le=1.0, description="Corporate cash tax rate"
    )

    # 4. Exit Assumptions & Solver Controls
    exit_year: Literal[3, 4, 5] = Field(
        default=5, description="Exit year (selectable between 3, 4, or 5)"
    )
    exit_ev_ebitda_multiple: float = Field(
        default=10.5, gt=0.0, description="Exit EV / Exit EBITDA multiple (x)"
    )
    use_average_debt_for_interest: bool = Field(
        default=True,
        description="Use average Senior Debt balance for cash interest via circularity solver",
    )
    interest_convergence_tolerance: float = Field(
        default=1e-6, gt=0.0, description="Circularity solver convergence tolerance ($M)"
    )
    interest_max_iterations: int = Field(
        default=50, ge=1, le=500, description="Max iterations for interest circularity"
    )

    @field_validator("revenue_growth_rates", "ebitda_margins")
    @classmethod
    def validate_five_year_series(cls, value: list[float]) -> list[float]:
        if len(value) != 5:
            raise ValueError("Must provide exactly 5 annual values for Years 1-5.")
        return value


class SourcesAndUses(BaseModel):
    """Year 0 Sources & Uses table ($M)."""

    # Uses
    purchase_enterprise_value: float
    transaction_fees: float
    financing_fees: float
    total_uses: float

    # Sources
    senior_debt: float
    mezzanine_debt: float
    total_debt: float
    sponsor_equity: float
    total_sources: float

    # Entry Balance Sheet Metrics
    entry_cash: float = 0.0
    entry_net_debt: float
    entry_leverage_multiple: float


class OperatingYearRow(BaseModel):
    """Annual Income Statement and Levered Free Cash Flow row ($M)."""

    year: int
    revenue: float
    revenue_growth_rate: float
    ebitda: float
    ebitda_margin: float
    da: float
    ebit: float
    senior_cash_interest: float
    mezzanine_cash_interest: float
    total_cash_interest: float
    mezzanine_pik_interest: float
    financing_fee_amortization: float
    total_interest_expense: float
    ebt: float
    taxes: float
    net_income: float
    capex: float
    nwc_balance: float
    change_in_nwc: float
    cash_flow_before_debt_service: float
    mandatory_senior_amortization: float
    levered_fcf_before_sweep: float
    circularity_iterations: int
    circularity_converged: bool


class DebtWaterfallRow(BaseModel):
    """Annual Debt Waterfall and Credit Metrics row ($M / x)."""

    year: int
    # Senior Debt
    senior_beginning: float
    senior_mandatory_amortization: float
    senior_optional_cash_sweep: float
    senior_ending: float

    # Mezzanine Debt
    mezzanine_beginning: float
    mezzanine_pik_accrual: float
    mezzanine_ending: float

    # Revolver / Shortfall Facility (activated only on negative cash shortfalls)
    revolver_beginning: float
    revolver_draw: float
    revolver_repayment: float
    revolver_ending: float

    # Consolidated Debt & Cash
    total_debt_ending: float
    cash_beginning: float
    cash_ending: float
    net_debt_ending: float

    # Credit Metrics
    net_debt_to_ebitda: float | None
    ebitda_to_cash_interest: float | None


class ValueCreationBridge(BaseModel):
    """Decomposes Sponsor Equity Gain into institutional PE value drivers ($M)."""

    entry_ebitda: float
    exit_ebitda: float
    entry_multiple: float
    exit_multiple: float
    entry_net_debt: float
    exit_net_debt: float
    initial_sponsor_equity: float
    exit_equity_proceeds: float

    ebitda_growth_effect: float
    multiple_expansion_effect: float
    deleveraging_cash_effect: float
    fees_and_expenses_drag: float

    total_value_creation_before_fees: float
    total_sponsor_equity_gain: float
    reconciliation_residual: float


class ReturnsSummary(BaseModel):
    """Exit valuation and sponsor return metrics ($M / x / decimal IRR)."""

    exit_year: int
    exit_ebitda: float
    exit_multiple: float
    exit_enterprise_value: float
    exit_total_debt: float
    exit_cash: float
    exit_net_debt: float
    exit_equity_proceeds: float
    initial_sponsor_equity: float
    sponsor_equity_gain: float
    moic: float
    irr: float | None
    cash_flows_for_irr: list[float]


class SensitivityCell(BaseModel):
    """Single cell in the 5x5 Exit Multiple x EBITDA Margin sensitivity grid."""

    exit_multiple: float
    target_ebitda_margin: float
    irr: float | None
    moic: float
    exit_equity_proceeds: float


class SensitivityMatrix(BaseModel):
    """5x5 sensitivity matrix across Exit EV/EBITDA Multiples and Exit-Year EBITDA Margins."""

    exit_multiples: list[float]
    ebitda_margins: list[float]
    irr_matrix: list[list[float | None]]
    moic_matrix: list[list[float]]
    cells: list[list[SensitivityCell]]


class LBOResult(BaseModel):
    """Complete LBO model output payload."""

    inputs: LBOInputs
    sources_and_uses: SourcesAndUses
    operating_schedule: list[OperatingYearRow]
    debt_waterfall: list[DebtWaterfallRow]
    returns: ReturnsSummary
    value_creation_bridge: ValueCreationBridge


class RiskFlag(BaseModel):
    """Automated credit and return screening flag."""

    id: str
    title: str
    severity: Literal["pass", "warning", "risk"]
    message: str
    metric_value: str


class DealMetadata(BaseModel):
    """Target company metadata and analyst thesis notes for IC memo generation."""

    company_name: str = Field(
        default="Project Atlas (Mid-Market LBO)",
        min_length=1,
        max_length=160,
        description="Target company or project name",
    )
    ticker_or_source: str = Field(
        default="Base Model / Private",
        max_length=80,
        description="Public ticker symbol or data source label",
    )
    analyst_notes: str = Field(
        default="",
        max_length=4000,
        description="Optional analyst thesis notes or diligence focus items",
    )


class CompanyLookupResponse(BaseModel):
    """Real-world public company snapshot and take-private LBO defaults."""

    ticker: str
    company_name: str
    sector: str
    currency: str
    share_price: float | None
    market_cap_m: float
    enterprise_value_m: float
    total_debt_m: float
    cash_m: float
    ltm_revenue_m: float
    ltm_ebitda_m: float
    ltm_da_m: float
    ltm_capex_m: float
    revenue_cagr_3y: float | None
    current_ev_ebitda: float
    suggested_take_private_multiple: float
    suggested_inputs: LBOInputs
    data_notes: list[str] = Field(default_factory=list)


class GenerateMemoRequest(BaseModel):
    """Request payload for POST /api/generate-memo."""

    inputs: LBOInputs
    metadata: DealMetadata = Field(default_factory=DealMetadata)


class ICMemoSections(BaseModel):
    """Structured sections of the 1-page Investment Committee screening memo."""

    verdict: Literal[
        "Proceed to Diligence",
        "Marginal — Requires Operational Upside",
        "Pass",
    ]
    executive_summary: str
    transaction_overview: str
    operating_thesis: str
    returns_attribution: str
    risks_and_mitigants: list[str]


class MemoSummaryMetrics(BaseModel):
    """Key derived deal metrics included in the IC Memo summary."""

    revenue_cagr: float
    margin_expansion_bps: float
    cumulative_levered_fcf: float
    entry_leverage: float
    exit_leverage: float | None
    min_interest_coverage: float | None
    ebitda_growth_share: float | None
    multiple_expansion_share: float | None
    deleveraging_share: float | None


class GenerateMemoResponse(BaseModel):
    """Response payload for POST /api/generate-memo."""

    metadata: DealMetadata
    generated_date: str
    verdict: Literal[
        "Proceed to Diligence",
        "Marginal — Requires Operational Upside",
        "Pass",
    ]
    risk_flags: list[RiskFlag]
    summary_metrics: MemoSummaryMetrics
    sections: ICMemoSections
    markdown: str
    model: LBOResult


class CalculateResponse(BaseModel):
    """Full POST /api/calculate response combining core model, sensitivity, and risk flags."""

    model: LBOResult
    sensitivity: SensitivityMatrix
    risk_flags: list[RiskFlag] = Field(default_factory=list)
