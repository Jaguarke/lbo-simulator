import { useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  DollarSign,
  Landmark,
  BarChart3,
  Target,
} from 'lucide-react'
import type { ExitYear, LBOInputs } from '../types/lbo'

interface AssumptionsSidebarProps {
  inputs: LBOInputs
  onChange: (updated: LBOInputs) => void
  isOpen: boolean
}

interface SliderInputRowProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  unit: '$M' | 'x' | '%'
  isPercentDecimal?: boolean
  decimals?: number
  onCommit: (nextValue: number) => void
}

function SliderInputRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  isPercentDecimal = false,
  decimals = 1,
  onCommit,
}: SliderInputRowProps) {
  const displayValue = isPercentDecimal ? value * 100 : value
  const displayMin = isPercentDecimal ? min * 100 : min
  const displayMax = isPercentDecimal ? max * 100 : max
  const displayStep = isPercentDecimal ? step * 100 : step

  const handleNumberChange = (raw: string) => {
    const parsed = parseFloat(raw)
    if (Number.isNaN(parsed)) return
    const next = isPercentDecimal ? parsed / 100 : parsed
    onCommit(next)
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-[11px] font-medium text-slate-300">{label}</label>
        <div className="flex items-center rounded border border-slate-700/80 bg-[#090d16] px-1.5 py-0.5 focus-within:border-sky-500">
          {unit === '$M' && (
            <span className="mr-0.5 text-[11px] text-slate-500">$</span>
          )}
          <input
            type="number"
            aria-label={label}
            value={Number(displayValue.toFixed(decimals))}
            step={displayStep}
            min={displayMin}
            max={displayMax}
            onChange={(e) => handleNumberChange(e.target.value)}
            className="w-14 bg-transparent text-right font-mono text-xs text-slate-100 tabular-nums focus:outline-none"
          />
          <span className="ml-0.5 text-[11px] text-slate-500">
            {unit === '$M' ? 'M' : unit}
          </span>
        </div>
      </div>
      <input
        type="range"
        aria-label={`${label} slider`}
        min={min}
        max={max}
        step={step}
        value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onCommit(parseFloat(e.target.value))}
        className="pe-slider w-full"
      />
    </div>
  )
}

interface AccordionSectionProps {
  title: string
  icon: React.ReactNode
  defaultOpen?: boolean
  children: React.ReactNode
}

function AccordionSection({
  title,
  icon,
  defaultOpen = true,
  children,
}: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen)

  return (
    <div className="border-b border-slate-800/80">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-slate-800/40"
      >
        <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-200">
          <span className="text-sky-400">{icon}</span>
          {title}
        </span>
        {open ? (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-400" />
        )}
      </button>
      {open && <div className="space-y-3.5 px-4 pb-4 pt-1">{children}</div>}
    </div>
  )
}

