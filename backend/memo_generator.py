"""Automated deal screening risk detector and 1-page IC Memo generator."""

from __future__ import annotations

from datetime import date
from typing import Literal

from backend.engine import run_lbo_model
from backend.models import (
    GenerateMemoRequest,
    GenerateMemoResponse,
    ICMemoSections,
    LBOResult,
    MemoSummaryMetrics,
    RiskFlag,
)


def evaluate_deal_risks(result: LBOResult) -> list[RiskFlag]:
    """Run institutional PE return and credit risk checks on an LBO model result."""
    flags: list[RiskFlag] = []
    exit_yr = result.returns.exit_year
    active_ops = result.operating_schedule[:exit_yr]
    active_debt = result.debt_waterfall[:exit_yr]

    # 1. Return Hurdle Check (20.0% target)
    irr = result.returns.irr
    if irr is not None and irr >= 0.20:
        flags.append(
            RiskFlag(
                id="return_hurdle",
                title=f"IRR Hurdle Met ({irr * 100:.1f}%)",
                severity="pass",
                message=(
                    f"Projected Sponsor IRR of {irr * 100:.1f}% clears the 20.0% "
                    "institutional PE target hurdle."
                ),
                metric_value=f"{irr * 100:.1f}%",
            )
        )
    elif irr is not None and irr >= 0.15:
        flags.append(
            RiskFlag(
                id="return_hurdle",
                title=f"IRR Below 20% Hurdle ({irr * 100:.1f}%)",
                severity="warning",
                message=(
                    f"Projected Sponsor IRR of {irr * 100:.1f}% falls in the marginal "
                    "15.0%–19.9% band below the 20.0% PE hurdle."
                ),
                metric_value=f"{irr * 100:.1f}%",
            )
        )
    else:
        irr_text = f"{irr * 100:.1f}%" if irr is not None else "N/A"
        flags.append(
            RiskFlag(
                id="return_hurdle",
                title=f"IRR Below 15% Floor ({irr_text})",
                severity="risk",
                message=(
                    f"Projected Sponsor IRR of {irr_text} fails to clear the 15.0% "
                    "minimum return threshold."
                ),
                metric_value=irr_text,
            )
        )

    # 2. Leverage Risk (Entry > 5.5x or Exit Net Debt / EBITDA > 3.5x)
    entry_lev = result.sources_and_uses.entry_leverage_multiple
    exit_lev = active_debt[-1].net_debt_to_ebitda
    high_entry = entry_lev > 5.5
    high_exit = exit_lev is not None and exit_lev > 3.5

    if high_entry and high_exit:
        flags.append(
            RiskFlag(
                id="leverage_risk",
                title=f"Aggressive Leverage ({entry_lev:.1f}x → {exit_lev:.1f}x)",
                severity="risk",
                message=(
                    f"Aggressive initial leverage ({entry_lev:.2f}x > 5.5x) paired with "
                    f"limited deleveraging over hold period (Exit Net Debt/EBITDA {exit_lev:.2f}x > 3.5x)."
                ),
                metric_value=f"{entry_lev:.1f}x → {exit_lev:.1f}x",
            )
        )
    elif high_entry:
        flags.append(
            RiskFlag(
                id="leverage_risk",
                title=f"Aggressive Initial Leverage ({entry_lev:.1f}x)",
                severity="warning",
                message=(
                    f"Entry Total Debt / EBITDA of {entry_lev:.2f}x exceeds the 5.5x "
                    "institutional leverage threshold."
                ),
                metric_value=f"{entry_lev:.1f}x",
            )
        )
    elif high_exit and exit_lev is not None:
        flags.append(
            RiskFlag(
                id="leverage_risk",
                title=f"Limited Deleveraging (Exit {exit_lev:.1f}x)",
                severity="warning",
                message=(
                    f"Exit Net Debt / EBITDA remains elevated at {exit_lev:.2f}x (> 3.5x), "
                    "indicating limited deleveraging over the hold period."
                ),
                metric_value=f"{exit_lev:.1f}x",
            )
        )
    else:
        exit_str = f"{exit_lev:.1f}x" if exit_lev is not None else "N/A"
        flags.append(
            RiskFlag(
                id="leverage_risk",
                title=f"Prudent Deleveraging ({entry_lev:.1f}x → {exit_str})",
                severity="pass",
                message=(
                    f"Initial leverage ({entry_lev:.2f}x) and exit leverage ({exit_str}) "
                    "remain within institutional credit guardrails."
                ),
                metric_value=f"{entry_lev:.1f}x → {exit_str}",
            )
        )

    # 3. Interest Coverage Stress (Min EBITDA / Cash Interest < 2.0x)
    coverages = [
        r.ebitda_to_cash_interest
        for r in active_debt
        if r.ebitda_to_cash_interest is not None
    ]
    min_cov = min(coverages) if coverages else None
    if min_cov is not None and min_cov < 2.0:
        flags.append(
            RiskFlag(
                id="interest_coverage",
                title=f"Tight Coverage ({min_cov:.2f}x < 2.0x)",
                severity="risk",
                message=(
                    f"Tight debt service coverage: minimum EBITDA / Cash Interest drops "
                    f"to {min_cov:.2f}x (< 2.0x covenant comfort floor)."
                ),
                metric_value=f"{min_cov:.2f}x",
            )
        )
    elif min_cov is not None and min_cov < 2.5:
        flags.append(
            RiskFlag(
                id="interest_coverage",
                title=f"Modest Coverage ({min_cov:.2f}x)",
                severity="warning",
                message=(
                    f"Minimum EBITDA / Cash Interest of {min_cov:.2f}x sits between "
                    "2.0x and 2.5x, leaving a modest cushion against EBITDA slippage."
                ),
                metric_value=f"{min_cov:.2f}x",
            )
        )
    else:
        cov_str = f"{min_cov:.2f}x" if min_cov is not None else "N/A"
        flags.append(
            RiskFlag(
                id="interest_coverage",
                title=f"Healthy Coverage ({cov_str})",
                severity="pass",
                message=(
                    f"Minimum EBITDA / Cash Interest of {cov_str} provides comfortable "
                    "debt service headroom across the hold period."
                ),
                metric_value=cov_str,
            )
        )

    # 4. Multiple Expansion Reliance (> 50% of total equity gain)
    bridge = result.value_creation_bridge
    total_gain = bridge.total_sponsor_equity_gain
    mult_share = (
        bridge.multiple_expansion_effect / total_gain if total_gain > 1e-6 else None
    )
    if total_gain <= 1e-6:
        flags.append(
            RiskFlag(
                id="multiple_reliance",
                title=f"Negative Equity Gain (${total_gain:.1f}M)",
                severity="warning",
                message=(
                    f"Deal produces non-positive Sponsor Equity Gain (${total_gain:.1f}M); "
                    "multiple expansion attribution is not meaningful."
                ),
                metric_value=f"${total_gain:.1f}M",
            )
        )
    elif mult_share is not None and mult_share > 0.50:
        flags.append(
            RiskFlag(
                id="multiple_reliance",
                title=f"High Multiple Reliance ({mult_share * 100:.0f}%)",
                severity="warning",
                message=(
                    f"Return heavily dependent on exit multiple expansion ({mult_share * 100:.1f}% "
                    "of Sponsor Equity Gain vs. operational EBITDA growth and deleveraging)."
                ),
                metric_value=f"{mult_share * 100:.0f}%",
            )
        )
    else:
        share_str = f"{mult_share * 100:.0f}%" if mult_share is not None else "0%"
        flags.append(
            RiskFlag(
                id="multiple_reliance",
                title=f"Operational Value Mix ({share_str} Mult.)",
                severity="pass",
                message=(
                    f"Exit multiple expansion accounts for {share_str} of equity gain; "
                    "returns are primarily driven by EBITDA growth and deleveraging."
                ),
                metric_value=share_str,
            )
        )

    # 5. Negative FCF Alert
    neg_fcf_years = [
        r.year for r in active_ops if r.levered_fcf_before_sweep < 0.0
    ]
    if neg_fcf_years:
        yrs_label = ", ".join(f"Y{yr}" for yr in neg_fcf_years)
        min_fcf = min(r.levered_fcf_before_sweep for r in active_ops)
        flags.append(
            RiskFlag(
                id="negative_fcf",
                title=f"Negative FCF ({yrs_label})",
                severity="risk",
                message=(
                    f"Levered Free Cash Flow turns negative in {yrs_label} "
                    f"(trough: ${min_fcf:.1f}M), requiring cash drawdown or liquidity support."
                ),
                metric_value=f"${min_fcf:.1f}M",
            )
        )
    else:
        cum_fcf = sum(r.levered_fcf_before_sweep for r in active_ops)
        flags.append(
            RiskFlag(
                id="negative_fcf",
                title=f"Positive FCF (${cum_fcf:.1f}M Cum.)",
                severity="pass",
                message=(
                    f"Business generates positive Levered FCF every year "
                    f"(${cum_fcf:.1f}M cumulative over Years 1–{exit_yr})."
                ),
                metric_value=f"${cum_fcf:.1f}M",
            )
        )

    return flags


