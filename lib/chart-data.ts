import type { AssetSnapshot, BenchmarkPrice } from '@/lib/types'

export type PeriodFilter = 'all' | 'ytd' | '1y' | '5y' | 'custom'

type ChartPoint = {
  date: string
  totalAssets: number
  spy: number | null
  normalizedAsset: number | null
  normalizedSPY: number | null
}

export function buildAssetChartData(
  snapshots: AssetSnapshot[],
  benchmarks: BenchmarkPrice[],
  _goal: any,
  period: PeriodFilter,
  customRange: { startDate?: string; endDate?: string }
): ChartPoint[] {
  if (!snapshots.length) return []

  // 1️⃣ 정렬
  const sorted = [...snapshots].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date)
  )

  // 2️⃣ SPY 월별 map (🔥 여기만 핵심 수정)
  const spyMap = new Map<string, number>()

  for (const b of benchmarks) {
    if (b.symbol === 'SPY') {
      const key = b.price_date.slice(0, 7)
      spyMap.set(key, (b as any).adjusted_close ?? b.close_price)
    }
  }

  // 3️⃣ forward fill
  let lastSPY: number | null = null

  const data = sorted.map((s) => {
    const key = s.snapshot_date.slice(0, 7)
    const spy = spyMap.get(key)

    if (spy !== undefined && spy !== null) {
      lastSPY = spy
    }

    return {
      date: s.snapshot_date,
      totalAssets: Number(s.total_assets),
      spy: lastSPY,
    }
  })

  // 4️⃣ 기준점 (기존 방식 그대로)
  const firstValid =
    data.find((d) => d.spy !== null) ?? data[0]

  const baseAsset = firstValid.totalAssets
  const baseSPY = firstValid.spy ?? 1

  // 5️⃣ 정규화
  const normalized = data.map((d) => ({
    ...d,
    normalizedAsset:
      baseAsset ? (d.totalAssets / baseAsset) * 100 : null,

    normalizedSPY:
      baseSPY && d.spy !== null
        ? (d.spy / baseSPY) * 100
        : null,
  }))

  // 6️⃣ 기간 필터
  if (period === 'all') return normalized

  const latestDate = new Date(normalized[normalized.length - 1].date)

  let startDate: Date | null = null

  if (period === 'ytd') {
    startDate = new Date(latestDate.getFullYear(), 0, 1)
  }

  if (period === '1y') {
    startDate = new Date(latestDate)
    startDate.setFullYear(startDate.getFullYear() - 1)
  }

  if (period === '5y') {
    startDate = new Date(latestDate)
    startDate.setFullYear(startDate.getFullYear() - 5)
  }

  if (period === 'custom' && customRange.startDate && customRange.endDate) {
    return normalized.filter((d) => {
      return (
        d.date >= customRange.startDate! &&
        d.date <= customRange.endDate!
      )
    })
  }

  if (!startDate) return normalized

  return normalized.filter((d) => {
    return new Date(d.date) >= startDate!
  })
}