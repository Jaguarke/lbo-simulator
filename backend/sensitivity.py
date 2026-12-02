"""Value creation bridge and 2D sensitivity matrix calculations."""

from __future__ import annotations

from backend.models import (
    LBOInputs,
    ReturnsSummary,
    SensitivityCell,
    SensitivityMatrix,
    SourcesAndUses,
    ValueCreationBridge,
)


def compute_value_creation_bridge(
    inputs: LBOInputs,
    sources_and_uses: SourcesAndUses,
    returns: ReturnsSummary,
) -> ValueCreationBridge:
    """Decompose total Sponsor Equity Gain into institutional PE value creation drivers.

    Drivers:
    1. EBITDA Growth Effect = (Exit EBITDA - Entry EBITDA) * Entry Multiple
    2. Multiple Expansion Effect = (Exit Multiple - Entry Multiple) * Exit EBITDA
    3. Deleveraging / Cash Generation Effect = Entry Net Debt - Exit Net Debt
    4. Fees & Expenses Drag = -(Transaction Fees + Financing Fees)

    Mathematically:
        EBITDA Growth + Multiple Expansion + Deleveraging + Fees Drag
        == Exit Equity Proceeds - Initial Sponsor Equity
    """
    entry_ebitda = inputs.ltm_ebitda
    exit_ebitda = returns.exit_ebitda
    entry_multiple = inputs.entry_ev_ebitda_multiple
    exit_multiple = inputs.exit_ev_ebitda_multiple
    entry_net_debt = sources_and_uses.entry_net_debt
    exit_net_debt = returns.exit_net_debt

    ebitda_growth_effect = (exit_ebitda - entry_ebitda) * entry_multiple
    multiple_expansion_effect = (exit_multiple - entry_multiple) * exit_ebitda
    deleveraging_cash_effect = entry_net_debt - exit_net_debt
    fees_and_expenses_drag = -(
        sources_and_uses.transaction_fees + sources_and_uses.financing_fees
    )

    total_value_creation_before_fees = (
        ebitda_growth_effect + multiple_expansion_effect + deleveraging_cash_effect
    )
    total_sponsor_equity_gain = returns.sponsor_equity_gain
    bridge_sum = total_value_creation_before_fees + fees_and_expenses_drag
    reconciliation_residual = total_sponsor_equity_gain - bridge_sum

    return ValueCreationBridge(
        entry_ebitda=entry_ebitda,
        exit_ebitda=exit_ebitda,
        entry_multiple=entry_multiple,
        exit_multiple=exit_multiple,
        entry_net_debt=entry_net_debt,
        exit_net_debt=exit_net_debt,
        initial_sponsor_equity=returns.initial_sponsor_equity,
        exit_equity_proceeds=returns.exit_equity_proceeds,
        ebitda_growth_effect=ebitda_growth_effect,
        multiple_expansion_effect=multiple_expansion_effect,
        deleveraging_cash_effect=deleveraging_cash_effect,
        fees_and_expenses_drag=fees_and_expenses_drag,
        total_value_creation_before_fees=total_value_creation_before_fees,
        total_sponsor_equity_gain=total_sponsor_equity_gain,
        reconciliation_residual=reconciliation_residual,
    )


def compute_sensitivity_matrix(inputs: LBOInputs) -> SensitivityMatrix:
    """Generate a 5x5 sensitivity matrix across Exit EV/EBITDA Multiples and Exit-Year EBITDA Margins.

    Rows vary Exit EV/EBITDA Multiple from (base - 2.0x) to (base + 2.0x) in 1.0x steps.
    Columns vary Exit-Year EBITDA Margin (Year 5 by default) from (target - 2.0%) to
    (target + 2.0%) in 1.0% steps.
    """
    # Local import prevents circular dependency between engine.py and sensitivity.py
    from backend.engine import run_lbo_model

    multiple_deltas = (-2.0, -1.0, 0.0, 1.0, 2.0)
    margin_deltas = (-0.02, -0.01, 0.0, 0.01, 0.02)

    exit_multiples = [
        max(0.1, round(inputs.exit_ev_ebitda_multiple + delta, 4))
        for delta in multiple_deltas
    ]

    target_year_idx = inputs.exit_year - 1
    base_target_margin = inputs.ebitda_margins[target_year_idx]
    margin_values = [
        round(base_target_margin + delta, 6) for delta in margin_deltas
    ]

    irr_matrix: list[list[float | None]] = []
    moic_matrix: list[list[float]] = []
    cells: list[list[SensitivityCell]] = []

    for mult in exit_multiples:
        irr_row: list[float | None] = []
        moic_row: list[float] = []
        cell_row: list[SensitivityCell] = []

        for target_margin in margin_values:
            updated_margins = list(inputs.ebitda_margins)
            updated_margins[target_year_idx] = target_margin

            scenario_inputs = inputs.model_copy(
                update={
                    "exit_ev_ebitda_multiple": mult,
                    "ebitda_margins": updated_margins,
                }
            )
            result = run_lbo_model(scenario_inputs)
            irr = result.returns.irr
            moic = result.returns.moic
            exit_equity = result.returns.exit_equity_proceeds

            irr_row.append(irr)
            moic_row.append(moic)
            cell_row.append(
                SensitivityCell(
                    exit_multiple=mult,
                    target_ebitda_margin=target_margin,
                    irr=irr,
                    moic=moic,
                    exit_equity_proceeds=exit_equity,
                )
            )

        irr_matrix.append(irr_row)
        moic_matrix.append(moic_row)
        cells.append(cell_row)

    return SensitivityMatrix(
        exit_multiples=exit_multiples,
        ebitda_margins=margin_values,
        irr_matrix=irr_matrix,
        moic_matrix=moic_matrix,
        cells=cells,
    )
