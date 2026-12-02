import { useRef, useState } from 'react'
import {
  AlertCircle,
  Building2,
  Download,
  FileSpreadsheet,
  Loader2,
  Search,
  Upload,
  X,
} from 'lucide-react'
import { fetchCompanyByTicker } from '../api/lboClient'
import type { CompanyLookupResponse, LBOInputs } from '../types/lbo'
import { formatCurrencyM, formatMultiple, formatPercent } from '../utils/formatters'

interface ImportTargetModalProps {
  isOpen: boolean
  onClose: () => void
  baseDefaults: LBOInputs
  onLoadTarget: (params: {
    inputs: LBOInputs
    companyName: string
    tickerOrSource: string
  }) => void
}

interface ParsedCsvTarget {
  companyName: string
  ltmRevenue: number
  ltmEbitda: number
  daPct: number
  capexPct: number
  nwcPct: number
  revenueGrowth: number
  suggestedInputs: LBOInputs
}

const EXAMPLE_TICKERS = ['ADBE', 'PAYX', 'ACN', 'ORCL']

const SAMPLE_CSV_CONTENT = [
  'company_name,ltm_revenue,ltm_ebitda,da_pct,capex_pct,nwc_pct,revenue_growth',
  'Nordic Industrial Precision AB,145.0,32.5,0.032,0.038,0.11,0.09',
].join('\n')

function parseRateField(raw: string, fieldName: string): number {
  const trimmed = raw.trim()
  const hasPct = trimmed.endsWith('%')
  const num = parseFloat(hasPct ? trimmed.slice(0, -1) : trimmed)
  if (Number.isNaN(num)) {
    throw new Error(`Invalid numeric value for "${fieldName}": "${raw}"`)
  }
  if (hasPct) return num / 100
  // If user entered e.g. 3.5 instead of 0.035 for percentages > 1, treat > 1 as percent
  return Math.abs(num) > 1 ? num / 100 : num
}

function parsePrivateTargetCsv(
  text: string,
  baseDefaults: LBOInputs
): ParsedCsvTarget {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length < 2) {
    throw new Error(
      'CSV must include a header row and at least one data row.'
    )
  }

  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase())
  const values = lines[1].split(',').map((v) => v.trim())

  const getCol = (name: string): string => {
    const idx = headers.indexOf(name)
    if (idx === -1 || idx >= values.length || values[idx] === '') {
      throw new Error(`Missing required CSV column or value: "${name}"`)
    }
    return values[idx]
  }

  const companyName = getCol('company_name')
  const ltmRevenue = parseFloat(getCol('ltm_revenue'))
  const ltmEbitda = parseFloat(getCol('ltm_ebitda'))
  if (Number.isNaN(ltmRevenue) || ltmRevenue <= 0) {
    throw new Error('ltm_revenue must be a positive number ($M).')
  }
  if (Number.isNaN(ltmEbitda) || ltmEbitda <= 0) {
    throw new Error('ltm_ebitda must be a positive number ($M).')
  }

  const daPct = parseRateField(getCol('da_pct'), 'da_pct')
  const capexPct = parseRateField(getCol('capex_pct'), 'capex_pct')
  const nwcPct = parseRateField(getCol('nwc_pct'), 'nwc_pct')
  const revenueGrowth = parseRateField(getCol('revenue_growth'), 'revenue_growth')

  const baseMargin = Math.min(0.8, Math.max(0.02, ltmEbitda / ltmRevenue))
  const g0 = Math.min(0.25, Math.max(-0.15, revenueGrowth))
  const steady = g0 > 0.05 ? Math.max(0.03, g0 * 0.65) : g0
  const growthRates = [0, 1, 2, 3, 4].map((i) =>
    Number((g0 * (1 - i / 4) + steady * (i / 4)).toFixed(4))
  ) as [number, number, number, number, number]

  const margins = [0, 1, 2, 3, 4].map((i) =>
    Number(Math.min(0.8, baseMargin + 0.0025 * i).toFixed(4))
  ) as [number, number, number, number, number]

  const suggestedInputs: LBOInputs = {
    ...baseDefaults,
    ltm_revenue: Number(ltmRevenue.toFixed(2)),
    ltm_ebitda: Number(ltmEbitda.toFixed(2)),
    da_pct_of_revenue: Number(Math.min(0.5, Math.max(0, daPct)).toFixed(4)),
    capex_pct_of_revenue: Number(Math.min(0.5, Math.max(0, capexPct)).toFixed(4)),
    nwc_pct_of_revenue: Number(Math.min(0.5, Math.max(-0.5, nwcPct)).toFixed(4)),
    revenue_growth_rates: growthRates,
    ebitda_margins: margins,
  }

  return {
    companyName,
    ltmRevenue,
    ltmEbitda,
    daPct,
    capexPct,
    nwcPct,
    revenueGrowth,
    suggestedInputs,
  }
}

