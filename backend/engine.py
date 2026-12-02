"""Core 5-year Leveraged Buyout (LBO) financial modeling engine."""

from __future__ import annotations

import math
import numpy_financial as npf

from backend.models import (
    DebtWaterfallRow,
    LBOInputs,
    LBOResult,
    OperatingYearRow,
    ReturnsSummary,
    SourcesAndUses,
)
from backend.sensitivity import compute_value_creation_bridge


def build_sources_and_uses(inputs: LBOInputs) -> SourcesAndUses:
    """Compute Year 0 Sources & Uses and verify Sources == Uses."""
    purchase_ev = inputs.ltm_ebitda * inputs.entry_ev_ebitda_multiple
    senior_debt = inputs.ltm_ebitda * inputs.senior_debt_multiple
    mezzanine_debt = inputs.ltm_ebitda * inputs.mezzanine_debt_multiple
    total_debt = senior_debt + mezzanine_debt

    transaction_fees = purchase_ev * inputs.transaction_fees_pct
    financing_fees = total_debt * inputs.financing_fees_pct
    total_uses = purchase_ev + transaction_fees + financing_fees

    sponsor_equity = total_uses - total_debt
    if sponsor_equity <= 1e-9:
        raise ValueError(
            "Total Debt exceeds or equals Total Uses; Sponsor Equity must be positive."
        )
    total_sources = total_debt + sponsor_equity

    if not math.isclose(total_sources, total_uses, rel_tol=0.0, abs_tol=1e-9):
        raise ValueError(
            f"Sources ({total_sources:.6f}) do not equal Uses ({total_uses:.6f})."
        )

    entry_cash = 0.0
    entry_net_debt = total_debt - entry_cash
    entry_leverage_multiple = total_debt / inputs.ltm_ebitda

    return SourcesAndUses(
        purchase_enterprise_value=purchase_ev,
        transaction_fees=transaction_fees,
        financing_fees=financing_fees,
        total_uses=total_uses,
        senior_debt=senior_debt,
        mezzanine_debt=mezzanine_debt,
        total_debt=total_debt,
        sponsor_equity=sponsor_equity,
        total_sources=total_sources,
        entry_cash=entry_cash,
        entry_net_debt=entry_net_debt,
        entry_leverage_multiple=entry_leverage_multiple,
    )


