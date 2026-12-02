import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react'
import type { RiskFlag } from '../types/lbo'

interface RiskAlertsStripProps {
  flags: RiskFlag[]
}

export function RiskAlertsStrip({ flags }: RiskAlertsStripProps) {
  if (!flags.length) return null

  return (
    <section
      aria-label="Automated Deal Screening Alerts"
      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800/90 bg-[#0f1623] px-3.5 py-2.5"
    >
      <span className="mr-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Screening Signals:
      </span>

      {flags.map((flag) => {
        const badgeStyle =
          flag.severity === 'pass'
            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
            : flag.severity === 'warning'
              ? 'border-amber-500/40 bg-amber-500/12 text-amber-300'
              : 'border-rose-500/45 bg-rose-500/15 text-rose-300'

        const Icon =
          flag.severity === 'pass'
            ? CheckCircle2
            : flag.severity === 'warning'
              ? AlertTriangle
              : ShieldAlert

        return (
          <div
            key={flag.id}
            title={flag.message}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums ${badgeStyle}`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{flag.title}</span>
          </div>
        )
      })}
    </section>
  )
}
