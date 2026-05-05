
import type { AssetSnapshot, BenchmarkPrice } from '@/lib/types'

export type TwrMwrSummary = {
  twrCumulative: number | null
  twrYtd: number | null
  twr1Y: number | null
  mwrXirr: number | null
}

export type DrawdownDetail = {
  maxDrawdown: number | null
  peakDate: string | null
  troughDate: string | null
  recoveryDate: string | null
  isRecovered: boolean
}

export type RelativePerformanceSummary = {
  my3M: number | null
  spy3M: number | null
  alpha3M: number | null
  my6M: number | null
  spy6M: number | null
  alpha6M: number | null
  my1Y: number | null
  spy1Y: number | null
  alpha1Y: number | null
}

export type PreviousDecemberAssetChange = {
  amount: number | null
  rate: number | null
  baseDate: string | null
  baseAssets: number | null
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

function subtractMonthsYmd(ymd: string, months: number) {
  const date = parseYmdToUtcDate(ymd)
  date.setUTCMonth(date.getUTCMonth() - months)
  return formatUtcDateToYmd(date)
}

function subtractYearsYmd(ymd: string, years: number) {
  const date = parseYmdToUtcDate(ymd)
  date.setUTCFullYear(date.getUTCFullYear() - years)
  return formatUtcDateToYmd(date)
}

function getNearestSnapshotOnOrBefore(
  snapshots: AssetSnapshot[],
  targetDate: string
): AssetSnapshot | null {
  let candidate: AssetSnapshot | null = null

  for (const snapshot of snapshots) {
    if (snapshot.snapshot_date <= targetDate) {
      candidate = snapshot
    } else {
      break
    }
  }

  return candidate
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
  const base = parseYmdToUtcDate(date)

  for (let i = 0; i <= maxLookbackDays; i++) {
    const d = new Date(base)
    d.setUTCDate(d.getUTCDate() - i)
    const key = formatUtcDateToYmd(d)
    const value = benchmarkMap.get(key)

    if (value !== undefined) {
      return value
    }
  }

  return null
}

function calculateSubperiodReturn(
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

export function calculateTwrSummary(
  snapshots: AssetSnapshot[]
): TwrMwrSummary {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length < 2) {
    return {
      twrCumulative: null,
      twrYtd: null,
      twr1Y: null,
      mwrXirr: null,
    }
  }

  const subReturns: { date: string; value: number }[] = []

  for (let i = 1; i < sorted.length; i++) {
    const ret = calculateSubperiodReturn(sorted[i - 1], sorted[i])
    if (ret !== null) {
      subReturns.push({ date: sorted[i].snapshot_date, value: ret })
    }
  }

  const twrCumulative =
    subReturns.length > 0
      ? subReturns.reduce((acc, r) => acc * (1 + r.value), 1) - 1
      : null

  const latestDate = sorted[sorted.length - 1].snapshot_date
  const latestYear = latestDate.slice(0, 4)

  const ytdReturns = subReturns.filter((r) => r.date.startsWith(latestYear))
  const twrYtd =
    ytdReturns.length > 0
      ? ytdReturns.reduce((acc, r) => acc * (1 + r.value), 1) - 1
      : null

  const oneYearAgo = subtractYearsYmd(latestDate, 1)
  const oneYearReturns = subReturns.filter((r) => r.date >= oneYearAgo)
  const twr1Y =
    oneYearReturns.length > 0
      ? oneYearReturns.reduce((acc, r) => acc * (1 + r.value), 1) - 1
      : null

  return {
    twrCumulative,
    twrYtd,
    twr1Y,
    mwrXirr: calculateXirrFromSnapshots(sorted),
  }
}

function xnpv(rate: number, cashflows: { date: string; amount: number }[]) {
  const firstDate = parseYmdToUtcDate(cashflows[0].date).getTime()

  return cashflows.reduce((sum, cf) => {
    const currentDate = parseYmdToUtcDate(cf.date).getTime()
    const years = (currentDate - firstDate) / (1000 * 60 * 60 * 24 * 365.25)
    return sum + cf.amount / Math.pow(1 + rate, years)
  }, 0)
}

function calculateXirrFromSnapshots(snapshots: AssetSnapshot[]): number | null {
  if (snapshots.length < 2) return null

  const sorted = sortSnapshotsAsc(snapshots)
  const cashflows: { date: string; amount: number }[] = []

  const first = sorted[0]
  cashflows.push({
    date: first.snapshot_date,
    amount: -Number(first.total_assets),
  })

  for (let i = 1; i < sorted.length; i++) {
    const s = sorted[i]
    const netFlow = Number(s.deposit_amount) - Number(s.withdrawal_amount)

    if (netFlow !== 0) {
      cashflows.push({
        date: s.snapshot_date,
        amount: -netFlow,
      })
    }
  }

  const last = sorted[sorted.length - 1]
  cashflows.push({
    date: last.snapshot_date,
    amount: Number(last.total_assets),
  })

  let low = -0.9999
  let high = 10

  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2
    const val = xnpv(mid, cashflows)

    if (Math.abs(val) < 1e-7) {
      return mid
    }

    if (val > 0) {
      low = mid
    } else {
      high = mid
    }
  }

  return (low + high) / 2
}

