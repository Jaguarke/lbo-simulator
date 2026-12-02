export type ExitYear = 3 | 4 | 5

export interface LBOInputs {
  // 1. Entry Valuation & Transaction Assumptions
  ltm_revenue: number
  ltm_ebitda: number
  entry_ev_ebitda_multiple: number
  transaction_fees_pct: number
  financing_fees_pct: number

  // 2. Debt Structure (Sources & Uses)
  senior_debt_multiple: number
  senior_interest_rate: number
  senior_mandatory_amortization_pct: number
  senior_cash_sweep_pct: number
  mezzanine_debt_multiple: number
  mezzanine_cash_interest_rate: number
  mezzanine_pik_interest_rate: number

  // 3. Operating Projections (Years 1-5)
  revenue_growth_rates: [number, number, number, number, number]
  ebitda_margins: [number, number, number, number, number]
  da_pct_of_revenue: number
  capex_pct_of_revenue: number
  nwc_pct_of_revenue: number
  tax_rate: number

  // 4. Exit Assumptions & Solver Controls
  exit_year: ExitYear
  exit_ev_ebitda_multiple: number
  use_average_debt_for_interest: boolean
  interest_convergence_tolerance: number
  interest_max_iterations: number
}

export interface SourcesAndUses {
  purchase_enterprise_value: number
  transaction_fees: number
  financing_fees: number
  total_uses: number

  senior_debt: number
  mezzanine_debt: number
  total_debt: number
  sponsor_equity: number
  total_sources: number

  entry_cash: number
  entry_net_debt: number
  entry_leverage_multiple: number
}

export interface OperatingYearRow {
  year: number
  revenue: number
  revenue_growth_rate: number
  ebitda: number
  ebitda_margin: number
  da: number
  ebit: number
  senior_cash_interest: number
  mezzanine_cash_interest: number
  total_cash_interest: number
  mezzanine_pik_interest: number
  financing_fee_amortization: number
  total_interest_expense: number
  ebt: number
  taxes: number
  net_income: number
  capex: number
  nwc_balance: number
  change_in_nwc: number
  cash_flow_before_debt_service: number
  mandatory_senior_amortization: number
  levered_fcf_before_sweep: number
  circularity_iterations: number
  circularity_converged: boolean
}

export interface DebtWaterfallRow {
  year: number
  senior_beginning: number
  senior_mandatory_amortization: number
  senior_optional_cash_sweep: number
  senior_ending: number

  mezzanine_beginning: number
  mezzanine_pik_accrual: number
  mezzanine_ending: number

  revolver_beginning: number
  revolver_draw: number
  revolver_repayment: number
  revolver_ending: number

  total_debt_ending: number
  cash_beginning: number
  cash_ending: number
  net_debt_ending: number

  net_debt_to_ebitda: number | null
  ebitda_to_cash_interest: number | null
}

export interface ValueCreationBridge {
  entry_ebitda: number
  exit_ebitda: number
  entry_multiple: number
  exit_multiple: number
  entry_net_debt: number
  exit_net_debt: number
  initial_sponsor_equity: number
  exit_equity_proceeds: number

  ebitda_growth_effect: number
  multiple_expansion_effect: number
  deleveraging_cash_effect: number
  fees_and_expenses_drag: number

  total_value_creation_before_fees: number
  total_sponsor_equity_gain: number
  reconciliation_residual: number
}

export interface ReturnsSummary {
  exit_year: number
  exit_ebitda: number
  exit_multiple: number
  exit_enterprise_value: number
  exit_total_debt: number
  exit_cash: number
  exit_net_debt: number
  exit_equity_proceeds: number
  initial_sponsor_equity: number
  sponsor_equity_gain: number
  moic: number
  irr: number | null
  cash_flows_for_irr: number[]
}

export interface SensitivityCell {
  exit_multiple: number
  target_ebitda_margin: number
  irr: number | null
  moic: number
  exit_equity_proceeds: number
}

export interface SensitivityMatrix {
  exit_multiples: number[]
  ebitda_margins: number[]
  irr_matrix: (number | null)[][]
  moic_matrix: number[][]
  cells: SensitivityCell[][]
}

export interface LBOResult {
  inputs: LBOInputs
  sources_and_uses: SourcesAndUses
  operating_schedule: OperatingYearRow[]
  debt_waterfall: DebtWaterfallRow[]
  returns: ReturnsSummary
  value_creation_bridge: ValueCreationBridge
}

export interface RiskFlag {
  id: string
  title: string
  severity: 'pass' | 'warning' | 'risk'
  message: string
  metric_value: string
}

export interface DealMetadata {
  company_name: string
  ticker_or_source: string
  analyst_notes: string
}

export interface CompanyLookupResponse {
  ticker: string
  company_name: string
  sector: string
  currency: string
  share_price: number | null
  market_cap_m: number
  enterprise_value_m: number
  total_debt_m: number
  cash_m: number
  ltm_revenue_m: number
  ltm_ebitda_m: number
  ltm_da_m: number
  ltm_capex_m: number
  revenue_cagr_3y: number | null
  current_ev_ebitda: number
  suggested_take_private_multiple: number
  suggested_inputs: LBOInputs
  data_notes: string[]
}

export interface GenerateMemoRequest {
  inputs: LBOInputs
  metadata: DealMetadata
}

export interface ICMemoSections {
  verdict:
    | 'Proceed to Diligence'
    | 'Marginal — Requires Operational Upside'
    | 'Pass'
  executive_summary: string
  transaction_overview: string
  operating_thesis: string
  returns_attribution: string
  risks_and_mitigants: string[]
}

export interface MemoSummaryMetrics {
  revenue_cagr: number
  margin_expansion_bps: number
  cumulative_levered_fcf: number
  entry_leverage: number
  exit_leverage: number | null
  min_interest_coverage: number | null
  ebitda_growth_share: number | null
  multiple_expansion_share: number | null
  deleveraging_share: number | null
}

export interface GenerateMemoResponse {
  metadata: DealMetadata
  generated_date: string
  verdict:
    | 'Proceed to Diligence'
    | 'Marginal — Requires Operational Upside'
    | 'Pass'
  risk_flags: RiskFlag[]
  summary_metrics: MemoSummaryMetrics
  sections: ICMemoSections
  markdown: string
  model: LBOResult
}

export interface CalculateResponse {
  model: LBOResult
  sensitivity: SensitivityMatrix
  risk_flags: RiskFlag[]
}

export type ScenarioPresetKey = 'base' | 'upside' | 'downside' | 'custom'
