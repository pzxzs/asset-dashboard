import type { AssetSnapshot, BenchmarkPrice, Goal } from '@/lib/types'

export type PeriodFilter =
  | 'all'
  | 'month'
  | 'ytd'
  | '1y'
  | '5y'
  | 'cumulative'
  | 'custom'

export type ChartMode = 'amount' | 'compare'

export type AssetChartPoint = {
  date: string
  totalAssets: number
  normalizedAsset: number | null
  benchmarkClose: number | null
  normalizedBenchmark: number | null
  goalValue: number | null
  normalizedGoal: number | null
}

type CustomRange = {
  startDate: string
  endDate: string
}

function parseYmdToUtcDate(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

function formatUtcDateToYmd(date: Date) {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function subtractDaysYmd(ymd: string, days: number) {
  const date = parseYmdToUtcDate(ymd)
  date.setUTCDate(date.getUTCDate() - days)
  return formatUtcDateToYmd(date)
}

function sortSnapshotsAsc(snapshots: AssetSnapshot[]) {
  return [...snapshots].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date)
  )
}

function sortBenchmarksAsc(benchmarks: BenchmarkPrice[]) {
  return [...benchmarks].sort((a, b) =>
    a.price_date.localeCompare(b.price_date)
  )
}

function filterSnapshotsByPeriod(
  snapshots: AssetSnapshot[],
  period: PeriodFilter,
  customRange?: CustomRange
) {
  if (snapshots.length === 0) return []

  if (period === 'all' || period === 'cumulative') {
    return snapshots
  }

  const latest = snapshots[snapshots.length - 1]
  const latestDate = parseYmdToUtcDate(latest.snapshot_date)

  if (period === 'month') {
    const latestYear = latestDate.getUTCFullYear()
    const latestMonth = latestDate.getUTCMonth()

    return snapshots.filter((snapshot) => {
      const d = parseYmdToUtcDate(snapshot.snapshot_date)
      return (
        d.getUTCFullYear() === latestYear &&
        d.getUTCMonth() === latestMonth
      )
    })
  }

  if (period === 'ytd') {
    const latestYear = latestDate.getUTCFullYear()

    return snapshots.filter((snapshot) => {
      const d = parseYmdToUtcDate(snapshot.snapshot_date)
      return d.getUTCFullYear() === latestYear
    })
  }

  if (period === '1y') {
    const cutoff = new Date(latestDate)
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1)
    const cutoffYmd = formatUtcDateToYmd(cutoff)

    return snapshots.filter((snapshot) => snapshot.snapshot_date >= cutoffYmd)
  }

  if (period === '5y') {
    const cutoff = new Date(latestDate)
    cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 5)
    const cutoffYmd = formatUtcDateToYmd(cutoff)

    return snapshots.filter((snapshot) => snapshot.snapshot_date >= cutoffYmd)
  }

  if (period === 'custom') {
    if (!customRange?.startDate || !customRange?.endDate) {
      return snapshots
    }

    return snapshots.filter(
      (snapshot) =>
        snapshot.snapshot_date >= customRange.startDate &&
        snapshot.snapshot_date <= customRange.endDate
    )
  }

  return snapshots
}

function buildBenchmarkMap(benchmarks: BenchmarkPrice[]) {
  const map = new Map<string, number>()

  for (const item of benchmarks) {
    map.set(item.price_date, Number(item.close_price))
  }

  return map
}

function getBenchmarkNearDate(
  benchmarkMap: Map<string, number>,
  date: string,
  maxLookbackDays = 31
): number | null {
  for (let i = 0; i <= maxLookbackDays; i++) {
    const target = subtractDaysYmd(date, i)
    const value = benchmarkMap.get(target)

    if (value !== undefined) {
      return value
    }
  }

  return null
}

function getLinearGoalValue(goal: Goal, date: string) {
  const startDate = parseYmdToUtcDate(goal.start_date).getTime()
  const endDate = parseYmdToUtcDate(goal.target_date).getTime()
  const currentDate = parseYmdToUtcDate(date).getTime()

  const totalMs = endDate - startDate
  if (totalMs <= 0) return Number(goal.target_asset)

  const progress = (currentDate - startDate) / totalMs
  const clamped = Math.max(0, Math.min(progress, 1))

  return (
    Number(goal.start_asset) +
    (Number(goal.target_asset) - Number(goal.start_asset)) * clamped
  )
}

function getCompoundGoalValue(goal: Goal, date: string) {
  const startDate = parseYmdToUtcDate(goal.start_date).getTime()
  const endDate = parseYmdToUtcDate(goal.target_date).getTime()
  const currentDate = parseYmdToUtcDate(date).getTime()

  const totalMs = endDate - startDate
  if (totalMs <= 0) return Number(goal.target_asset)

  const progress = (currentDate - startDate) / totalMs
  const clamped = Math.max(0, Math.min(progress, 1))

  const startAsset = Number(goal.start_asset)
  const targetAsset = Number(goal.target_asset)

  if (startAsset <= 0 || targetAsset <= 0) {
    return getLinearGoalValue(goal, date)
  }

  return startAsset * Math.pow(targetAsset / startAsset, clamped)
}

function getGoalValue(goal: Goal | null, date: string) {
  if (!goal) return null

  if (goal.growth_mode === 'compound') {
    return getCompoundGoalValue(goal, date)
  }

  return getLinearGoalValue(goal, date)
}

export function buildAssetChartData(
  snapshots: AssetSnapshot[],
  benchmarks: BenchmarkPrice[],
  goal: Goal | null,
  period: PeriodFilter,
  customRange?: CustomRange
): AssetChartPoint[] {
  const sortedSnapshots = sortSnapshotsAsc(snapshots)
  const filteredSnapshots = filterSnapshotsByPeriod(
    sortedSnapshots,
    period,
    customRange
  )
  const sortedBenchmarks = sortBenchmarksAsc(benchmarks)

  if (filteredSnapshots.length === 0) return []

  const benchmarkMap = buildBenchmarkMap(sortedBenchmarks)

  const firstSnapshotDate = filteredSnapshots[0].snapshot_date
  const baseAsset = Number(filteredSnapshots[0].total_assets)
  const baseBenchmark = getBenchmarkNearDate(benchmarkMap, firstSnapshotDate, 31)
  const baseGoal = getGoalValue(goal, firstSnapshotDate)

  return filteredSnapshots.map((snapshot) => {
    const totalAssets = Number(snapshot.total_assets)
    const benchmarkClose = getBenchmarkNearDate(
      benchmarkMap,
      snapshot.snapshot_date,
      31
    )
    const goalValue = getGoalValue(goal, snapshot.snapshot_date)

    return {
      date: snapshot.snapshot_date,
      totalAssets,
      normalizedAsset: baseAsset > 0 ? (totalAssets / baseAsset) * 100 : null,
      benchmarkClose,
      normalizedBenchmark:
        baseBenchmark !== null && benchmarkClose !== null
          ? (benchmarkClose / baseBenchmark) * 100
          : null,
      goalValue,
      normalizedGoal:
        baseGoal !== null && goalValue !== null
          ? (goalValue / baseGoal) * 100
          : null,
    }
  })
}