export function calculateDrawdownDetail(
  snapshots: AssetSnapshot[]
): DrawdownDetail {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length < 2) {
    return {
      maxDrawdown: null,
      peakDate: null,
      troughDate: null,
      recoveryDate: null,
      isRecovered: false,
    }
  }

  let peakValue = Number(sorted[0].total_assets)
  let peakDate = sorted[0].snapshot_date

  let maxDrawdown = 0
  let troughDate: string | null = null
  let mddPeakDate: string | null = null

  for (const s of sorted) {
    const value = Number(s.total_assets)

    if (value > peakValue) {
      peakValue = value
      peakDate = s.snapshot_date
    }

    const dd = (value - peakValue) / peakValue

    if (dd < maxDrawdown) {
      maxDrawdown = dd
      troughDate = s.snapshot_date
      mddPeakDate = peakDate
    }
  }

  let recoveryDate: string | null = null
  let isRecovered = false

  if (mddPeakDate && troughDate) {
    const peakSnapshot = sorted.find((s) => s.snapshot_date === mddPeakDate)
    const peakAssets = peakSnapshot ? Number(peakSnapshot.total_assets) : null

    if (peakAssets !== null) {
      const afterTrough = sorted.filter((s) => s.snapshot_date > troughDate)
      const recovery = afterTrough.find(
        (s) => Number(s.total_assets) >= peakAssets
      )

      if (recovery) {
        recoveryDate = recovery.snapshot_date
        isRecovered = true
      }
    }
  }

  return {
    maxDrawdown: maxDrawdown === 0 ? null : maxDrawdown,
    peakDate: mddPeakDate,
    troughDate,
    recoveryDate,
    isRecovered,
  }
}

export function calculatePreviousDecemberAssetChange(
  snapshots: AssetSnapshot[]
): PreviousDecemberAssetChange {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length === 0) {
    return {
      amount: null,
      rate: null,
      baseDate: null,
      baseAssets: null,
    }
  }

  const latest = sorted[sorted.length - 1]
  const previousYear = String(Number(latest.snapshot_date.slice(0, 4)) - 1)
  const targetDate = `${previousYear}-12-31`
  const base = getNearestSnapshotOnOrBefore(sorted, targetDate)

  if (!base || !base.snapshot_date.startsWith(previousYear)) {
    return {
      amount: null,
      rate: null,
      baseDate: null,
      baseAssets: null,
    }
  }

  const latestAssets = Number(latest.total_assets)
  const baseAssets = Number(base.total_assets)

  return {
    amount: latestAssets - baseAssets,
    rate: baseAssets > 0 ? latestAssets / baseAssets - 1 : null,
    baseDate: base.snapshot_date,
    baseAssets,
  }
}