def _solve_single_year(
    year: int,
    inputs: LBOInputs,
    prev_revenue: float,
    prev_nwc: float,
    senior_beg: float,
    mezz_beg: float,
    revolver_beg: float,
    cash_beg: float,
    annual_fee_amort: float,
    annual_scheduled_mandatory_amort: float,
) -> tuple[OperatingYearRow, DebtWaterfallRow, float, float]:
    """Simulate a single projection year with optional interest circularity convergence."""
    growth_rate = inputs.revenue_growth_rates[year - 1]
    ebitda_margin = inputs.ebitda_margins[year - 1]

    revenue = prev_revenue * (1.0 + growth_rate)
    ebitda = revenue * ebitda_margin
    da = revenue * inputs.da_pct_of_revenue
    ebit = ebitda - da
    capex = revenue * inputs.capex_pct_of_revenue
    nwc_balance = revenue * inputs.nwc_pct_of_revenue
    change_in_nwc = nwc_balance - prev_nwc

    mezz_cash_interest = mezz_beg * inputs.mezzanine_cash_interest_rate
    mezz_pik_interest = mezz_beg * inputs.mezzanine_pik_interest_rate
    mezz_end = mezz_beg + mezz_pik_interest

    scheduled_mandatory = min(senior_beg, annual_scheduled_mandatory_amort)

    senior_end_guess = senior_beg
    revolver_end_guess = revolver_beg
    iterations = 0
    converged = not inputs.use_average_debt_for_interest

    max_iters = inputs.interest_max_iterations if inputs.use_average_debt_for_interest else 1
    tol = inputs.interest_convergence_tolerance

    # Variables populated on each iteration
    senior_cash_interest = 0.0
    total_cash_interest = 0.0
    total_interest_expense = 0.0
    ebt = 0.0
    taxes = 0.0
    net_income = 0.0
    cf_before_debt_service = 0.0
    actual_mandatory_amort = 0.0
    optional_sweep = 0.0
    senior_end = senior_beg
    revolver_draw = 0.0
    revolver_repay = 0.0
    revolver_end = revolver_beg
    cash_end = cash_beg

    for iteration in range(1, max_iters + 1):
        iterations = iteration
        if inputs.use_average_debt_for_interest:
            senior_interest_base = 0.5 * (senior_beg + senior_end_guess)
            revolver_interest_base = 0.5 * (revolver_beg + revolver_end_guess)
        else:
            senior_interest_base = senior_beg
            revolver_interest_base = revolver_beg

        senior_cash_interest = (
            senior_interest_base + revolver_interest_base
        ) * inputs.senior_interest_rate
        total_cash_interest = senior_cash_interest + mezz_cash_interest
        total_interest_expense = (
            total_cash_interest + mezz_pik_interest + annual_fee_amort
        )

        ebt = ebit - total_interest_expense
        taxes = max(0.0, ebt * inputs.tax_rate)
        net_income = ebt - taxes

        # Add back non-cash expenses (D&A, Financing Fee Amortization, Mezzanine PIK)
        cf_before_debt_service = (
            net_income
            + da
            + annual_fee_amort
            + mezz_pik_interest
            - capex
            - change_in_nwc
        )

        available_cash = cash_beg + cf_before_debt_service

        if available_cash < 0.0:
            # Cash exhausted: liquidity revolver covers shortfall so cash never goes negative
            actual_mandatory_amort = 0.0
            optional_sweep = 0.0
            revolver_repay = 0.0
            revolver_draw = -available_cash
            revolver_end = revolver_beg + revolver_draw
            senior_end = senior_beg
            cash_end = 0.0
        elif available_cash < scheduled_mandatory:
            # Insufficient cash for full scheduled amortization; pay what is available
            actual_mandatory_amort = available_cash
            optional_sweep = 0.0
            revolver_repay = 0.0
            revolver_draw = 0.0
            revolver_end = revolver_beg
            senior_end = senior_beg - actual_mandatory_amort
            cash_end = 0.0
        else:
            actual_mandatory_amort = scheduled_mandatory
            remaining_cash = available_cash - actual_mandatory_amort

            revolver_repay = min(revolver_beg, remaining_cash)
            cash_after_revolver = remaining_cash - revolver_repay
            revolver_draw = 0.0
            revolver_end = revolver_beg - revolver_repay

            levered_fcf = cf_before_debt_service - actual_mandatory_amort
            sweepable_fcf = max(0.0, levered_fcf - revolver_repay)
            desired_sweep = sweepable_fcf * inputs.senior_cash_sweep_pct
            remaining_senior = senior_beg - actual_mandatory_amort
            optional_sweep = min(remaining_senior, desired_sweep, cash_after_revolver)

            senior_end = remaining_senior - optional_sweep
            cash_end = cash_after_revolver - optional_sweep

        if not inputs.use_average_debt_for_interest:
            converged = True
            break

        delta = max(
            abs(senior_end - senior_end_guess),
            abs(revolver_end - revolver_end_guess),
        )
        senior_end_guess = senior_end
        revolver_end_guess = revolver_end
        if delta <= tol:
            converged = True
            break

    total_debt_ending = senior_end + mezz_end + revolver_end
    net_debt_ending = total_debt_ending - cash_end
    levered_fcf_before_sweep = cf_before_debt_service - actual_mandatory_amort

    net_debt_to_ebitda = net_debt_ending / ebitda if abs(ebitda) > 1e-9 else None
    ebitda_to_cash_interest = (
        ebitda / total_cash_interest if total_cash_interest > 1e-9 else None
    )

    op_row = OperatingYearRow(
        year=year,
        revenue=revenue,
        revenue_growth_rate=growth_rate,
        ebitda=ebitda,
        ebitda_margin=ebitda_margin,
        da=da,
        ebit=ebit,
        senior_cash_interest=senior_cash_interest,
        mezzanine_cash_interest=mezz_cash_interest,
        total_cash_interest=total_cash_interest,
        mezzanine_pik_interest=mezz_pik_interest,
        financing_fee_amortization=annual_fee_amort,
        total_interest_expense=total_interest_expense,
        ebt=ebt,
        taxes=taxes,
        net_income=net_income,
        capex=capex,
        nwc_balance=nwc_balance,
        change_in_nwc=change_in_nwc,
        cash_flow_before_debt_service=cf_before_debt_service,
        mandatory_senior_amortization=actual_mandatory_amort,
        levered_fcf_before_sweep=levered_fcf_before_sweep,
        circularity_iterations=iterations,
        circularity_converged=converged,
    )

    debt_row = DebtWaterfallRow(
        year=year,
        senior_beginning=senior_beg,
        senior_mandatory_amortization=actual_mandatory_amort,
        senior_optional_cash_sweep=optional_sweep,
        senior_ending=senior_end,
        mezzanine_beginning=mezz_beg,
        mezzanine_pik_accrual=mezz_pik_interest,
        mezzanine_ending=mezz_end,
        revolver_beginning=revolver_beg,
        revolver_draw=revolver_draw,
        revolver_repayment=revolver_repay,
        revolver_ending=revolver_end,
        total_debt_ending=total_debt_ending,
        cash_beginning=cash_beg,
        cash_ending=cash_end,
        net_debt_ending=net_debt_ending,
        net_debt_to_ebitda=net_debt_to_ebitda,
        ebitda_to_cash_interest=ebitda_to_cash_interest,
    )

    return op_row, debt_row, revenue, nwc_balance