def _determine_verdict(
    irr: float | None, risk_flags: list[RiskFlag]
) -> Literal[
    "Proceed to Diligence",
    "Marginal — Requires Operational Upside",
    "Pass",
]:
    if irr is None or irr < 0.15:
        return "Pass"
    serious_credit_risks = [
        f
        for f in risk_flags
        if f.severity == "risk" and f.id in {"leverage_risk", "interest_coverage", "negative_fcf"}
    ]
    if irr >= 0.20 and not serious_credit_risks:
        return "Proceed to Diligence"
    return "Marginal — Requires Operational Upside"


def generate_ic_memo(request: GenerateMemoRequest) -> GenerateMemoResponse:
    """Run the LBO model, evaluate risks, and synthesize a 1-page IC Screening Memo."""
    result = run_lbo_model(request.inputs)
    risk_flags = evaluate_deal_risks(result)

    inputs = result.inputs
    su = result.sources_and_uses
    returns = result.returns
    bridge = result.value_creation_bridge
    exit_yr = returns.exit_year
    active_ops = result.operating_schedule[:exit_yr]
    active_debt = result.debt_waterfall[:exit_yr]

    entry_rev = inputs.ltm_revenue
    exit_rev = active_ops[-1].revenue
    revenue_cagr = (
        (exit_rev / entry_rev) ** (1.0 / exit_yr) - 1.0
        if exit_rev > 0.0 and entry_rev > 0.0
        else -1.0
    )

    entry_margin = inputs.ltm_ebitda / inputs.ltm_revenue
    exit_margin = active_ops[-1].ebitda_margin
    margin_expansion_bps = (exit_margin - entry_margin) * 10000.0
    cumulative_levered_fcf = sum(r.levered_fcf_before_sweep for r in active_ops)

    exit_leverage = active_debt[-1].net_debt_to_ebitda
    coverages = [
        r.ebitda_to_cash_interest
        for r in active_debt
        if r.ebitda_to_cash_interest is not None
    ]
    min_interest_coverage = min(coverages) if coverages else None

    gain = bridge.total_sponsor_equity_gain
    ebitda_growth_share = (
        bridge.ebitda_growth_effect / gain if abs(gain) > 1e-6 else None
    )
    multiple_expansion_share = (
        bridge.multiple_expansion_effect / gain if abs(gain) > 1e-6 else None
    )
    deleveraging_share = (
        bridge.deleveraging_cash_effect / gain if abs(gain) > 1e-6 else None
    )

    verdict = _determine_verdict(returns.irr, risk_flags)
    irr_display = f"{returns.irr * 100:.1f}%" if returns.irr is not None else "N/A"
    exit_lev_display = f"{exit_leverage:.2f}x" if exit_leverage is not None else "N/A"
    min_cov_display = (
        f"{min_interest_coverage:.2f}x" if min_interest_coverage is not None else "N/A"
    )

    equity_pct = (su.sponsor_equity / su.total_sources) * 100.0
    senior_pct = (su.senior_debt / su.total_sources) * 100.0
    mezz_pct = (su.mezzanine_debt / su.total_sources) * 100.0

    executive_summary = (
        f"Recommendation: **{verdict}**. At an entry valuation of "
        f"${su.purchase_enterprise_value:.1f}M ({inputs.entry_ev_ebitda_multiple:.1f}x LTM EBITDA of "
        f"${inputs.ltm_ebitda:.1f}M) financed with {su.entry_leverage_multiple:.1f}x total leverage, "
        f"the {exit_yr}-year base scenario generates a **{irr_display} Sponsor IRR** and "
        f"**{returns.moic:.2f}x MOIC** (+${returns.sponsor_equity_gain:.1f}M equity gain on a "
        f"${su.sponsor_equity:.1f}M equity check) assuming a {inputs.exit_ev_ebitda_multiple:.1f}x exit multiple."
    )

    transaction_overview = (
        f"Total acquisition uses of ${su.total_uses:.1f}M comprise ${su.purchase_enterprise_value:.1f}M "
        f"Purchase EV, ${su.transaction_fees:.1f}M transaction fees ({inputs.transaction_fees_pct * 100:.1f}%), "
        f"and ${su.financing_fees:.1f}M financing fees ({inputs.financing_fees_pct * 100:.1f}%). "
        f"Funding consists of ${su.senior_debt:.1f}M Senior Debt ({senior_pct:.1f}%), "
        f"${su.mezzanine_debt:.1f}M Mezzanine Debt ({mezz_pct:.1f}%), and "
        f"${su.sponsor_equity:.1f}M Sponsor Equity ({equity_pct:.1f}%)."
    )

    operating_thesis = (
        f"Revenue scales from ${entry_rev:.1f}M at entry to ${exit_rev:.1f}M by Year {exit_yr} "
        f"({revenue_cagr * 100:.1f}% CAGR), while EBITDA expands from ${inputs.ltm_ebitda:.1f}M "
        f"({entry_margin * 100:.1f}% margin) to ${returns.exit_ebitda:.1f}M ({exit_margin * 100:.1f}% margin, "
        f"{margin_expansion_bps:+.0f} bps). Cumulative pre-sweep Levered FCF totals "
        f"${cumulative_levered_fcf:.1f}M, reducing Net Debt / EBITDA from {su.entry_leverage_multiple:.2f}x "
        f"to {exit_lev_display} with minimum interest coverage of {min_cov_display}."
    )

    ebitda_pct_txt = (
        f"{ebitda_growth_share * 100:.0f}%" if ebitda_growth_share is not None else "N/A"
    )
    mult_pct_txt = (
        f"{multiple_expansion_share * 100:.0f}%"
        if multiple_expansion_share is not None
        else "N/A"
    )
    delev_pct_txt = (
        f"{deleveraging_share * 100:.0f}%" if deleveraging_share is not None else "N/A"
    )

    returns_attribution = (
        f"Total Sponsor Equity Gain of ${bridge.total_sponsor_equity_gain:+.1f}M decomposes into "
        f"EBITDA Growth of ${bridge.ebitda_growth_effect:+.1f}M ({ebitda_pct_txt}), "
        f"Multiple Expansion of ${bridge.multiple_expansion_effect:+.1f}M ({mult_pct_txt}), "
        f"Deleveraging & Cash Generation of ${bridge.deleveraging_cash_effect:+.1f}M ({delev_pct_txt}), "
        f"and Entry Fees Drag of ${bridge.fees_and_expenses_drag:.1f}M."
    )

    risks_and_mitigants = [
        f"[{flag.severity.upper()}] {flag.title}: {flag.message}"
        for flag in risk_flags
    ]
    if request.metadata.analyst_notes.strip():
        risks_and_mitigants.append(
            f"[ANALYST NOTE] {request.metadata.analyst_notes.strip()}"
        )

    generated_date = date.today().isoformat()
    meta = request.metadata

    # Build clean formatted Markdown IC Memo
    proj_lines = [
        "| Period | Revenue ($M) | EBITDA ($M) | Margin | Levered FCF ($M) | Net Debt ($M) | ND/EBITDA |",
        "|---|---:|---:|---:|---:|---:|---:|",
        f"| Entry (Y0) | ${entry_rev:.1f} | ${inputs.ltm_ebitda:.1f} | {entry_margin * 100:.1f}% | — | ${su.entry_net_debt:.1f} | {su.entry_leverage_multiple:.2f}x |",
    ]
    for op, debt in zip(active_ops, active_debt):
        nd_ebitda = (
            f"{debt.net_debt_to_ebitda:.2f}x"
            if debt.net_debt_to_ebitda is not None
            else "N/A"
        )
        proj_lines.append(
            f"| Year {op.year} | ${op.revenue:.1f} | ${op.ebitda:.1f} | {op.ebitda_margin * 100:.1f}% | "
            f"${op.levered_fcf_before_sweep:.1f} | ${debt.net_debt_ending:.1f} | {nd_ebitda} |"
        )

    risk_lines = "\n".join(f"- {item}" for item in risks_and_mitigants)

    markdown = f"""# INVESTMENT COMMITTEE SCREENING MEMO
**Target:** {meta.company_name} ({meta.ticker_or_source})  
**Date:** {generated_date}  |  **Prepared by:** PE Screening Desk  |  **Verdict:** **{verdict}**

---

## 1. Executive Summary & Recommendation
{executive_summary}

## 2. Transaction Overview & Sources / Uses
{transaction_overview}

| Sources ($M) | Amount | % | Uses ($M) | Amount | % |
|---|---:|---:|---|---:|---:|
| Senior Debt ({inputs.senior_debt_multiple:.2f}x) | ${su.senior_debt:.1f} | {senior_pct:.1f}% | Purchase EV ({inputs.entry_ev_ebitda_multiple:.2f}x) | ${su.purchase_enterprise_value:.1f} | {(su.purchase_enterprise_value / su.total_uses) * 100:.1f}% |
| Mezzanine Debt ({inputs.mezzanine_debt_multiple:.2f}x) | ${su.mezzanine_debt:.1f} | {mezz_pct:.1f}% | Transaction Fees | ${su.transaction_fees:.1f} | {(su.transaction_fees / su.total_uses) * 100:.1f}% |
| Sponsor Equity | ${su.sponsor_equity:.1f} | {equity_pct:.1f}% | Financing Fees | ${su.financing_fees:.1f} | {(su.financing_fees / su.total_uses) * 100:.1f}% |
| **Total Sources** | **${su.total_sources:.1f}** | **100.0%** | **Total Uses** | **${su.total_uses:.1f}** | **100.0%** |

## 3. Operating Thesis & Financial Projections
{operating_thesis}

{chr(10).join(proj_lines)}

## 4. Returns & Value Creation Attribution (Exit Year {exit_yr})
{returns_attribution}

- **Sponsor IRR:** {irr_display}  |  **Sponsor MOIC:** {returns.moic:.2f}x  |  **Exit Equity Proceeds:** ${returns.exit_equity_proceeds:.1f}M
- **EBITDA Growth:** ${bridge.ebitda_growth_effect:+.1f}M ({ebitda_pct_txt})  |  **Multiple Expansion:** ${bridge.multiple_expansion_effect:+.1f}M ({mult_pct_txt})  |  **Deleveraging:** ${bridge.deleveraging_cash_effect:+.1f}M ({delev_pct_txt})  |  **Entry Fees:** ${bridge.fees_and_expenses_drag:.1f}M

## 5. Automated Screening Flags & Analyst Notes
{risk_lines}
"""

    sections = ICMemoSections(
        verdict=verdict,
        executive_summary=executive_summary,
        transaction_overview=transaction_overview,
        operating_thesis=operating_thesis,
        returns_attribution=returns_attribution,
        risks_and_mitigants=risks_and_mitigants,
    )

    summary_metrics = MemoSummaryMetrics(
        revenue_cagr=revenue_cagr,
        margin_expansion_bps=margin_expansion_bps,
        cumulative_levered_fcf=cumulative_levered_fcf,
        entry_leverage=su.entry_leverage_multiple,
        exit_leverage=exit_leverage,
        min_interest_coverage=min_interest_coverage,
        ebitda_growth_share=ebitda_growth_share,
        multiple_expansion_share=multiple_expansion_share,
        deleveraging_share=deleveraging_share,
    )

    return GenerateMemoResponse(
        metadata=meta,
        generated_date=generated_date,
        verdict=verdict,
        risk_flags=risk_flags,
        summary_metrics=summary_metrics,
        sections=sections,
        markdown=markdown,
        model=result,
    )
