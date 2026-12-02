import { useState } from 'react'
import { Grid } from 'lucide-react'
import type { SensitivityMatrix } from '../types/lbo'
import { formatMultiple, formatPercent } from '../utils/formatters'

interface SensitivityHeatmapProps {
  sensitivity: SensitivityMatrix
  exitYear: number
}

export function SensitivityHeatmap({
  sensitivity,
  exitYear,
}: SensitivityHeatmapProps) {
  const [metric, setMetric] = useState<'irr' | 'moic'>('irr')

  const getCellStyle = (
    irrVal: number | null,
    moicVal: number,
    isBaseCell: boolean
  ): string => {
    const baseBorder = isBaseCell
      ? 'ring-2 ring-sky-400 font-bold shadow-inner'
      : 'border border-slate-800/80'

    if (metric === 'irr') {
      if (irrVal === null || irrVal < 0.15) {
        return `bg-rose-500/20 text-rose-200 ${baseBorder}`
      }
      if (irrVal >= 0.25) {
        return `bg-emerald-500/30 text-emerald-100 ${baseBorder}`
      }
      if (irrVal >= 0.2) {
        return `bg-emerald-500/18 text-emerald-200 ${baseBorder}`
      }
      return `bg-slate-800/70 text-slate-200 ${baseBorder}`
    }

    // MOIC mode
    if (moicVal < 2.0) {
      return `bg-rose-500/20 text-rose-200 ${baseBorder}`
    }
    if (moicVal >= 3.0) {
      return `bg-emerald-500/30 text-emerald-100 ${baseBorder}`
    }
    if (moicVal >= 2.5) {
      return `bg-emerald-500/18 text-emerald-200 ${baseBorder}`
    }
    return `bg-slate-800/70 text-slate-200 ${baseBorder}`
  }

  return (
    <section
      aria-label="Sensitivity Matrix"
      className="rounded-lg border border-slate-800/90 bg-[#0f1623] p-4"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Grid className="h-4 w-4 text-sky-400" />
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              5&times;5 Returns Sensitivity Matrix
            </h2>
            <p className="text-[11px] text-slate-400">
              Year {exitYear} Exit EBITDA Margin (Rows) vs. Exit EV/EBITDA Multiple (Columns)
            </p>
          </div>
        </div>

        {/* IRR / MOIC Toggle */}
        <div className="flex items-center gap-3">
          <div className="hidden items-center gap-2 text-[10px] text-slate-400 sm:flex">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/30 border border-emerald-500/50" />
              {metric === 'irr' ? '>= 20% IRR' : '>= 2.5x MOIC'}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-800 border border-slate-700" />
              Mid-Tier
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/25 border border-rose-500/50" />
              {metric === 'irr' ? '< 15% IRR' : '< 2.0x MOIC'}
            </span>
          </div>

          <div className="inline-flex rounded-md border border-slate-700/80 bg-[#090d16] p-0.5">
            <button
              type="button"
              onClick={() => setMetric('irr')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                metric === 'irr'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              IRR (%)
            </button>
            <button
              type="button"
              onClick={() => setMetric('moic')}
              className={`rounded px-2.5 py-1 text-xs font-medium transition ${
                metric === 'moic'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              MOIC (x)
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[540px] border-separate border-spacing-1 text-xs">
          <thead>
            <tr>
              <th className="rounded bg-[#090d16] px-3 py-2 text-left text-[11px] font-semibold text-slate-400">
                Y{exitYear} Margin \ Exit Mult.
              </th>
              {sensitivity.exit_multiples.map((mult, mIdx) => (
                <th
                  key={mult}
                  className={`rounded px-3 py-2 text-center font-mono text-xs font-semibold tabular-nums ${
                    mIdx === 2
                      ? 'bg-sky-500/10 text-sky-300 border border-sky-500/30'
                      : 'bg-[#090d16] text-slate-300'
                  }`}
                >
                  {formatMultiple(mult, 1)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sensitivity.ebitda_margins.map((margin, marginIdx) => (
              <tr key={margin}>
                <th
                  className={`rounded px-3 py-2 text-left font-mono text-xs font-semibold tabular-nums ${
                    marginIdx === 2
                      ? 'bg-sky-500/10 text-sky-300 border border-sky-500/30'
                      : 'bg-[#090d16] text-slate-300'
                  }`}
                >
                  {formatPercent(margin, 1)}
                </th>
                {sensitivity.exit_multiples.map((mult, multIdx) => {
                  const irrVal = sensitivity.irr_matrix[multIdx]?.[marginIdx] ?? null
                  const moicVal = sensitivity.moic_matrix[multIdx]?.[marginIdx] ?? 0
                  const isBase = multIdx === 2 && marginIdx === 2

                  return (
                    <td
                      key={`${margin}-${mult}`}
                      title={`Exit Multiple: ${formatMultiple(mult, 1)} | Y${exitYear} Margin: ${formatPercent(margin, 1)} | IRR: ${formatPercent(irrVal, 1)} | MOIC: ${formatMultiple(moicVal, 2)}`}
                      className={`rounded px-3 py-2.5 text-center font-mono text-xs tabular-nums transition ${getCellStyle(
                        irrVal,
                        moicVal,
                        isBase
                      )}`}
                    >
                      <div className="flex items-center justify-center gap-1">
                        <span>
                          {metric === 'irr'
                            ? formatPercent(irrVal, 1)
                            : formatMultiple(moicVal, 2)}
                        </span>
                        {isBase && (
                          <span className="rounded bg-sky-500/30 px-1 py-0.2 text-[9px] font-semibold uppercase text-sky-200">
                            Base
                          </span>
                        )}
                      </div>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
