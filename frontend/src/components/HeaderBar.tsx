import {
  Activity,
  Building2,
  FileText,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import type { ScenarioPresetKey } from '../types/lbo'

interface HeaderBarProps {
  activePreset: ScenarioPresetKey
  onSelectPreset: (preset: 'base' | 'upside' | 'downside') => void
  onResetDefaults: () => void
  isLoading: boolean
  apiError: string | null
  apiConnected: boolean
  sidebarOpen: boolean
  onToggleSidebar: () => void
  companyName: string
  tickerOrSource: string
  onOpenImportModal: () => void
  onOpenMemoModal: () => void
}

export function HeaderBar({
  activePreset,
  onSelectPreset,
  onResetDefaults,
  isLoading,
  apiError,
  apiConnected,
  sidebarOpen,
  onToggleSidebar,
  companyName,
  tickerOrSource,
  onOpenImportModal,
  onOpenMemoModal,
}: HeaderBarProps) {
  const presetBtnClass = (key: 'base' | 'upside' | 'downside') => {
    const active = activePreset === key
    if (active && key === 'upside') {
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/50 shadow-sm'
    }
    if (active && key === 'downside') {
      return 'bg-rose-500/15 text-rose-300 border-rose-500/50 shadow-sm'
    }
    if (active) {
      return 'bg-sky-500/15 text-sky-300 border-sky-500/50 shadow-sm'
    }
    return 'bg-[#141d2e] text-slate-300 border-slate-700/80 hover:border-slate-500 hover:text-white'
  }

  return (
    <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/90 bg-[#0b101b]/95 px-4 py-2.5 backdrop-blur-md">
      {/* Left: Brand, Sidebar Toggle & Active Target */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          title={
            sidebarOpen
              ? 'Collapse Assumptions Sidebar'
              : 'Expand Assumptions Sidebar'
          }
          className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700/80 bg-[#141d2e] text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="h-4 w-4" />
          ) : (
            <PanelLeftOpen className="h-4 w-4" />
          )}
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Layers className="h-4 w-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-slate-100 sm:text-base">
                LBO Deal Screener &amp; Returns Simulator
              </h1>
              <span className="hidden rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-sky-300 sm:inline-block">
                PE Modeling Suite
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
              <span>Target:</span>
              <span className="font-semibold text-slate-100">{companyName}</span>
              <span className="rounded border border-slate-700 bg-[#141d2e] px-1.5 py-0.2 font-mono text-[10px] text-sky-300">
                {tickerOrSource}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Import/Memo Actions, Scenario Presets, Reset & API Status */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onOpenImportModal}
          className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400 hover:bg-sky-500/25"
        >
          <Building2 className="h-3.5 w-3.5" />
          Import Target
        </button>

        <button
          type="button"
          onClick={onOpenMemoModal}
          className="inline-flex items-center gap-1.5 rounded-md border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:border-indigo-400 hover:bg-indigo-500/25"
        >
          <FileText className="h-3.5 w-3.5" />
          Export IC Memo
        </button>

        <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#090d16] p-1">
          <button
            type="button"
            onClick={() => onSelectPreset('base')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${presetBtnClass('base')}`}
          >
            Base Case
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset('upside')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${presetBtnClass('upside')}`}
          >
            <TrendingUp className="h-3.5 w-3.5" />
            Upside Case
          </button>
          <button
            type="button"
            onClick={() => onSelectPreset('downside')}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${presetBtnClass('downside')}`}
          >
            <TrendingDown className="h-3.5 w-3.5" />
            Downside / Recession
          </button>
        </div>

        {activePreset === 'custom' && (
          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-300">
            Custom
          </span>
        )}

        <button
          type="button"
          onClick={onResetDefaults}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-700/80 bg-[#141d2e] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset Defaults
        </button>

        <div
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium ${
            apiError
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              : apiConnected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          }`}
          title={apiError ?? 'Connected to FastAPI modeling engine'}
        >
          <Activity
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-pulse' : ''}`}
          />
          <span>
            {apiError
              ? 'API Error'
              : isLoading
                ? 'Recalculating...'
                : apiConnected
                  ? 'API Connected'
                  : 'Connecting...'}
          </span>
        </div>
      </div>
    </header>
  )
}
