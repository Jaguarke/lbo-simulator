"""Comprehensive unit and API tests for the LBO calculation engine."""

from __future__ import annotations

import math
import pytest
from fastapi.testclient import TestClient

from backend.engine import build_sources_and_uses, run_lbo_model
from backend.main import app
from backend.models import LBOInputs
from backend.sensitivity import compute_sensitivity_matrix


def test_sources_and_uses_balance_exact() -> None:
    """Sources & Uses must balance to exact floating-point precision across scenarios."""
    for tx_fee, fin_fee, sr_mult, mz_mult in [
        (0.02, 0.025, 3.5, 1.5),
        (0.0, 0.0, 0.0, 0.0),
        (0.035, 0.03, 4.5, 2.0),
    ]:
        inputs = LBOInputs(
            transaction_fees_pct=tx_fee,
            financing_fees_pct=fin_fee,
            senior_debt_multiple=sr_mult,
            mezzanine_debt_multiple=mz_mult,
        )
        su = build_sources_and_uses(inputs)
        assert math.isclose(su.total_sources, su.total_uses, abs_tol=1e-9)
        assert math.isclose(
            su.sponsor_equity, su.total_uses - su.total_debt, abs_tol=1e-9
        )


def test_value_creation_bridge_reconciliation_with_and_without_fees() -> None:
    """Value Creation Bridge must sum exactly to Exit Equity - Initial Sponsor Equity."""
    # Base case with fees
    base_result = run_lbo_model(LBOInputs())
    bridge = base_result.value_creation_bridge
    assert math.isclose(bridge.reconciliation_residual, 0.0, abs_tol=1e-9)
    assert math.isclose(
        bridge.ebitda_growth_effect
        + bridge.multiple_expansion_effect
        + bridge.deleveraging_cash_effect
        + bridge.fees_and_expenses_drag,
        base_result.returns.exit_equity_proceeds
        - base_result.returns.initial_sponsor_equity,
        abs_tol=1e-9,
    )

    # Zero-fee case: the three primary drivers alone sum to Sponsor Equity Gain
    no_fee_result = run_lbo_model(
        LBOInputs(transaction_fees_pct=0.0, financing_fees_pct=0.0)
    )
    nf_bridge = no_fee_result.value_creation_bridge
    assert math.isclose(nf_bridge.fees_and_expenses_drag, 0.0, abs_tol=1e-12)
    assert math.isclose(
        nf_bridge.ebitda_growth_effect
        + nf_bridge.multiple_expansion_effect
        + nf_bridge.deleveraging_cash_effect,
        no_fee_result.returns.sponsor_equity_gain,
        abs_tol=1e-9,
    )


def test_high_fcf_caps_debt_at_zero_and_accumulates_cash() -> None:
    """When FCF exceeds Senior Debt, senior balance floors at 0.0 and excess cash builds."""
    high_fcf_inputs = LBOInputs(
        senior_debt_multiple=1.5,
        mezzanine_debt_multiple=0.0,
        revenue_growth_rates=[0.20, 0.20, 0.20, 0.20, 0.20],
        ebitda_margins=[0.45, 0.45, 0.45, 0.45, 0.45],
        senior_cash_sweep_pct=1.0,
        capex_pct_of_revenue=0.01,
        nwc_pct_of_revenue=0.02,
    )
    result = run_lbo_model(high_fcf_inputs)

    for row in result.debt_waterfall:
        assert row.senior_ending >= 0.0
        assert row.mezzanine_ending >= 0.0
        assert row.cash_ending >= 0.0

    # Senior debt should be completely paid off before Year 5, leaving excess cash
    final_debt_row = result.debt_waterfall[-1]
    assert math.isclose(final_debt_row.senior_ending, 0.0, abs_tol=1e-9)
    assert final_debt_row.cash_ending > 0.0
    assert final_debt_row.net_debt_ending < 0.0


def test_distress_negative_fcf_handles_shortfall_without_crashing() -> None:
    """Sharp EBITDA drop / negative FCF draws cash and liquidity revolver without crashing."""
    distress_inputs = LBOInputs(
        revenue_growth_rates=[-0.25, -0.20, -0.10, 0.0, 0.02],
        ebitda_margins=[0.02, -0.05, 0.01, 0.03, 0.05],
        senior_debt_multiple=4.0,
        mezzanine_debt_multiple=2.0,
        exit_ev_ebitda_multiple=5.0,
    )
    result = run_lbo_model(distress_inputs)

    assert len(result.operating_schedule) == 5
    assert len(result.debt_waterfall) == 5

    # Cash never goes negative; revolver draw funds negative cash flow shortfall
    assert any(row.levered_fcf_before_sweep < 0.0 for row in result.operating_schedule)
    assert any(row.revolver_draw > 0.0 for row in result.debt_waterfall)
    for row in result.debt_waterfall:
        assert row.cash_ending >= 0.0
        assert row.senior_ending >= 0.0
        assert row.total_debt_ending >= result.sources_and_uses.senior_debt * 0.0

    # Even in distress, the accounting bridge reconciles identically
    assert math.isclose(
        result.value_creation_bridge.reconciliation_residual, 0.0, abs_tol=1e-9
    )


