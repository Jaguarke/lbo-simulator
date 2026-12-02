import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { LBOResult } from '../types/lbo'
import {
  formatCurrencyM,
  formatMultiple,
  formatPercent,
} from '../utils/formatters'

interface ChartsGridProps {
  model: LBOResult
}

interface DarkTooltipPayloadItem {
  name?: string
  value?: number | [number, number]
  color?: string
  dataKey?: string
  payload?: Record<string, unknown>
}

interface CustomTooltipProps {
  active?: boolean
  payload?: DarkTooltipPayloadItem[]
  label?: string
}

function DebtTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-[#0b101b]/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-semibold text-slate-200">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => {
          const val = typeof entry.value === 'number' ? entry.value : null
          const isLeverage = entry.dataKey === 'leverageRatio'
          return (
            <div
              key={entry.dataKey ?? entry.name}
              className="flex items-center justify-between gap-4 font-mono tabular-nums"
            >
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}
              </span>
              <span className="font-semibold text-slate-100">
                {isLeverage ? formatMultiple(val, 2) : formatCurrencyM(val, 1)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function BridgeTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload as
    | {
        name: string
        delta: number
        pctOfGain: number | null
      }
    | undefined
  if (!row) return null

  return (
    <div className="rounded-lg border border-slate-700 bg-[#0b101b]/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1 font-semibold text-slate-200">{row.name}</div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-slate-400">Impact ($M):</span>
        <span
          className={`font-semibold ${
            row.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'
          }`}
        >
          {formatCurrencyM(row.delta, 1, true)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 font-mono tabular-nums">
        <span className="text-slate-400">% of Equity Gain:</span>
        <span className="font-semibold text-slate-100">
          {row.pctOfGain !== null ? formatPercent(row.pctOfGain, 1) : 'N/A'}
        </span>
      </div>
    </div>
  )
}

function CashFlowTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-[#0b101b]/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <div className="mb-1.5 font-semibold text-slate-200">{label}</div>
      <div className="space-y-1">
        {payload.map((entry) => {
          const val = typeof entry.value === 'number' ? entry.value : null
          return (
            <div
              key={entry.dataKey ?? entry.name}
              className="flex items-center justify-between gap-4 font-mono tabular-nums"
            >
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}
              </span>
              <span className="font-semibold text-slate-100">
                {formatCurrencyM(val, 1)}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ChartsGrid({ model }: ChartsGridProps) {
  const { sources_and_uses, operating_schedule, debt_waterfall, returns, value_creation_bridge } =
    model

  const exitYear = returns.exit_year
  const activeOps = operating_schedule.slice(0, exitYear)
  const activeDebt = debt_waterfall.slice(0, exitYear)

  // 1. Debt Waterfall & Leverage data
  const hasRevolver = activeDebt.some((d) => d.revolver_ending > 1e-6)
  const debtChartData = [
    {
      period: 'Entry (Y0)',
      seniorDebt: Number(sources_and_uses.senior_debt.toFixed(2)),
      mezzanineDebt: Number(sources_and_uses.mezzanine_debt.toFixed(2)),
      revolverDebt: 0,
      cashBalance: Number(sources_and_uses.entry_cash.toFixed(2)),
      leverageRatio: Number(sources_and_uses.entry_leverage_multiple.toFixed(2)),
    },
    ...activeDebt.map((d) => ({
      period: `Y${d.year}`,
      seniorDebt: Number(d.senior_ending.toFixed(2)),
      mezzanineDebt: Number(d.mezzanine_ending.toFixed(2)),
      revolverDebt: Number(d.revolver_ending.toFixed(2)),
      cashBalance: Number(d.cash_ending.toFixed(2)),
      leverageRatio:
        d.net_debt_to_ebitda !== null
          ? Number(d.net_debt_to_ebitda.toFixed(2))
          : null,
    })),
  ]

  // 2. Value Creation Bridge Waterfall data
  const totalGain = value_creation_bridge.total_sponsor_equity_gain
  const denom = Math.abs(totalGain) > 1e-6 ? totalGain : null

  const rawSteps: { name: string; delta: number; color: string }[] = [
    {
      name: 'EBITDA Growth',
      delta: value_creation_bridge.ebitda_growth_effect,
      color: '#34d399',
    },
    {
      name: 'Multiple Exp.',
      delta: value_creation_bridge.multiple_expansion_effect,
      color: '#38bdf8',
    },
    {
      name: 'Deleveraging',
      delta: value_creation_bridge.deleveraging_cash_effect,
      color: '#818cf8',
    },
  ]
  if (Math.abs(value_creation_bridge.fees_and_expenses_drag) > 1e-6) {
    rawSteps.push({
      name: 'Entry Fees',
      delta: value_creation_bridge.fees_and_expenses_drag,
      color: '#fb7185',
    })
  }

  let running = 0
  const bridgeChartData = rawSteps.map((step) => {
    const start = running
    const end = running + step.delta
    running = end
    const low = Math.min(start, end)
    const high = Math.max(start, end)
    return {
      name: step.name,
      delta: Number(step.delta.toFixed(2)),
      range: [Number(low.toFixed(2)), Number(high.toFixed(2))] as [number, number],
      color: step.delta < 0 && step.name !== 'Entry Fees' ? '#fb7185' : step.color,
      pctOfGain: denom !== null ? step.delta / denom : null,
    }
  })

  bridgeChartData.push({
    name: 'Equity Gain',
    delta: Number(totalGain.toFixed(2)),
    range: [
      Number(Math.min(0, totalGain).toFixed(2)),
      Number(Math.max(0, totalGain).toFixed(2)),
    ],
    color: totalGain >= 0 ? '#22c55e' : '#ef4444',
    pctOfGain: denom !== null ? 1.0 : null,
  })

  // 3. Operating Cash Flow & Debt Service data
  const cashFlowChartData = activeOps.map((op) => {
    const debtService = op.total_cash_interest + op.mandatory_senior_amortization
    return {
      period: `Y${op.year}`,
      ebitda: Number(op.ebitda.toFixed(2)),
      leveredFcf: Number(op.levered_fcf_before_sweep.toFixed(2)),
      debtService: Number(debtService.toFixed(2)),
      cfads: Number(op.cash_flow_before_debt_service.toFixed(2)),
    }
  })

  return (
    <section
      aria-label="Core Financial Charts"
      className="grid grid-cols-1 gap-4 xl:grid-cols-2"
    >
      {/* Chart 1: Debt Waterfall & Leverage */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0f1623] p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Debt Waterfall &amp; Cash Accumulation
            </h2>
            <p className="text-[11px] text-slate-400">
              Ending Debt Tranches ($M) vs. Net Debt / EBITDA Leverage (x)
            </p>
          </div>
          <span className="rounded border border-slate-700 bg-[#090d16] px-2 py-0.5 font-mono text-[10px] text-slate-300">
            Y0–Y{exitYear}
          </span>
        </div>

        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={debtChartData}
              margin={{ top: 8, right: 6, left: -4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="period"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: '#334155' }}
                tickLine={false}
              />
              <YAxis
                yAxisId="left"
                width={54}
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${v}M`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                width={46}
                tick={{ fill: '#fbbf24', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `${v.toFixed(1)}x`}
              />
              <Tooltip content={<DebtTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                iconType="circle"
              />
              <Bar
                yAxisId="left"
                dataKey="seniorDebt"
                name="Senior Debt"
                stackId="debt"
                fill="#38bdf8"
                radius={[0, 0, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                yAxisId="left"
                dataKey="mezzanineDebt"
                name="Mezzanine (incl. PIK)"
                stackId="debt"
                fill="#818cf8"
                radius={hasRevolver ? [0, 0, 0, 0] : [3, 3, 0, 0]}
                isAnimationActive={false}
              />
              {hasRevolver && (
                <Bar
                  yAxisId="left"
                  dataKey="revolverDebt"
                  name="Revolver Draw"
                  stackId="debt"
                  fill="#fb7185"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              )}
              <Bar
                yAxisId="left"
                dataKey="cashBalance"
                name="Ending Cash"
                fill="#34d399"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="leverageRatio"
                name="Net Debt / EBITDA"
                stroke="#fbbf24"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#fbbf24', stroke: '#0f1623', strokeWidth: 1.5 }}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 2: Value Creation Bridge */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0f1623] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Sponsor Value Creation Bridge
            </h2>
            <p className="text-[11px] text-slate-400">
              Equity Gain Decomposition ($M &amp; % Contribution)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {bridgeChartData.slice(0, 3).map((item) => (
              <span
                key={item.name}
                className="rounded border border-slate-700/80 bg-[#090d16] px-1.5 py-0.5 font-mono text-[10px] text-slate-300 tabular-nums"
              >
                {item.name.split(' ')[0]}:{' '}
                <span className="text-slate-100">
                  {totalGain > 1e-6 && item.pctOfGain !== null
                    ? formatPercent(item.pctOfGain, 0)
                    : formatCurrencyM(item.delta, 1, true)}
                </span>
              </span>
            ))}
          </div>
        </div>

        <div className="h-[280px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={bridgeChartData}
              margin={{ top: 14, right: 12, left: -8, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="name"
                interval={0}
                tick={{ fill: '#94a3b8', fontSize: 10 }}
                axisLine={{ stroke: '#334155' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${v}M`}
              />
              <ReferenceLine y={0} stroke="#475569" />
              <Tooltip content={<BridgeTooltip />} />
              <Bar
                dataKey="range"
                name="Equity Bridge"
                radius={[4, 4, 4, 4]}
                isAnimationActive={false}
              >
                {bridgeChartData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Chart 3: Operating Cash Flow & Debt Service */}
      <div className="rounded-lg border border-slate-800/90 bg-[#0f1623] p-4 xl:col-span-2">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Operating Cash Flow &amp; Debt Service Coverage
            </h2>
            <p className="text-[11px] text-slate-400">
              Annual EBITDA, Levered Free Cash Flow (Pre-Sweep), and Total Debt Service (Cash Interest + Mandatory Amort)
            </p>
          </div>
          <span className="rounded border border-slate-700 bg-[#090d16] px-2 py-0.5 font-mono text-[10px] text-slate-300">
            Years 1–{exitYear}
          </span>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={cashFlowChartData}
              margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
              <XAxis
                dataKey="period"
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={{ stroke: '#334155' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: '#94a3b8', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => `$${v}M`}
              />
              <ReferenceLine y={0} stroke="#475569" />
              <Tooltip content={<CashFlowTooltip />} />
              <Legend
                wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                iconType="circle"
              />
              <Bar
                dataKey="ebitda"
                name="EBITDA"
                fill="#38bdf8"
                radius={[3, 3, 0, 0]}
                barSize={26}
                isAnimationActive={false}
              />
              <Bar
                dataKey="debtService"
                name="Total Debt Service"
                fill="#fb7185"
                radius={[3, 3, 0, 0]}
                barSize={26}
                isAnimationActive={false}
              />
              <Bar
                dataKey="leveredFcf"
                name="Levered FCF (Pre-Sweep)"
                fill="#34d399"
                radius={[3, 3, 0, 0]}
                barSize={26}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="cfads"
                name="CF Before Debt Service"
                stroke="#a78bfa"
                strokeWidth={2}
                dot={{ r: 3.5, fill: '#a78bfa' }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}