export function calculateProjectedAsset(
  snapshots: AssetSnapshot[],
  targetDate: string
): number | null {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length < 2 || !targetDate) {
    return null
  }

  const latest = sorted[sorted.length - 1]
  if (targetDate <= latest.snapshot_date) {
    return Number(latest.total_assets)
  }

  const twr = calculateTwrSummary(sorted)
  if (twr.twrCumulative === null) {
    return null
  }

  const first = sorted[0]
  const startDate = parseYmdToUtcDate(first.snapshot_date).getTime()
  const latestDate = parseYmdToUtcDate(latest.snapshot_date).getTime()
  const historyYears = (latestDate - startDate) / (1000 * 60 * 60 * 24 * 365.25)

  if (historyYears <= 0) {
    return null
  }

  const annualizedReturn = Math.pow(1 + twr.twrCumulative, 1 / historyYears) - 1
  const futureDate = parseYmdToUtcDate(targetDate).getTime()
  const futureYears = (futureDate - latestDate) / (1000 * 60 * 60 * 24 * 365.25)

  if (futureYears <= 0) {
    return Number(latest.total_assets)
  }

  return Number(latest.total_assets) * Math.pow(1 + annualizedReturn, futureYears)
}

function calculateSimpleReturn(start: number, end: number) {
  if (start <= 0) return null
  return end / start - 1
}

export function calculateRelativePerformance(
  snapshots: AssetSnapshot[],
  benchmarks: BenchmarkPrice[]
): RelativePerformanceSummary {
  const sortedSnapshots = sortSnapshotsAsc(snapshots)
  const sortedBenchmarks = sortBenchmarksAsc(benchmarks)

  if (sortedSnapshots.length === 0 || sortedBenchmarks.length === 0) {
    return {
      my3M: null,
      spy3M: null,
      alpha3M: null,
      my6M: null,
      spy6M: null,
      alpha6M: null,
      my1Y: null,
      spy1Y: null,
      alpha1Y: null,
    }
  }

  const benchmarkMap = buildBenchmarkMap(sortedBenchmarks)
  const latestSnapshot = sortedSnapshots[sortedSnapshots.length - 1]
  const latestDate = latestSnapshot.snapshot_date

  const calcWindow = (months: number) => {
    const startDate = subtractMonthsYmd(latestDate, months)
    const startSnapshot = getNearestSnapshotOnOrBefore(sortedSnapshots, startDate)
    const endSnapshot = latestSnapshot

    if (!startSnapshot) {
      return { my: null, spy: null, alpha: null }
    }

    const my = calculateSimpleReturn(
      Number(startSnapshot.total_assets),
      Number(endSnapshot.total_assets)
    )

    const spyStart = getBenchmarkNearDate(benchmarkMap, startSnapshot.snapshot_date)
    const spyEnd = getBenchmarkNearDate(benchmarkMap, endSnapshot.snapshot_date)

    const spy =
      spyStart !== null && spyEnd !== null
        ? calculateSimpleReturn(spyStart, spyEnd)
        : null

    return {
      my,
      spy,
      alpha: my !== null && spy !== null ? my - spy : null,
    }
  }

  const r3 = calcWindow(3)
  const r6 = calcWindow(6)

  const oneYearAgo = subtractYearsYmd(latestDate, 1)
  const start1Y = getNearestSnapshotOnOrBefore(sortedSnapshots, oneYearAgo)

  let my1Y: number | null = null
  let spy1Y: number | null = null
  let alpha1Y: number | null = null

  if (start1Y) {
    my1Y = calculateSimpleReturn(
      Number(start1Y.total_assets),
      Number(latestSnapshot.total_assets)
    )

    const spyStart = getBenchmarkNearDate(benchmarkMap, start1Y.snapshot_date)
    const spyEnd = getBenchmarkNearDate(benchmarkMap, latestSnapshot.snapshot_date)

    spy1Y =
      spyStart !== null && spyEnd !== null
        ? calculateSimpleReturn(spyStart, spyEnd)
        : null

    alpha1Y = my1Y !== null && spy1Y !== null ? my1Y - spy1Y : null
  }

  return {
    my3M: r3.my,
    spy3M: r3.spy,
    alpha3M: r3.alpha,
    my6M: r6.my,
    spy6M: r6.spy,
    alpha6M: r6.alpha,
    my1Y,
    spy1Y,
    alpha1Y,
  }
}
