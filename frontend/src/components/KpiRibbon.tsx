import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import type { LBOResult } from '../types/lbo'
import {
  formatCurrencyM,
  formatMultiple,
  formatPercent,
} from '../utils/formatters'

interface KpiRibbonProps {
  model: LBOResult
}

export function KpiRibbon({ model }: KpiRibbonProps) {
  const { returns, sources_and_uses, debt_waterfall } = model
  const activeDebtRows = debt_waterfall.slice(0, returns.exit_year)

  const entryLeverage = sources_and_uses.entry_leverage_multiple
  const exitLeverage = activeDebtRows[activeDebtRows.length - 1]?.net_debt_to_ebitda
  const netDebtPaidDown = sources_and_uses.entry_net_debt - returns.exit_net_debt

  const coverages = activeDebtRows
    .map((r) => r.ebitda_to_cash_interest)
    .filter((v): v is number => v !== null && !Number.isNaN(v))
  const minCoverage = coverages.length > 0 ? Math.min(...coverages) : null
  const lowCoverageWarning = minCoverage !== null && minCoverage < 2.0

  // IRR color coding: Emerald >= 20%, Amber 15-19.9%, Rose < 15%
  const irr = returns.irr
  let irrBadgeClass = 'border-rose-500/40 bg-rose-500/15 text-rose-300'
  let irrValueClass = 'text-rose-400'
  let irrLabel = '< 15% Hurdle'
  if (irr !== null && irr >= 0.2) {
    irrBadgeClass = 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
    irrValueClass = 'text-emerald-400'
    irrLabel = '20%+ Hurdle'
  } else if (irr !== null && irr >= 0.15) {
    irrBadgeClass = 'border-amber-500/40 bg-amber-500/15 text-amber-300'
    irrValueClass = 'text-amber-300'
    irrLabel = '15–19.9%'
  }

  return (
    <section
      aria-label="Executive KPI Ribbon"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
    >
      {/* 1. Sponsor IRR */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0f1623] p-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Sponsor IRR (Y{returns.exit_year})
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span
            className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${irrValueClass}`}
          >
            {formatPercent(irr, 1)}
          </span>
          <span
            className={`shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold ${irrBadgeClass}`}
          >
            {irrLabel}
          </span>
        </div>
        <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
          Exit Equity: {formatCurrencyM(returns.exit_equity_proceeds, 1)}
        </div>
      </div>

      {/* 2. Sponsor MOIC */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0f1623] p-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Sponsor MOIC
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-2">
          <span className="font-mono text-2xl font-bold tracking-tight text-slate-100 tabular-nums">
            {formatMultiple(returns.moic, 2)}
          </span>
          <span className="shrink-0 whitespace-nowrap text-[10px] font-medium text-slate-500">
            Equity Mult.
          </span>
        </div>
        <div
          className={`mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
            returns.sponsor_equity_gain >= 0
              ? 'text-emerald-400'
              : 'text-rose-400'
          }`}
        >
          Equity Gain: {formatCurrencyM(returns.sponsor_equity_gain, 1, true)}
        </div>
      </div>

      {/* 3. Entry vs Exit EV */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0f1623] p-3.5">
        <div className="flex items-center justify-between gap-1">
          <span className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Entry &rarr; Exit EV
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-sky-400 tabular-nums">
            {formatMultiple(model.inputs.entry_ev_ebitda_multiple, 1)} &rarr;{' '}
            {formatMultiple(returns.exit_multiple, 1)}
          </span>
        </div>
        <div className="mt-1.5 font-mono text-[15px] font-bold leading-snug tracking-tight text-slate-100 tabular-nums 2xl:text-lg">
          {formatCurrencyM(sources_and_uses.purchase_enterprise_value, 1)} &rarr;{' '}
          {formatCurrencyM(returns.exit_enterprise_value, 1)}
        </div>
        <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
          Sponsor Check: {formatCurrencyM(sources_and_uses.sponsor_equity, 1)}
        </div>
      </div>

      {/* 4. Deleveraging */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0f1623] p-3.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Deleveraging
          </span>
          <span className="shrink-0 whitespace-nowrap text-[10px] text-slate-500">
            ND / EBITDA
          </span>
        </div>
        <div className="mt-1.5 font-mono text-xl font-bold tracking-tight text-slate-100 tabular-nums">
          {formatMultiple(entryLeverage, 1)} &rarr;{' '}
          {formatMultiple(exitLeverage, 1)}
        </div>
        <div
          className={`mt-1.5 font-mono text-[11px] tabular-nums ${
            netDebtPaidDown >= 0 ? 'text-sky-300' : 'text-rose-400'
          }`}
        >
          {netDebtPaidDown >= 0
            ? `Net Debt Reduced: ${formatCurrencyM(netDebtPaidDown, 1)}`
            : `Net Debt Added: ${formatCurrencyM(-netDebtPaidDown, 1)}`}
        </div>
      </div>

      {/* 5. Minimum Interest Coverage */}
      <div className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#0f1623] p-3.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Min Interest Cov.
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div
            className={`flex items-center gap-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
              lowCoverageWarning ? 'text-rose-400' : 'text-slate-100'
            }`}
          >
            <span>{formatMultiple(minCoverage, 2)}</span>
            {lowCoverageWarning && (
              <ShieldAlert className="h-4 w-4 text-rose-400" />
            )}
          </div>
          {lowCoverageWarning ? (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
              <AlertTriangle className="h-3 w-3" />
              &lt; 2.0x Risk
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Healthy
            </span>
          )}
        </div>
        <div className="mt-1.5 text-[11px] text-slate-400">
          Lowest EBITDA / Cash Int.
        </div>
      </div>
    </section>
  )
}
