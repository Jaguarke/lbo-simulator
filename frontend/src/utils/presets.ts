import type { LBOInputs } from '../types/lbo'

type FiveTuple = [number, number, number, number, number]

function shiftTuple(values: FiveTuple, delta: number, minVal = -0.95): FiveTuple {
  return values.map((v) =>
    Number(Math.max(minVal, v + delta).toFixed(4))
  ) as FiveTuple
}

export function buildBaseCase(defaults: LBOInputs): LBOInputs {
  return {
    ...defaults,
    revenue_growth_rates: [...defaults.revenue_growth_rates] as FiveTuple,
    ebitda_margins: [...defaults.ebitda_margins] as FiveTuple,
  }
}

/**
 * Upside Case:
 * +2.0% revenue growth across all years, +150 bps EBITDA margin expansion, +1.0x exit multiple.
 */
export function buildUpsideCase(defaults: LBOInputs): LBOInputs {
  return {
    ...defaults,
    revenue_growth_rates: shiftTuple(defaults.revenue_growth_rates, 0.02),
    ebitda_margins: shiftTuple(defaults.ebitda_margins, 0.015, 0.01),
    exit_ev_ebitda_multiple: Number(
      (defaults.exit_ev_ebitda_multiple + 1.0).toFixed(2)
    ),
  }
}

/**
 * Downside / Recession Case:
 * -3.0% revenue growth across all years, -200 bps EBITDA margin compression, -1.5x exit multiple.
 */
export function buildDownsideCase(defaults: LBOInputs): LBOInputs {
  return {
    ...defaults,
    revenue_growth_rates: shiftTuple(defaults.revenue_growth_rates, -0.03),
    ebitda_margins: shiftTuple(defaults.ebitda_margins, -0.02, -0.5),
    exit_ev_ebitda_multiple: Number(
      Math.max(1.0, defaults.exit_ev_ebitda_multiple - 1.5).toFixed(2)
    ),
  }
}
