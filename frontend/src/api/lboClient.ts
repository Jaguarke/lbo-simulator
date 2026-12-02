import type {
  CalculateResponse,
  CompanyLookupResponse,
  GenerateMemoRequest,
  GenerateMemoResponse,
  LBOInputs,
} from '../types/lbo'

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ''
).replace(/\/$/, '')

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { detail?: unknown }
    if (typeof data.detail === 'string') {
      return data.detail
    }
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((item) =>
          typeof item === 'object' && item !== null && 'msg' in item
            ? String((item as { msg: unknown }).msg)
            : JSON.stringify(item)
        )
        .join('; ')
    }
  } catch {
    // Ignore non-JSON bodies
  }
  return `HTTP ${response.status} ${response.statusText}`
}

export async function fetchDefaults(signal?: AbortSignal): Promise<LBOInputs> {
  const response = await fetch(`${API_BASE_URL}/api/defaults`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response))
  }
  return (await response.json()) as LBOInputs
}

export async function calculateLBO(
  inputs: LBOInputs,
  signal?: AbortSignal
): Promise<CalculateResponse> {
  const response = await fetch(`${API_BASE_URL}/api/calculate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(inputs),
    signal,
  })
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response))
  }
  return (await response.json()) as CalculateResponse
}

export async function fetchCompanyByTicker(
  ticker: string,
  signal?: AbortSignal
): Promise<CompanyLookupResponse> {
  const clean = encodeURIComponent(ticker.trim().toUpperCase())
  const response = await fetch(`${API_BASE_URL}/api/company/${clean}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response))
  }
  return (await response.json()) as CompanyLookupResponse
}

export async function generateICMemo(
  payload: GenerateMemoRequest,
  signal?: AbortSignal
): Promise<GenerateMemoResponse> {
  const response = await fetch(`${API_BASE_URL}/api/generate-memo`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
    signal,
  })
  if (!response.ok) {
    throw new Error(await parseErrorDetail(response))
  }
  return (await response.json()) as GenerateMemoResponse
}
