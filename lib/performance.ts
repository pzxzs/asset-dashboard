
import type { AssetSnapshot } from '@/lib/types'

type PerformanceSummary = {
  currentTotalAssets: number
  previousPeriodReturn: number | null
  monthToDateReturn: number | null
  ytdReturn: number | null
  cumulativeReturn: number | null
  cagr: number | null
  maxDrawdown: number | null
}

function sortSnapshotsAsc(snapshots: AssetSnapshot[]) {
  return [...snapshots].sort(
    (a, b) =>
      new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime()
  )
}

function calculatePeriodReturn(
  start: AssetSnapshot,
  end: AssetSnapshot
): number | null {
  const beginningAssets = Number(start.total_assets)
  const endingAssets = Number(end.total_assets)
  const netCashFlow =
    Number(end.deposit_amount) - Number(end.withdrawal_amount)

  if (beginningAssets <= 0) return null

  return (endingAssets - beginningAssets - netCashFlow) / beginningAssets
}

function getStartOfMonthSnapshot(snapshots: AssetSnapshot[]) {
  if (snapshots.length === 0) return null

  const latest = snapshots[snapshots.length - 1]
  const latestDate = new Date(latest.snapshot_date)

  const year = latestDate.getFullYear()
  const month = latestDate.getMonth()

  const sameMonthSnapshots = snapshots.filter((snapshot) => {
    const d = new Date(snapshot.snapshot_date)
    return d.getFullYear() === year && d.getMonth() === month
  })

  return sameMonthSnapshots.length > 0 ? sameMonthSnapshots[0] : null
}

function getStartOfYearSnapshot(snapshots: AssetSnapshot[]) {
  if (snapshots.length === 0) return null

  const latest = snapshots[snapshots.length - 1]
  const latestDate = new Date(latest.snapshot_date)
  const year = latestDate.getFullYear()

  const sameYearSnapshots = snapshots.filter((snapshot) => {
    const d = new Date(snapshot.snapshot_date)
    return d.getFullYear() === year
  })

  return sameYearSnapshots.length > 0 ? sameYearSnapshots[0] : null
}

function calculateAnnualizedReturn(snapshots: AssetSnapshot[]): number | null {
  if (snapshots.length < 2) return null

  const sorted = sortSnapshotsAsc(snapshots)
  const first = sorted[0]
  const last = sorted[sorted.length - 1]

  const startDate = new Date(first.snapshot_date).getTime()
  const endDate = new Date(last.snapshot_date).getTime()
  const diffYears = (endDate - startDate) / (1000 * 60 * 60 * 24 * 365.25)

  if (diffYears <= 0) return null

  let compounded = 1
  let hasValidReturn = false

  for (let i = 1; i < sorted.length; i++) {
    const periodReturn = calculatePeriodReturn(sorted[i - 1], sorted[i])

    if (periodReturn !== null) {
      compounded *= 1 + periodReturn
      hasValidReturn = true
    }
  }

  if (!hasValidReturn || compounded <= 0) {
    return null
  }

  return Math.pow(compounded, 1 / diffYears) - 1
}

function calculateMaxDrawdown(snapshots: AssetSnapshot[]): number | null {
  if (snapshots.length < 2) return null

  const sorted = sortSnapshotsAsc(snapshots)
  let peak = Number(sorted[0].total_assets)

  if (peak <= 0) return null

  let maxDrawdown = 0

  for (const snapshot of sorted) {
    const value = Number(snapshot.total_assets)

    if (value > peak) {
      peak = value
    }

    if (peak > 0) {
      const drawdown = (value - peak) / peak
      if (drawdown < maxDrawdown) {
        maxDrawdown = drawdown
      }
    }
  }

  return maxDrawdown
}

export function calculatePerformanceSummary(
  snapshots: AssetSnapshot[]
): PerformanceSummary {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length === 0) {
    return {
      currentTotalAssets: 0,
      previousPeriodReturn: null,
      monthToDateReturn: null,
      ytdReturn: null,
      cumulativeReturn: null,
      cagr: null,
      maxDrawdown: null,
    }
  }

  const latest = sorted[sorted.length - 1]
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null
  const first = sorted[0]
  const monthStart = getStartOfMonthSnapshot(sorted)
  const yearStart = getStartOfYearSnapshot(sorted)

  return {
    currentTotalAssets: Number(latest.total_assets),
    previousPeriodReturn: previous
      ? calculatePeriodReturn(previous, latest)
      : null,
    monthToDateReturn:
      monthStart && monthStart.id !== latest.id
        ? calculatePeriodReturn(monthStart, latest)
        : null,
    ytdReturn:
      yearStart && yearStart.id !== latest.id
        ? calculatePeriodReturn(yearStart, latest)
        : null,
    cumulativeReturn:
      first && first.id !== latest.id
        ? calculatePeriodReturn(first, latest)
        : null,
    cagr: calculateAnnualizedReturn(sorted),
    maxDrawdown: calculateMaxDrawdown(sorted),
  }
}

export function formatPercent(value: number | null) {
  if (value === null || Number.isNaN(value)) return '-'
  return `${(value * 100).toFixed(2)}%`
}

export function formatCurrency(value: number) {
  return value.toLocaleString('ko-KR')
}