export function AssumptionsSidebar({
  inputs,
  onChange,
  isOpen,
}: AssumptionsSidebarProps) {
  if (!isOpen) return null

  const updateField = <K extends keyof LBOInputs>(key: K, val: LBOInputs[K]) => {
    onChange({ ...inputs, [key]: val })
  }

  const avgGrowth =
    inputs.revenue_growth_rates.reduce((sum, v) => sum + v, 0) / 5
  const avgMargin = inputs.ebitda_margins.reduce((sum, v) => sum + v, 0) / 5

  const applyUniformGrowth = (val: number) => {
    updateField('revenue_growth_rates', [val, val, val, val, val])
  }

  const applyUniformMargin = (val: number) => {
    updateField('ebitda_margins', [val, val, val, val, val])
  }

  const updateYearGrowth = (idx: number, pctVal: number) => {
    const next = [...inputs.revenue_growth_rates] as [
      number,
      number,
      number,
      number,
      number,
    ]
    next[idx] = pctVal / 100
    updateField('revenue_growth_rates', next)
  }

  const updateYearMargin = (idx: number, pctVal: number) => {
    const next = [...inputs.ebitda_margins] as [
      number,
      number,
      number,
      number,
      number,
    ]
    next[idx] = pctVal / 100
    updateField('ebitda_margins', next)
  }

  return (
    <aside className="w-full shrink-0 border-b border-slate-800/90 bg-[#0f1623] lg:h-full lg:w-[340px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Deal Assumptions
          </span>
        </div>
        <span className="text-[10px] text-slate-500">Live 200ms Debounce</span>
      </div>

      {/* 1. Entry Valuation */}
      <AccordionSection
        title="Entry Valuation"
        icon={<DollarSign className="h-3.5 w-3.5" />}
        defaultOpen={true}
      >
        <SliderInputRow
          label="LTM Revenue"
          value={inputs.ltm_revenue}
          min={20}
          max={500}
          step={5}
          unit="$M"
          onCommit={(v) => updateField('ltm_revenue', Math.max(1, v))}
        />
        <SliderInputRow
          label="LTM EBITDA"
          value={inputs.ltm_ebitda}
          min={5}
          max={150}
          step={1}
          unit="$M"
          onCommit={(v) => updateField('ltm_ebitda', Math.max(1, v))}
        />
        <SliderInputRow
          label="Entry EV / EBITDA"
          value={inputs.entry_ev_ebitda_multiple}
          min={5.0}
          max={18.0}
          step={0.25}
          unit="x"
          decimals={2}
          onCommit={(v) =>
            updateField('entry_ev_ebitda_multiple', Math.max(0.5, v))
          }
        />
        <SliderInputRow
          label="Transaction Fees"
          value={inputs.transaction_fees_pct}
          min={0.0}
          max={0.05}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField('transaction_fees_pct', Math.min(0.25, Math.max(0, v)))
          }
        />
        <SliderInputRow
          label="Financing Fees"
          value={inputs.financing_fees_pct}
          min={0.0}
          max={0.05}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField('financing_fees_pct', Math.min(0.25, Math.max(0, v)))
          }
        />
      </AccordionSection>

      {/* 2. Debt Structure */}
      <AccordionSection
        title="Debt Structure"
        icon={<Landmark className="h-3.5 w-3.5" />}
        defaultOpen={true}
      >
        <SliderInputRow
          label="Senior Debt Multiple"
          value={inputs.senior_debt_multiple}
          min={0.0}
          max={6.5}
          step={0.25}
          unit="x"
          decimals={2}
          onCommit={(v) =>
            updateField('senior_debt_multiple', Math.max(0, v))
          }
        />
        <SliderInputRow
          label="Senior Interest Rate"
          value={inputs.senior_interest_rate}
          min={0.02}
          max={0.14}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField('senior_interest_rate', Math.min(1, Math.max(0, v)))
          }
        />
        <SliderInputRow
          label="Mandatory Amortization"
          value={inputs.senior_mandatory_amortization_pct}
          min={0.0}
          max={0.2}
          step={0.01}
          unit="%"
          isPercentDecimal
          onCommit={(v) =>
            updateField(
              'senior_mandatory_amortization_pct',
              Math.min(1, Math.max(0, v))
            )
          }
        />
        <SliderInputRow
          label="Senior Cash Sweep"
          value={inputs.senior_cash_sweep_pct}
          min={0.0}
          max={1.0}
          step={0.05}
          unit="%"
          isPercentDecimal
          decimals={0}
          onCommit={(v) =>
            updateField('senior_cash_sweep_pct', Math.min(1, Math.max(0, v)))
          }
        />
        <div className="border-t border-slate-800/70 pt-2.5" />
        <SliderInputRow
          label="Mezzanine Debt Multiple"
          value={inputs.mezzanine_debt_multiple}
          min={0.0}
          max={4.0}
          step={0.25}
          unit="x"
          decimals={2}
          onCommit={(v) =>
            updateField('mezzanine_debt_multiple', Math.max(0, v))
          }
        />
        <SliderInputRow
          label="Mezzanine Cash Rate"
          value={inputs.mezzanine_cash_interest_rate}
          min={0.0}
          max={0.16}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField(
              'mezzanine_cash_interest_rate',
              Math.min(1, Math.max(0, v))
            )
          }
        />
        <SliderInputRow
          label="Mezzanine PIK Rate"
          value={inputs.mezzanine_pik_interest_rate}
          min={0.0}
          max={0.12}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField(
              'mezzanine_pik_interest_rate',
              Math.min(1, Math.max(0, v))
            )
          }
        />
      </AccordionSection>

      {/* 3. Operating Projections (Years 1-5) */}
      <AccordionSection
        title="Operating Projections (Y1–Y5)"
        icon={<BarChart3 className="h-3.5 w-3.5" />}
        defaultOpen={false}
      >
        {/* Revenue Growth: Uniform + Per-Year */}
        <div className="space-y-2 rounded-md border border-slate-800 bg-[#090d16]/70 p-2.5">
          <SliderInputRow
            label="Revenue Growth (Apply All)"
            value={avgGrowth}
            min={-0.15}
            max={0.25}
            step={0.005}
            unit="%"
            isPercentDecimal
            decimals={1}
            onCommit={applyUniformGrowth}
          />
          <div className="grid grid-cols-5 gap-1 pt-1">
            {inputs.revenue_growth_rates.map((g, idx) => (
              <div key={idx} className="text-center">
                <span className="block text-[10px] text-slate-500">
                  Y{idx + 1}
                </span>
                <input
                  type="number"
                  aria-label={`Year ${idx + 1} Revenue Growth %`}
                  step={0.5}
                  value={Number((g * 100).toFixed(1))}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value)
                    if (!Number.isNaN(parsed)) updateYearGrowth(idx, parsed)
                  }}
                  className="w-full rounded border border-slate-700/80 bg-[#0f1623] px-1 py-0.5 text-center font-mono text-[11px] text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* EBITDA Margin: Uniform + Per-Year */}
        <div className="space-y-2 rounded-md border border-slate-800 bg-[#090d16]/70 p-2.5">
          <SliderInputRow
            label="EBITDA Margin (Apply All)"
            value={avgMargin}
            min={0.0}
            max={0.5}
            step={0.005}
            unit="%"
            isPercentDecimal
            decimals={1}
            onCommit={applyUniformMargin}
          />
          <div className="grid grid-cols-5 gap-1 pt-1">
            {inputs.ebitda_margins.map((m, idx) => (
              <div key={idx} className="text-center">
                <span className="block text-[10px] text-slate-500">
                  Y{idx + 1}
                </span>
                <input
                  type="number"
                  aria-label={`Year ${idx + 1} EBITDA Margin %`}
                  step={0.5}
                  value={Number((m * 100).toFixed(1))}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value)
                    if (!Number.isNaN(parsed)) updateYearMargin(idx, parsed)
                  }}
                  className="w-full rounded border border-slate-700/80 bg-[#0f1623] px-1 py-0.5 text-center font-mono text-[11px] text-slate-100 tabular-nums focus:border-sky-500 focus:outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        <SliderInputRow
          label="D&A (% Revenue)"
          value={inputs.da_pct_of_revenue}
          min={0.0}
          max={0.15}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField('da_pct_of_revenue', Math.min(1, Math.max(0, v)))
          }
        />
        <SliderInputRow
          label="CapEx (% Revenue)"
          value={inputs.capex_pct_of_revenue}
          min={0.0}
          max={0.15}
          step={0.0025}
          unit="%"
          isPercentDecimal
          decimals={2}
          onCommit={(v) =>
            updateField('capex_pct_of_revenue', Math.min(1, Math.max(0, v)))
          }
        />
        <SliderInputRow
          label="NWC (% Revenue)"
          value={inputs.nwc_pct_of_revenue}
          min={-0.1}
          max={0.35}
          step={0.005}
          unit="%"
          isPercentDecimal
          decimals={1}
          onCommit={(v) =>
            updateField('nwc_pct_of_revenue', Math.min(1, Math.max(-1, v)))
          }
        />
        <SliderInputRow
          label="Corporate Tax Rate"
          value={inputs.tax_rate}
          min={0.0}
          max={0.45}
          step={0.01}
          unit="%"
          isPercentDecimal
          decimals={1}
          onCommit={(v) =>
            updateField('tax_rate', Math.min(1, Math.max(0, v)))
          }
        />
      </AccordionSection>

      {/* 4. Exit Assumptions */}
      <AccordionSection
        title="Exit Assumptions"
        icon={<Target className="h-3.5 w-3.5" />}
        defaultOpen={true}
      >
        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-slate-300">
            Exit Year
          </label>
          <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-800 bg-[#090d16] p-1">
            {([3, 4, 5] as ExitYear[]).map((yr) => {
              const active = inputs.exit_year === yr
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => updateField('exit_year', yr)}
                  className={`rounded py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Year {yr}
                </button>
              )
            })}
          </div>
        </div>

        <SliderInputRow
          label="Exit EV / EBITDA"
          value={inputs.exit_ev_ebitda_multiple}
          min={4.0}
          max={20.0}
          step={0.25}
          unit="x"
          decimals={2}
          onCommit={(v) =>
            updateField('exit_ev_ebitda_multiple', Math.max(0.5, v))
          }
        />

        <label className="flex cursor-pointer items-center justify-between gap-2 pt-1 text-[11px] text-slate-300">
          <span>Avg. Debt Interest Solver</span>
          <input
            type="checkbox"
            checked={inputs.use_average_debt_for_interest}
            onChange={(e) =>
              updateField('use_average_debt_for_interest', e.target.checked)
            }
            className="h-3.5 w-3.5 rounded border-slate-600 bg-[#090d16] text-sky-500 focus:ring-sky-500"
          />
        </label>
      </AccordionSection>
    </aside>
  )
}
