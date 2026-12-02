import { useEffect, useState } from 'react'
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  Loader2,
  Printer,
  X,
} from 'lucide-react'
import { generateICMemo } from '../api/lboClient'
import type {
  DealMetadata,
  GenerateMemoResponse,
  LBOInputs,
} from '../types/lbo'
import {
  formatCurrencyM,
  formatMultiple,
  formatPercent,
} from '../utils/formatters'

interface ICMemoModalProps {
  isOpen: boolean
  onClose: () => void
  inputs: LBOInputs
  metadata: DealMetadata
  onChangeNotes: (notes: string) => void
}

export function ICMemoModal({
  isOpen,
  onClose,
  inputs,
  metadata,
  onChangeNotes,
}: ICMemoModalProps) {
  const [memo, setMemo] = useState<GenerateMemoResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    const controller = new AbortController()
    const timer = window.setTimeout(
      () => {
        setIsLoading(true)
        setError(null)
        void generateICMemo({ inputs, metadata }, controller.signal)
          .then((res) => {
            setMemo(res)
          })
          .catch((err) => {
            if ((err as { name?: string }).name === 'AbortError') return
            setError(
              err instanceof Error ? err.message : 'Failed to generate IC Memo'
            )
          })
          .finally(() => {
            if (!controller.signal.aborted) setIsLoading(false)
          })
      },
      memo ? 250 : 0
    )

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, inputs, metadata.company_name, metadata.ticker_or_source, metadata.analyst_notes])

  if (!isOpen) return null

  const handleCopyMarkdown = async () => {
    if (!memo) return
    try {
      await navigator.clipboard.writeText(memo.markdown)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Clipboard copy failed; please use Download .md instead.')
    }
  }

  const handleDownloadMarkdown = () => {
    if (!memo) return
    const safeName = metadata.company_name
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    const blob = new Blob([memo.markdown], {
      type: 'text/markdown;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `IC_Memo_${safeName || 'Target'}.md`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const verdictBadgeClass = (verdict: GenerateMemoResponse['verdict']) => {
    if (verdict === 'Proceed to Diligence') {
      return 'border-emerald-600/30 bg-emerald-50 text-emerald-800'
    }
    if (verdict === 'Marginal — Requires Operational Upside') {
      return 'border-amber-600/30 bg-amber-50 text-amber-800'
    }
    return 'border-rose-600/30 bg-rose-50 text-rose-800'
  }

  return (
    <div
      className="print-modal-root fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Investment Committee Screening Memo"
    >
      <div className="print-modal-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-[#0f1623] shadow-2xl">
        {/* Toolbar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0b101b] px-5 py-3">
          <div className="flex items-center gap-2.5">
            <FileText className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                1-Page Investment Committee Screening Memo
              </h2>
              <p className="text-[11px] text-slate-400">
                Live model synthesis &bull; Export as Markdown or print-ready PDF
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              disabled={!memo}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141d2e] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 disabled:opacity-50"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadMarkdown}
              disabled={!memo}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141d2e] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download .md</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={!memo}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print / Save as PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close IC Memo Modal"
              className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Executive Paper Container */}
        <div className="flex-1 overflow-y-auto bg-slate-900/60 p-4 sm:p-6">
          {error && (
            <div className="no-print mb-3 flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {!memo ? (
            <div className="flex h-64 items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
              <span>Synthesizing IC Screening Memo...</span>
            </div>
          ) : (
            <article
              id="ic-memo-printable"
              className="mx-auto max-w-[800px] rounded-lg border border-slate-300 bg-white p-6 text-slate-900 shadow-xl sm:p-8"
            >
              {/* Memo Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-slate-900 pb-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
                    Private Equity Screening Desk &bull; Confidential IC Memo
                  </div>
                  <h1 className="mt-0.5 text-xl font-bold tracking-tight text-slate-950">
                    {memo.metadata.company_name}
                  </h1>
                  <div className="mt-1 text-xs text-slate-600">
                    Source: <span className="font-medium">{memo.metadata.ticker_or_source}</span>{' '}
                    &bull; Date: <span className="font-mono">{memo.generated_date}</span> &bull;
                    Hold Period: <span className="font-mono">{memo.model.returns.exit_year} Years</span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Screening Verdict
                  </span>
                  <span
                    className={`rounded border px-2.5 py-1 text-xs font-bold ${verdictBadgeClass(
                      memo.verdict
                    )}`}
                  >
                    {memo.verdict}
                  </span>
                </div>
              </div>

              {/* KPI Summary Grid */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    Sponsor IRR / MOIC
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-950 tabular-nums">
                    {formatPercent(memo.model.returns.irr, 1)} /{' '}
                    {formatMultiple(memo.model.returns.moic, 2)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 tabular-nums">
                    Gain: {formatCurrencyM(memo.model.returns.sponsor_equity_gain, 1, true)}
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    Entry &rarr; Exit EV
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-bold text-slate-950 tabular-nums">
                    {formatCurrencyM(memo.model.sources_and_uses.purchase_enterprise_value, 1)}{' '}
                    &rarr; {formatCurrencyM(memo.model.returns.exit_enterprise_value, 1)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 tabular-nums">
                    {formatMultiple(memo.model.inputs.entry_ev_ebitda_multiple, 1)} &rarr;{' '}
                    {formatMultiple(memo.model.returns.exit_multiple, 1)}
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    Leverage Profile
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-950 tabular-nums">
                    {formatMultiple(memo.summary_metrics.entry_leverage, 1)} &rarr;{' '}
                    {formatMultiple(memo.summary_metrics.exit_leverage, 1)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 tabular-nums">
                    Min Cov: {formatMultiple(memo.summary_metrics.min_interest_coverage, 2)}
                  </div>
                </div>

                <div className="rounded border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-[10px] font-semibold uppercase text-slate-500">
                    Operating Profile
                  </div>
                  <div className="mt-0.5 font-mono text-base font-bold text-slate-950 tabular-nums">
                    {formatPercent(memo.summary_metrics.revenue_cagr, 1)} CAGR
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 tabular-nums">
                    Cum. FCF: {formatCurrencyM(memo.summary_metrics.cumulative_levered_fcf, 1)}
                  </div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="mt-4">
                <h3 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
                  1. Executive Summary &amp; Transaction Overview
                </h3>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-700">
                  {memo.sections.executive_summary.replace(/\*\*/g, '')}
                </p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-700">
                  {memo.sections.transaction_overview}
                </p>
              </div>

              {/* Sources & Uses + Value Creation Bridge Side-by-Side */}
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Sources & Uses */}
                <div>
                  <h3 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
                    2. Sources &amp; Uses ($M)
                  </h3>
                  <table className="mt-1.5 w-full text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-100 text-slate-600">
                        <th className="px-2 py-1 text-left font-sans font-semibold">Item</th>
                        <th className="px-2 py-1 text-right font-sans font-semibold">$M</th>
                        <th className="px-2 py-1 text-right font-sans font-semibold">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="px-2 py-1 font-sans">Senior Debt</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(memo.model.sources_and_uses.senior_debt, 1)}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {formatPercent(
                            memo.model.sources_and_uses.senior_debt /
                              memo.model.sources_and_uses.total_sources,
                            1
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 font-sans">Mezzanine Debt</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(memo.model.sources_and_uses.mezzanine_debt, 1)}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {formatPercent(
                            memo.model.sources_and_uses.mezzanine_debt /
                              memo.model.sources_and_uses.total_sources,
                            1
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 font-sans font-semibold">Sponsor Equity</td>
                        <td className="px-2 py-1 text-right font-semibold">
                          {formatCurrencyM(memo.model.sources_and_uses.sponsor_equity, 1)}
                        </td>
                        <td className="px-2 py-1 text-right font-semibold">
                          {formatPercent(
                            memo.model.sources_and_uses.sponsor_equity /
                              memo.model.sources_and_uses.total_sources,
                            1
                          )}
                        </td>
                      </tr>
                      <tr className="bg-slate-100 font-bold">
                        <td className="px-2 py-1 font-sans">Total Sources / Uses</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(memo.model.sources_and_uses.total_uses, 1)}
                        </td>
                        <td className="px-2 py-1 text-right">100.0%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Value Creation Attribution */}
                <div>
                  <h3 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
                    3. Value Creation Bridge ($M)
                  </h3>
                  <table className="mt-1.5 w-full text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-300 bg-slate-100 text-slate-600">
                        <th className="px-2 py-1 text-left font-sans font-semibold">Driver</th>
                        <th className="px-2 py-1 text-right font-sans font-semibold">$M</th>
                        <th className="px-2 py-1 text-right font-sans font-semibold">% Gain</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="px-2 py-1 font-sans">EBITDA Growth</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(
                            memo.model.value_creation_bridge.ebitda_growth_effect,
                            1,
                            true
                          )}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {formatPercent(memo.summary_metrics.ebitda_growth_share, 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 font-sans">Multiple Expansion</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(
                            memo.model.value_creation_bridge.multiple_expansion_effect,
                            1,
                            true
                          )}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {formatPercent(memo.summary_metrics.multiple_expansion_share, 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 font-sans">Deleveraging &amp; Cash</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(
                            memo.model.value_creation_bridge.deleveraging_cash_effect,
                            1,
                            true
                          )}
                        </td>
                        <td className="px-2 py-1 text-right">
                          {formatPercent(memo.summary_metrics.deleveraging_share, 0)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-2 py-1 font-sans">Entry Fees Drag</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(
                            memo.model.value_creation_bridge.fees_and_expenses_drag,
                            1,
                            true
                          )}
                        </td>
                        <td className="px-2 py-1 text-right">&mdash;</td>
                      </tr>
                      <tr className="bg-slate-100 font-bold">
                        <td className="px-2 py-1 font-sans">Total Equity Gain</td>
                        <td className="px-2 py-1 text-right">
                          {formatCurrencyM(
                            memo.model.value_creation_bridge.total_sponsor_equity_gain,
                            1,
                            true
                          )}
                        </td>
                        <td className="px-2 py-1 text-right">100%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 5-Year Operating Summary Table */}
              <div className="mt-4">
                <h3 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
                  4. Operating Projections Summary
                </h3>
                <p className="mt-1 text-[11px] text-slate-600">
                  {memo.sections.operating_thesis}
                </p>
                <table className="mt-2 w-full text-[11px] font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-300 bg-slate-100 text-slate-600">
                      <th className="px-2 py-1 text-left font-sans font-semibold">Period</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">Revenue</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">EBITDA</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">Margin</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">Lev. FCF</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">Net Debt</th>
                      <th className="px-2 py-1 text-right font-sans font-semibold">ND/EBITDA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {memo.model.operating_schedule
                      .slice(0, memo.model.returns.exit_year)
                      .map((op, idx) => {
                        const debt = memo.model.debt_waterfall[idx]
                        return (
                          <tr key={op.year}>
                            <td className="px-2 py-1 font-sans font-medium">
                              Year {op.year}
                              {op.year === memo.model.returns.exit_year ? ' (Exit)' : ''}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatCurrencyM(op.revenue, 1)}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatCurrencyM(op.ebitda, 1)}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatPercent(op.ebitda_margin, 1)}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatCurrencyM(op.levered_fcf_before_sweep, 1)}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatCurrencyM(debt.net_debt_ending, 1)}
                            </td>
                            <td className="px-2 py-1 text-right">
                              {formatMultiple(debt.net_debt_to_ebitda, 2)}
                            </td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>

              {/* Automated Screening Flags */}
              <div className="mt-4">
                <h3 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
                  5. Automated Credit &amp; Return Risk Flags
                </h3>
                <ul className="mt-1.5 space-y-1 text-[11px]">
                  {memo.risk_flags.map((flag) => (
                    <li key={flag.id} className="flex items-start gap-2">
                      <span
                        className={`mt-0.5 inline-block shrink-0 rounded px-1.5 py-0.2 text-[9px] font-bold uppercase ${
                          flag.severity === 'pass'
                            ? 'bg-emerald-100 text-emerald-800'
                            : flag.severity === 'warning'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {flag.severity}
                      </span>
                      <span className="text-slate-700">
                        <strong className="text-slate-900">{flag.title}:</strong>{' '}
                        {flag.message}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Editable Analyst Notes */}
              <div className="mt-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    6. Deal Thesis / Analyst Notes
                  </h3>
                  {isLoading && (
                    <span className="no-print text-[10px] text-slate-400">
                      Syncing memo...
                    </span>
                  )}
                </div>

                {/* Screen interactive textarea */}
                <textarea
                  rows={3}
                  value={metadata.analyst_notes}
                  onChange={(e) => onChangeNotes(e.target.value)}
                  placeholder="Enter investment thesis, key diligence workstreams, customer concentration notes, or synergy upside..."
                  aria-label="Deal Thesis / Analyst Notes"
                  className="no-print mt-2 w-full rounded border border-slate-300 bg-slate-50 p-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none"
                />

                {/* Print-only rendered notes */}
                <p className="mt-1.5 hidden text-[11.5px] leading-relaxed text-slate-700 print:block">
                  {metadata.analyst_notes.trim() || 'No additional analyst notes recorded.'}
                </p>
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  )
}
