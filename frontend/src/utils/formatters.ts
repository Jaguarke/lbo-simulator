export function formatCurrencyM(
  value: number | null | undefined,
  decimals = 1,
  showSign = false
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A'
  }
  const abs = Math.abs(value)
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
  if (value < 0) {
    return `-$${formatted}M`
  }
  return `${showSign && value > 0 ? '+' : ''}$${formatted}M`
}

export function formatPercent(
  decimalValue: number | null | undefined,
  decimals = 1
): string {
  if (
    decimalValue === null ||
    decimalValue === undefined ||
    Number.isNaN(decimalValue)
  ) {
    return 'N/A'
  }
  return `${(decimalValue * 100).toFixed(decimals)}%`
}

export function formatMultiple(
  value: number | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 'N/A'
  }
  return `${value.toFixed(decimals)}x`
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val))
}