def _compute_irr(cash_flows: list[float]) -> float | None:
    """Safely compute IRR, returning None when IRR is undefined (e.g., negative exit equity)."""
    exit_proceeds = cash_flows[-1]
    initial_outflow = cash_flows[0]
    if initial_outflow >= 0.0:
        return None
    if exit_proceeds < 0.0:
        return None
    if math.isclose(exit_proceeds, 0.0, abs_tol=1e-12):
        return -1.0

    irr_val = float(npf.irr(cash_flows))
    if math.isnan(irr_val) or math.isinf(irr_val):
        return None
    return irr_val


def run_lbo_model(inputs: LBOInputs) -> LBOResult:
    """Execute the full 5-year LBO model and compute returns & value creation bridge."""
    sources_and_uses = build_sources_and_uses(inputs)

    operating_schedule: list[OperatingYearRow] = []
    debt_waterfall: list[DebtWaterfallRow] = []

    prev_revenue = inputs.ltm_revenue
    prev_nwc = inputs.ltm_revenue * inputs.nwc_pct_of_revenue
    senior_beg = sources_and_uses.senior_debt
    mezz_beg = sources_and_uses.mezzanine_debt
    revolver_beg = 0.0
    cash_beg = sources_and_uses.entry_cash

    annual_fee_amort = sources_and_uses.financing_fees / 5.0
    annual_scheduled_mandatory_amort = (
        sources_and_uses.senior_debt * inputs.senior_mandatory_amortization_pct
    )

    for year in range(1, 6):
        op_row, debt_row, prev_revenue, prev_nwc = _solve_single_year(
            year=year,
            inputs=inputs,
            prev_revenue=prev_revenue,
            prev_nwc=prev_nwc,
            senior_beg=senior_beg,
            mezz_beg=mezz_beg,
            revolver_beg=revolver_beg,
            cash_beg=cash_beg,
            annual_fee_amort=annual_fee_amort,
            annual_scheduled_mandatory_amort=annual_scheduled_mandatory_amort,
        )
        operating_schedule.append(op_row)
        debt_waterfall.append(debt_row)

        senior_beg = debt_row.senior_ending
        mezz_beg = debt_row.mezzanine_ending
        revolver_beg = debt_row.revolver_ending
        cash_beg = debt_row.cash_ending

    exit_idx = inputs.exit_year - 1
    exit_op = operating_schedule[exit_idx]
    exit_debt = debt_waterfall[exit_idx]

    exit_ebitda = exit_op.ebitda
    exit_ev = exit_ebitda * inputs.exit_ev_ebitda_multiple
    exit_total_debt = exit_debt.total_debt_ending
    exit_cash = exit_debt.cash_ending
    exit_net_debt = exit_debt.net_debt_ending
    exit_equity_proceeds = exit_ev - exit_total_debt + exit_cash

    initial_equity = sources_and_uses.sponsor_equity
    sponsor_equity_gain = exit_equity_proceeds - initial_equity
    moic = exit_equity_proceeds / initial_equity

    cash_flows = [-initial_equity] + [0.0] * (inputs.exit_year - 1) + [exit_equity_proceeds]
    irr = _compute_irr(cash_flows)

    returns = ReturnsSummary(
        exit_year=inputs.exit_year,
        exit_ebitda=exit_ebitda,
        exit_multiple=inputs.exit_ev_ebitda_multiple,
        exit_enterprise_value=exit_ev,
        exit_total_debt=exit_total_debt,
        exit_cash=exit_cash,
        exit_net_debt=exit_net_debt,
        exit_equity_proceeds=exit_equity_proceeds,
        initial_sponsor_equity=initial_equity,
        sponsor_equity_gain=sponsor_equity_gain,
        moic=moic,
        irr=irr,
        cash_flows_for_irr=cash_flows,
    )

    bridge = compute_value_creation_bridge(
        inputs=inputs,
        sources_and_uses=sources_and_uses,
        returns=returns,
    )

    return LBOResult(
        inputs=inputs,
        sources_and_uses=sources_and_uses,
        operating_schedule=operating_schedule,
        debt_waterfall=debt_waterfall,
        returns=returns,
        value_creation_bridge=bridge,
    )