export function ImportTargetModal({
  isOpen,
  onClose,
  baseDefaults,
  onLoadTarget,
}: ImportTargetModalProps) {
  const [activeTab, setActiveTab] = useState<'ticker' | 'csv'>('ticker')

  // Tab 1: Ticker lookup state
  const [tickerInput, setTickerInput] = useState('PAYX')
  const [isFetching, setIsFetching] = useState(false)
  const [tickerError, setTickerError] = useState<string | null>(null)
  const [companyData, setCompanyData] = useState<CompanyLookupResponse | null>(
    null
  )

  // Tab 2: CSV upload state
  const [csvFileName, setCsvFileName] = useState<string | null>(null)
  const [csvError, setCsvError] = useState<string | null>(null)
  const [parsedCsv, setParsedCsv] = useState<ParsedCsvTarget | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  if (!isOpen) return null

  const handleFetchTicker = async (symbolOverride?: string) => {
    const targetSymbol = (symbolOverride ?? tickerInput).trim().toUpperCase()
    if (!targetSymbol) {
      setTickerError('Please enter a valid stock ticker symbol.')
      return
    }
    setTickerInput(targetSymbol)
    setIsFetching(true)
    setTickerError(null)
    try {
      const result = await fetchCompanyByTicker(targetSymbol)
      setCompanyData(result)
    } catch (err) {
      setCompanyData(null)
      setTickerError(
        err instanceof Error ? err.message : 'Failed to fetch company data'
      )
    } finally {
      setIsFetching(false)
    }
  }

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], {
      type: 'text/csv;charset=utf-8;',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'sample_private_target.csv'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleCsvFile = async (file: File) => {
    setCsvError(null)
    setCsvFileName(file.name)
    try {
      const text = await file.text()
      const parsed = parsePrivateTargetCsv(text, baseDefaults)
      setParsedCsv(parsed)
    } catch (err) {
      setParsedCsv(null)
      setCsvError(err instanceof Error ? err.message : 'Unable to parse CSV file')
    }
  }

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Import Target Data"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-700/80 bg-[#0f1623] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b101b] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-4 w-4 text-sky-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Import Target Company Financials
              </h2>
              <p className="text-[11px] text-slate-400">
                Auto-populate LBO assumptions from live public filings or a private CIM CSV
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Import Modal"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-800 bg-[#090d16] px-5 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('ticker')}
            className={`mr-4 border-b-2 pb-2.5 text-xs font-semibold transition ${
              activeTab === 'ticker'
                ? 'border-sky-400 text-sky-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Public Take-Private Lookup (Ticker)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('csv')}
            className={`border-b-2 pb-2.5 text-xs font-semibold transition ${
              activeTab === 'csv'
                ? 'border-sky-400 text-sky-300'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            Upload Private Target CSV
          </button>
        </div>

        {/* Body */}
        <div className="p-5">
          {activeTab === 'ticker' ? (
            <div className="space-y-4">
              {/* Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleFetchTicker()
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                  <input
                    type="text"
                    value={tickerInput}
                    onChange={(e) => setTickerInput(e.target.value.toUpperCase())}
                    placeholder="Enter stock ticker (e.g., ADBE, PAYX, ULVR.AS)"
                    aria-label="Stock Ticker Input"
                    className="w-full rounded-lg border border-slate-700 bg-[#090d16] py-2 pl-9 pr-3 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isFetching}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60"
                >
                  {isFetching ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Search className="h-3.5 w-3.5" />
                  )}
                  Fetch Financials
                </button>
              </form>

              {/* Example Pills */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-slate-500">Quick Examples:</span>
                {EXAMPLE_TICKERS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => void handleFetchTicker(sym)}
                    className="rounded border border-slate-700/80 bg-[#141d2e] px-2 py-0.5 font-mono text-[11px] text-slate-300 transition hover:border-sky-500/60 hover:text-sky-300"
                  >
                    {sym}
                  </button>
                ))}
              </div>

              {tickerError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{tickerError}</span>
                </div>
              )}

              {companyData && (
                <div className="space-y-3 rounded-lg border border-slate-700/80 bg-[#090d16] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-100">
                          {companyData.company_name}
                        </h3>
                        <span className="rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                          {companyData.ticker}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {companyData.sector} &bull; Currency: {companyData.currency}
                        {companyData.share_price !== null
                          ? ` • Price: ${companyData.share_price.toFixed(2)}`
                          : ''}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[10px] uppercase text-slate-400">
                        Suggested +25% Take-Private Entry
                      </div>
                      <div className="text-base font-bold text-emerald-400">
                        {formatMultiple(companyData.suggested_take_private_multiple, 2)}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums sm:grid-cols-4">
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        LTM Revenue
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {formatCurrencyM(companyData.ltm_revenue_m, 1)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        LTM EBITDA
                      </div>
                      <div className="mt-0.5 font-semibold text-sky-300">
                        {formatCurrencyM(companyData.ltm_ebitda_m, 1)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        Trading EV / EBITDA
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {formatMultiple(companyData.current_ev_ebitda, 2)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        3Y Rev. CAGR
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {companyData.revenue_cagr_3y !== null
                          ? formatPercent(companyData.revenue_cagr_3y, 1)
                          : '6.0% (Est.)'}
                      </div>
                    </div>
                  </div>

                  {companyData.data_notes.length > 0 && (
                    <ul className="space-y-0.5 text-[11px] text-amber-300/90">
                      {companyData.data_notes.map((note) => (
                        <li key={note}>&bull; {note}</li>
                      ))}
                    </ul>
                  )}

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTarget({
                          inputs: companyData.suggested_inputs,
                          companyName: companyData.company_name,
                          tickerOrSource: `${companyData.ticker} Take-Private`,
                        })
                        onClose()
                      }}
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                    >
                      Load into LBO Model
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Sample Template Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#090d16] px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <FileSpreadsheet className="h-4 w-4 text-sky-400" />
                  <span>
                    Columns:{' '}
                    <code className="font-mono text-[11px] text-sky-300">
                      company_name, ltm_revenue, ltm_ebitda, da_pct, capex_pct, nwc_pct, revenue_growth
                    </code>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#141d2e] px-2.5 py-1 text-[11px] font-medium text-sky-300 transition hover:border-sky-500/60"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Sample CSV Template
                </button>
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragging(false)
                  const file = e.dataTransfer.files?.[0]
                  if (file) void handleCsvFile(file)
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition ${
                  isDragging
                    ? 'border-sky-400 bg-sky-500/10'
                    : 'border-slate-700 bg-[#090d16]/70 hover:border-slate-500'
                }`}
              >
                <Upload className="mb-2 h-6 w-6 text-sky-400" />
                <p className="text-xs font-medium text-slate-200">
                  {csvFileName
                    ? `Selected: ${csvFileName}`
                    : 'Drop a private company .csv file here, or click to browse'}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Supports decimals (0.035) or percentages (3.5%)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Upload Private Target CSV"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    if (file) void handleCsvFile(file)
                  }}
                />
              </div>

              {csvError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  <span>{csvError}</span>
                </div>
              )}

              {parsedCsv && (
                <div className="space-y-3 rounded-lg border border-slate-700/80 bg-[#090d16] p-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        {parsedCsv.companyName}
                      </h3>
                      <p className="text-[11px] text-slate-400">
                        Parsed Private Target Financials
                      </p>
                    </div>
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                      Ready to Load
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums sm:grid-cols-4">
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        LTM Revenue
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {formatCurrencyM(parsedCsv.ltmRevenue, 1)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        LTM EBITDA
                      </div>
                      <div className="mt-0.5 font-semibold text-sky-300">
                        {formatCurrencyM(parsedCsv.ltmEbitda, 1)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        D&amp;A / CapEx
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {formatPercent(parsedCsv.daPct, 1)} /{' '}
                        {formatPercent(parsedCsv.capexPct, 1)}
                      </div>
                    </div>
                    <div className="rounded border border-slate-800 bg-[#0f1623] p-2.5">
                      <div className="font-sans text-[10px] text-slate-400">
                        Growth / NWC
                      </div>
                      <div className="mt-0.5 font-semibold text-slate-100">
                        {formatPercent(parsedCsv.revenueGrowth, 1)} /{' '}
                        {formatPercent(parsedCsv.nwcPct, 1)}
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadTarget({
                          inputs: parsedCsv.suggestedInputs,
                          companyName: parsedCsv.companyName,
                          tickerOrSource: `CSV Upload (${csvFileName ?? 'Private'})`,
                        })
                        onClose()
                      }}
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
                    >
                      Load into LBO Model
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
