import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { calculateLBO, fetchDefaults } from './api/lboClient'
import { AssumptionsSidebar } from './components/AssumptionsSidebar'
import { ChartsGrid } from './components/ChartsGrid'
import { FinancialTables } from './components/FinancialTables'
import { HeaderBar } from './components/HeaderBar'
import { ICMemoModal } from './components/ICMemoModal'
import { ImportTargetModal } from './components/ImportTargetModal'
import { KpiRibbon } from './components/KpiRibbon'
import { RiskAlertsStrip } from './components/RiskAlertsStrip'
import { SensitivityHeatmap } from './components/SensitivityHeatmap'
import type {
  CalculateResponse,
  DealMetadata,
  LBOInputs,
  ScenarioPresetKey,
} from './types/lbo'
import {
  buildBaseCase,
  buildDownsideCase,
  buildUpsideCase,
} from './utils/presets'

const DEFAULT_METADATA: DealMetadata = {
  company_name: 'Project Atlas (Mid-Market LBO)',
  ticker_or_source: 'Base Model / Private',
  analyst_notes: '',
}

export default function App() {
  const [factoryDefaults, setFactoryDefaults] = useState<LBOInputs | null>(null)
  const [defaults, setDefaults] = useState<LBOInputs | null>(null)
  const [inputs, setInputs] = useState<LBOInputs | null>(null)
  const [activePreset, setActivePreset] = useState<ScenarioPresetKey>('base')
  const [dealMetadata, setDealMetadata] =
    useState<DealMetadata>(DEFAULT_METADATA)
  const [data, setData] = useState<CalculateResponse | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [apiError, setApiError] = useState<string | null>(null)
  const [apiConnected, setApiConnected] = useState<boolean>(false)
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true)
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false)
  const [memoModalOpen, setMemoModalOpen] = useState<boolean>(false)

  const abortRef = useRef<AbortController | null>(null)
  const debounceTimerRef = useRef<number | null>(null)

  const runCalculation = useCallback(async (payload: LBOInputs) => {
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setIsLoading(true)
    try {
      const response = await calculateLBO(payload, controller.signal)
      setData(response)
      setApiConnected(true)
      setApiError(null)
    } catch (err) {
      if ((err as { name?: string }).name === 'AbortError') return
      setApiError(
        err instanceof Error ? err.message : 'Failed to calculate LBO model'
      )
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false)
      }
    }
  }, [])

  // Initial load from GET /api/defaults + immediate calculation
  useEffect(() => {
    const controller = new AbortController()
    ;(async () => {
      setIsLoading(true)
      try {
        const defaultInputs = await fetchDefaults(controller.signal)
        setFactoryDefaults(defaultInputs)
        setDefaults(defaultInputs)
        setInputs(defaultInputs)
        setActivePreset('base')
        const calc = await calculateLBO(defaultInputs, controller.signal)
        setData(calc)
        setApiConnected(true)
        setApiError(null)
      } catch (err) {
        if ((err as { name?: string }).name === 'AbortError') return
        setApiConnected(false)
        setApiError(
          err instanceof Error
            ? `Backend unreachable: ${err.message}`
            : 'Unable to reach FastAPI backend'
        )
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false)
        }
      }
    })()

    return () => controller.abort()
  }, [])

  // Cleanup pending debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      abortRef.current?.abort()
    }
  }, [])

  const scheduleCalculation = (nextInputs: LBOInputs, immediate = false) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (immediate) {
      void runCalculation(nextInputs)
      return
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void runCalculation(nextInputs)
    }, 200)
  }

  const handleInputsChange = (nextInputs: LBOInputs) => {
    setInputs(nextInputs)
    setActivePreset('custom')
    scheduleCalculation(nextInputs, false)
  }

  const handleSelectPreset = (preset: 'base' | 'upside' | 'downside') => {
    const baseSource = inputs && defaults ? defaults : inputs
    if (!baseSource) return
    const next =
      preset === 'upside'
        ? buildUpsideCase(baseSource)
        : preset === 'downside'
          ? buildDownsideCase(baseSource)
          : buildBaseCase(baseSource)
    setInputs(next)
    setActivePreset(preset)
    scheduleCalculation(next, true)
  }

  const handleResetDefaults = async () => {
    setActivePreset('base')
    setDealMetadata(DEFAULT_METADATA)
    if (defaults) {
      const base = buildBaseCase(defaults)
      setInputs(base)
      scheduleCalculation(base, true)
    }
    try {
      const freshDefaults = await fetchDefaults()
      setFactoryDefaults(freshDefaults)
      setDefaults(freshDefaults)
      setInputs(freshDefaults)
      setActivePreset('base')
      scheduleCalculation(freshDefaults, true)
    } catch (err) {
      setApiError(
        err instanceof Error ? err.message : 'Failed to reload defaults'
      )
    }
  }

  const handleLoadTarget = ({
    inputs: importedInputs,
    companyName,
    tickerOrSource,
  }: {
    inputs: LBOInputs
    companyName: string
    tickerOrSource: string
  }) => {
    setDefaults(importedInputs)
    setInputs(importedInputs)
    setActivePreset('base')
    setDealMetadata((prev) => ({
      ...prev,
      company_name: companyName,
      ticker_or_source: tickerOrSource,
    }))
    scheduleCalculation(importedInputs, true)
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#090d16] text-slate-100 lg:h-screen lg:overflow-hidden">
      <HeaderBar
        activePreset={activePreset}
        onSelectPreset={handleSelectPreset}
        onResetDefaults={handleResetDefaults}
        isLoading={isLoading}
        apiError={apiError}
        apiConnected={apiConnected}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        companyName={dealMetadata.company_name}
        tickerOrSource={dealMetadata.ticker_or_source}
        onOpenImportModal={() => setImportModalOpen(true)}
        onOpenMemoModal={() => setMemoModalOpen(true)}
      />

      <div className="no-print flex flex-1 flex-col lg:min-h-0 lg:flex-row lg:overflow-hidden">
        {inputs && (
          <AssumptionsSidebar
            inputs={inputs}
            onChange={handleInputsChange}
            isOpen={sidebarOpen}
          />
        )}

        <main className="flex-1 space-y-4 overflow-y-auto p-4 lg:h-full lg:p-5">
          {apiError && (
            <div className="flex items-center gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
              <div>
                <span className="font-semibold">Calculation Warning:</span>{' '}
                {apiError}
              </div>
            </div>
          )}

          {!data ? (
            <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-lg border border-slate-800 bg-[#0f1623]">
              <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
              <p className="text-xs text-slate-400">
                Loading LBO model defaults from FastAPI backend...
              </p>
            </div>
          ) : (
            <>
              <KpiRibbon model={data.model} />
              <RiskAlertsStrip flags={data.risk_flags} />
              <ChartsGrid model={data.model} />
              <SensitivityHeatmap
                sensitivity={data.sensitivity}
                exitYear={data.model.returns.exit_year}
              />
              <FinancialTables model={data.model} />
            </>
          )}
        </main>
      </div>

      {inputs && (
        <ImportTargetModal
          isOpen={importModalOpen}
          onClose={() => setImportModalOpen(false)}
          baseDefaults={factoryDefaults ?? defaults ?? inputs}
          onLoadTarget={handleLoadTarget}
        />
      )}

      {inputs && (
        <ICMemoModal
          isOpen={memoModalOpen}
          onClose={() => setMemoModalOpen(false)}
          inputs={inputs}
          metadata={dealMetadata}
          onChangeNotes={(notes) =>
            setDealMetadata((prev) => ({ ...prev, analyst_notes: notes }))
          }
        />
      )}
    </div>
  )
}