def test_interest_circularity_convergence_and_toggle() -> None:
    """Circularity solver converges within tolerance and matches average-debt interest."""
    avg_result = run_lbo_model(LBOInputs(use_average_debt_for_interest=True))
    for op, debt in zip(avg_result.operating_schedule, avg_result.debt_waterfall):
        assert op.circularity_converged is True
        assert op.circularity_iterations <= 50
        expected_sr_interest = (
            0.5 * (debt.senior_beginning + debt.senior_ending)
            * avg_result.inputs.senior_interest_rate
        )
        assert math.isclose(op.senior_cash_interest, expected_sr_interest, abs_tol=1e-6)

    beg_result = run_lbo_model(LBOInputs(use_average_debt_for_interest=False))
    for op, debt in zip(beg_result.operating_schedule, beg_result.debt_waterfall):
        assert op.circularity_iterations == 1
        expected_sr_interest = (
            debt.senior_beginning * beg_result.inputs.senior_interest_rate
        )
        assert math.isclose(op.senior_cash_interest, expected_sr_interest, abs_tol=1e-9)


def test_mezzanine_pik_compounding_and_exit_year_options() -> None:
    """Verify Mezzanine PIK compounding and selectable exit years (3, 4, 5)."""
    base_inputs = LBOInputs()
    result = run_lbo_model(base_inputs)
    initial_mezz = result.sources_and_uses.mezzanine_debt

    for year, debt in enumerate(result.debt_waterfall, start=1):
        expected_mezz = initial_mezz * (
            (1.0 + base_inputs.mezzanine_pik_interest_rate) ** year
        )
        assert math.isclose(debt.mezzanine_ending, expected_mezz, rel_tol=1e-9)

    for exit_yr in (3, 4, 5):
        yr_result = run_lbo_model(LBOInputs(exit_year=exit_yr))
        assert yr_result.returns.exit_year == exit_yr
        assert len(yr_result.returns.cash_flows_for_irr) == exit_yr + 1
        assert yr_result.returns.irr is not None
        # Check MOIC and IRR consistency: (1 + IRR)^exit_yr == MOIC
        assert math.isclose(
            (1.0 + yr_result.returns.irr) ** exit_yr,
            yr_result.returns.moic,
            rel_tol=1e-6,
        )


def test_sensitivity_matrix_and_fastapi_endpoints() -> None:
    """Verify 5x5 sensitivity matrix consistency and FastAPI REST endpoints."""
    inputs = LBOInputs()
    base_result = run_lbo_model(inputs)
    matrix = compute_sensitivity_matrix(inputs)

    assert len(matrix.exit_multiples) == 5
    assert len(matrix.ebitda_margins) == 5
    assert len(matrix.irr_matrix) == 5
    assert len(matrix.moic_matrix) == 5

    # Center cell (index [2][2]) must equal base-case returns
    assert math.isclose(
        matrix.moic_matrix[2][2], base_result.returns.moic, rel_tol=1e-9
    )
    assert math.isclose(
        matrix.irr_matrix[2][2], base_result.returns.irr, rel_tol=1e-9
    )

    # Higher multiple and higher margin monotonically improve MOIC
    assert matrix.moic_matrix[4][4] > matrix.moic_matrix[2][2] > matrix.moic_matrix[0][0]

    # FastAPI endpoints
    client = TestClient(app)
    defaults_resp = client.get("/api/defaults")
    assert defaults_resp.status_code == 200
    defaults_json = defaults_resp.json()
    assert defaults_json["ltm_ebitda"] == 20.0

    calc_resp = client.post("/api/calculate", json=defaults_json)
    assert calc_resp.status_code == 200
    payload = calc_resp.json()
    assert math.isclose(
        payload["model"]["value_creation_bridge"]["reconciliation_residual"],
        0.0,
        abs_tol=1e-9,
    )
    assert len(payload["sensitivity"]["irr_matrix"]) == 5

    # Over-leveraged structure where Total Debt >= Total Uses returns clean HTTP 400
    overleveraged = dict(defaults_json)
    overleveraged["entry_ev_ebitda_multiple"] = 6.0
    overleveraged["senior_debt_multiple"] = 5.5
    overleveraged["mezzanine_debt_multiple"] = 2.0
    bad_resp = client.post("/api/calculate", json=overleveraged)
    assert bad_resp.status_code == 400
    assert "Sponsor Equity must be positive" in bad_resp.json()["detail"]
