import { useState } from 'react'
import { Table } from 'lucide-react'
import type { LBOResult } from '../types/lbo'
import {
  formatCurrencyM,
  formatMultiple,
  formatPercent,
} from '../utils/formatters'

interface FinancialTablesProps {
  model: LBOResult
}

type TableTab = 'operating' | 'debt' | 'sources_uses'

export function FinancialTables({ model }: FinancialTablesProps) {
  const [activeTab, setActiveTab] = useState<TableTab>('operating')
  const { inputs, sources_and_uses, operating_schedule, debt_waterfall } = model
  const exitYear = inputs.exit_year

  const tabBtnClass = (tab: TableTab) =>
    activeTab === tab
      ? 'border-sky-500/60 bg-sky-500/15 text-sky-300'
      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'

  const colHeaderClass = (yr: number) =>
    yr === exitYear
      ? 'bg-sky-500/10 text-sky-300 border-b border-sky-500/40'
      : 'bg-[#090d16] text-slate-300 border-b border-slate-800'

  const totalUses = sources_and_uses.total_uses || 1
  const totalSources = sources_and_uses.total_sources || 1

  const entryNwc = inputs.ltm_revenue * inputs.nwc_pct_of_revenue
  const hasRevolver = debt_waterfall.some(
    (d) => d.revolver_draw > 0 || d.revolver_ending > 0
  )

  return (
    <section
      aria-label="Full Financial Model Tables"
      className="rounded-lg border border-slate-800/90 bg-[#0f1623]"
    >
      {/* Tab Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Table className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Institutional Financial Schedules
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-md border border-slate-800 bg-[#090d16] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('operating')}
            className={`rounded border px-3 py-1 text-xs font-medium transition ${tabBtnClass('operating')}`}
          >
            Operating &amp; Cash Flow (Y0–Y5)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('debt')}
            className={`rounded border px-3 py-1 text-xs font-medium transition ${tabBtnClass('debt')}`}
          >
            Debt &amp; Credit Schedule (Y0–Y5)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('sources_uses')}
            className={`rounded border px-3 py-1 text-xs font-medium transition ${tabBtnClass('sources_uses')}`}
          >
            Sources &amp; Uses (Year 0)
          </button>
        </div>
      </div>

      {/* Tab 1: Operating & Cash Flow Statement */}
      {activeTab === 'operating' && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-r border-slate-800 bg-[#090d16] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Line Item ($M)
                </th>
                <th className="border-b border-slate-800 bg-[#090d16] px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-400">
                  Entry (Y0)
                </th>
                {operating_schedule.map((row) => (
                  <th
                    key={row.year}
                    className={`px-3 py-2.5 text-right font-mono text-[11px] font-semibold ${colHeaderClass(row.year)}`}
                  >
                    Y{row.year}
                    {row.year === exitYear ? ' (Exit)' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-semibold text-slate-200">
                  Revenue
                </td>
                <td className="px-3 py-2 text-right text-slate-300">
                  {formatCurrencyM(inputs.ltm_revenue, 1)}
                </td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-100">
                    {formatCurrencyM(r.revenue, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-1.5 font-sans text-slate-400">
                  % Growth
                </td>
                <td className="px-3 py-1.5 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-1.5 text-right text-slate-400">
                    {formatPercent(r.revenue_growth_rate, 1)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900/40 hover:bg-slate-800/35">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#121a29] px-4 py-2 font-sans font-semibold text-sky-300">
                  EBITDA
                </td>
                <td className="px-3 py-2 text-right font-semibold text-sky-300">
                  {formatCurrencyM(inputs.ltm_ebitda, 1)}
                </td>
                {operating_schedule.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-sky-300"
                  >
                    {formatCurrencyM(r.ebitda, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-1.5 font-sans text-slate-400">
                  % EBITDA Margin
                </td>
                <td className="px-3 py-1.5 text-right text-slate-400">
                  {formatPercent(inputs.ltm_ebitda / inputs.ltm_revenue, 1)}
                </td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-1.5 text-right text-slate-400">
                    {formatPercent(r.ebitda_margin, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: D&amp;A
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.da, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-medium text-slate-200">
                  EBIT
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-100">
                    {formatCurrencyM(r.ebit, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Cash Interest (Sr. + Mezz.)
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-rose-300/90">
                    {formatCurrencyM(-r.total_cash_interest, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Mezzanine PIK Interest
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.mezzanine_pik_interest, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Financing Fee Amort.
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.financing_fee_amortization, 2)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-medium text-slate-200">
                  EBT (Pre-Tax Income)
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-100">
                    {formatCurrencyM(r.ebt, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Cash Taxes
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.taxes, 1)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900/30 hover:bg-slate-800/35">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#121a29] px-4 py-2 font-sans font-semibold text-slate-100">
                  Net Income
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td
                    key={r.year}
                    className={`px-3 py-2 text-right font-semibold ${
                      r.net_income >= 0 ? 'text-slate-100' : 'text-rose-300'
                    }`}
                  >
                    {formatCurrencyM(r.net_income, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: CapEx
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.capex, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Change in NWC (Bal: {formatCurrencyM(entryNwc, 1)})
                </td>
                <td className="px-3 py-2 text-right text-slate-400">
                  {formatCurrencyM(entryNwc, 1)}
                </td>
                {operating_schedule.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.change_in_nwc, 1)}
                  </td>
                ))}
              </tr>
              <tr className="bg-emerald-500/5 hover:bg-emerald-500/10">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1d24] px-4 py-2.5 font-sans font-semibold text-emerald-300">
                  Levered FCF (Pre-Sweep)
                </td>
                <td className="px-3 py-2.5 text-right text-slate-500">&mdash;</td>
                {operating_schedule.map((r) => (
                  <td
                    key={r.year}
                    className={`px-3 py-2.5 text-right font-semibold ${
                      r.levered_fcf_before_sweep >= 0
                        ? 'text-emerald-300'
                        : 'text-rose-300'
                    }`}
                  >
                    {formatCurrencyM(r.levered_fcf_before_sweep, 1)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 2: Debt & Credit Schedule */}
      {activeTab === 'debt' && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-xs">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 border-b border-r border-slate-800 bg-[#090d16] px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Debt Tranche / Metric
                </th>
                <th className="border-b border-slate-800 bg-[#090d16] px-3 py-2.5 text-right font-mono text-[11px] font-semibold text-slate-400">
                  Entry (Y0)
                </th>
                {debt_waterfall.map((row) => (
                  <th
                    key={row.year}
                    className={`px-3 py-2.5 text-right font-mono text-[11px] font-semibold ${colHeaderClass(row.year)}`}
                  >
                    Y{row.year}
                    {row.year === exitYear ? ' (Exit)' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Senior Debt Beginning
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(r.senior_beginning, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Mandatory Amortization
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(-r.senior_mandatory_amortization, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Less: Optional Cash Sweep
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-emerald-300/90">
                    {formatCurrencyM(-r.senior_optional_cash_sweep, 1)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900/35 hover:bg-slate-800/35">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#121a29] px-4 py-2 font-sans font-semibold text-sky-300">
                  Senior Debt Ending
                </td>
                <td className="px-3 py-2 text-right font-semibold text-sky-300">
                  {formatCurrencyM(sources_and_uses.senior_debt, 1)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-sky-300"
                  >
                    {formatCurrencyM(r.senior_ending, 1)}
                  </td>
                ))}
              </tr>

              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Mezzanine Beginning
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-slate-300">
                    {formatCurrencyM(r.mezzanine_beginning, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Plus: PIK Accrual
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td key={r.year} className="px-3 py-2 text-right text-indigo-300">
                    {formatCurrencyM(r.mezzanine_pik_accrual, 1, true)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900/35 hover:bg-slate-800/35">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#121a29] px-4 py-2 font-sans font-semibold text-indigo-300">
                  Mezzanine Ending
                </td>
                <td className="px-3 py-2 text-right font-semibold text-indigo-300">
                  {formatCurrencyM(sources_and_uses.mezzanine_debt, 1)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-indigo-300"
                  >
                    {formatCurrencyM(r.mezzanine_ending, 1)}
                  </td>
                ))}
              </tr>

              {hasRevolver && (
                <tr className="hover:bg-slate-800/25">
                  <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-medium text-rose-300">
                    Revolver Shortfall Ending
                  </td>
                  <td className="px-3 py-2 text-right text-slate-500">$0.0M</td>
                  {debt_waterfall.map((r) => (
                    <td
                      key={r.year}
                      className="px-3 py-2 text-right text-rose-300"
                    >
                      {formatCurrencyM(r.revolver_ending, 1)}
                    </td>
                  ))}
                </tr>
              )}

              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-semibold text-slate-100">
                  Total Debt Ending
                </td>
                <td className="px-3 py-2 text-right font-semibold text-slate-100">
                  {formatCurrencyM(sources_and_uses.total_debt, 1)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-slate-100"
                  >
                    {formatCurrencyM(r.total_debt_ending, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-emerald-300">
                  Ending Cash
                </td>
                <td className="px-3 py-2 text-right text-emerald-300">
                  {formatCurrencyM(sources_and_uses.entry_cash, 1)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right text-emerald-300"
                  >
                    {formatCurrencyM(r.cash_ending, 1)}
                  </td>
                ))}
              </tr>
              <tr className="bg-slate-900/40 hover:bg-slate-800/35">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#121a29] px-4 py-2 font-sans font-semibold text-slate-100">
                  Net Debt Ending
                </td>
                <td className="px-3 py-2 text-right font-semibold text-slate-100">
                  {formatCurrencyM(sources_and_uses.entry_net_debt, 1)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-slate-100"
                  >
                    {formatCurrencyM(r.net_debt_ending, 1)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans font-medium text-amber-300">
                  Net Debt / EBITDA
                </td>
                <td className="px-3 py-2 text-right font-semibold text-amber-300">
                  {formatMultiple(sources_and_uses.entry_leverage_multiple, 2)}
                </td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className="px-3 py-2 text-right font-semibold text-amber-300"
                  >
                    {formatMultiple(r.net_debt_to_ebitda, 2)}
                  </td>
                ))}
              </tr>
              <tr className="hover:bg-slate-800/25">
                <td className="sticky left-0 z-10 border-r border-slate-800 bg-[#0f1623] px-4 py-2 font-sans text-slate-300">
                  Interest Coverage (EBITDA / Cash Int.)
                </td>
                <td className="px-3 py-2 text-right text-slate-500">&mdash;</td>
                {debt_waterfall.map((r) => (
                  <td
                    key={r.year}
                    className={`px-3 py-2 text-right font-semibold ${
                      r.ebitda_to_cash_interest !== null &&
                      r.ebitda_to_cash_interest < 2.0
                        ? 'text-rose-300'
                        : 'text-slate-200'
                    }`}
                  >
                    {formatMultiple(r.ebitda_to_cash_interest, 2)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 3: Sources & Uses (Year 0) */}
      {activeTab === 'sources_uses' && (
        <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-2">
          {/* Sources */}
          <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#090d16]">
            <div className="border-b border-slate-800 bg-[#141d2e] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
              Sources of Funds (Year 0)
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="px-4 py-2 text-left font-medium">Source</th>
                  <th className="px-4 py-2 text-right font-medium">Amount ($M)</th>
                  <th className="px-4 py-2 text-right font-medium">% of Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-200">
                    Senior Debt ({formatMultiple(inputs.senior_debt_multiple, 2)})
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.senior_debt, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-400">
                    {formatPercent(sources_and_uses.senior_debt / totalSources, 1)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-200">
                    Mezzanine Debt ({formatMultiple(inputs.mezzanine_debt_multiple, 2)})
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.mezzanine_debt, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-400">
                    {formatPercent(sources_and_uses.mezzanine_debt / totalSources, 1)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-emerald-300">
                    Sponsor Equity (Plug)
                  </td>
                  <td className="px-4 py-2.5 text-right text-emerald-300">
                    {formatCurrencyM(sources_and_uses.sponsor_equity, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-emerald-300/80">
                    {formatPercent(sources_and_uses.sponsor_equity / totalSources, 1)}
                  </td>
                </tr>
                <tr className="bg-[#141d2e]/70 font-semibold">
                  <td className="px-4 py-2.5 font-sans text-slate-100">
                    Total Sources
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.total_sources, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-200">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Uses */}
          <div className="overflow-hidden rounded-lg border border-slate-800 bg-[#090d16]">
            <div className="border-b border-slate-800 bg-[#141d2e] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              Uses of Funds (Year 0)
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="px-4 py-2 text-left font-medium">Use</th>
                  <th className="px-4 py-2 text-right font-medium">Amount ($M)</th>
                  <th className="px-4 py-2 text-right font-medium">% of Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-200">
                    Purchase Enterprise Value ({formatMultiple(inputs.entry_ev_ebitda_multiple, 2)})
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.purchase_enterprise_value, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-400">
                    {formatPercent(
                      sources_and_uses.purchase_enterprise_value / totalUses,
                      1
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-200">
                    Transaction Fees ({formatPercent(inputs.transaction_fees_pct, 2)} EV)
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.transaction_fees, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-400">
                    {formatPercent(sources_and_uses.transaction_fees / totalUses, 1)}
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 font-sans text-slate-200">
                    Financing Fees ({formatPercent(inputs.financing_fees_pct, 2)} Debt)
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.financing_fees, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-400">
                    {formatPercent(sources_and_uses.financing_fees / totalUses, 1)}
                  </td>
                </tr>
                <tr className="bg-[#141d2e]/70 font-semibold">
                  <td className="px-4 py-2.5 font-sans text-slate-100">Total Uses</td>
                  <td className="px-4 py-2.5 text-right text-slate-100">
                    {formatCurrencyM(sources_and_uses.total_uses, 2)}
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-200">100.0%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  )
}
