import type { AssetSnapshot } from '@/lib/types'

export type MonthlyReturnRow = {
  month: string
  periodReturn: number | null
  realizedPnlSum: number
  startAssets: number | null
  endAssets: number | null
}

export type YearlyReturnRow = {
  year: string
  periodReturn: number | null
  realizedPnlSum: number
  startAssets: number | null
  endAssets: number | null
}

function sortSnapshotsAsc(snapshots: AssetSnapshot[]) {
  return [...snapshots].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date)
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

export function buildMonthlyReturnTable(
  snapshots: AssetSnapshot[]
): MonthlyReturnRow[] {
  const sorted = sortSnapshotsAsc(snapshots)
  if (sorted.length < 2) return []

  const rows: MonthlyReturnRow[] = []

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1]
    const curr = sorted[i]

    const monthKey = curr.snapshot_date.slice(0, 7)

    rows.push({
      month: monthKey,
      periodReturn: calculatePeriodReturn(prev, curr),
      realizedPnlSum: Number(curr.realized_pnl),
      startAssets: Number(prev.total_assets),
      endAssets: Number(curr.total_assets),
    })
  }

  const grouped = new Map<string, MonthlyReturnRow[]>()

  for (const row of rows) {
    if (!grouped.has(row.month)) {
      grouped.set(row.month, [])
    }
    grouped.get(row.month)!.push(row)
  }

  const result: MonthlyReturnRow[] = []

  for (const [month, monthRows] of grouped.entries()) {
    let compounded = 1
    let hasValidReturn = false
    let realizedPnlSum = 0

    for (const row of monthRows) {
      realizedPnlSum += row.realizedPnlSum

      if (row.periodReturn !== null) {
        compounded *= 1 + row.periodReturn
        hasValidReturn = true
      }
    }

    result.push({
      month,
      periodReturn: hasValidReturn ? compounded - 1 : null,
      realizedPnlSum,
      startAssets: monthRows[0].startAssets,
      endAssets: monthRows[monthRows.length - 1].endAssets,
    })
  }

  return result.sort((a, b) => b.month.localeCompare(a.month))
}

export function buildYearlyReturnTable(
  snapshots: AssetSnapshot[]
): YearlyReturnRow[] {
  const monthlyRows = buildMonthlyReturnTable(snapshots)

  const grouped = new Map<string, MonthlyReturnRow[]>()

  for (const row of monthlyRows) {
    const year = row.month.slice(0, 4)

    if (!grouped.has(year)) {
      grouped.set(year, [])
    }
    grouped.get(year)!.push(row)
  }

  const result: YearlyReturnRow[] = []

  for (const [year, yearRows] of grouped.entries()) {
    let compounded = 1
    let hasValidReturn = false
    let realizedPnlSum = 0

    const sortedYearRows = [...yearRows].sort((a, b) =>
      a.month.localeCompare(b.month)
    )

    for (const row of sortedYearRows) {
      realizedPnlSum += row.realizedPnlSum

      if (row.periodReturn !== null) {
        compounded *= 1 + row.periodReturn
        hasValidReturn = true
      }
    }

    result.push({
      year,
      periodReturn: hasValidReturn ? compounded - 1 : null,
      realizedPnlSum,
      startAssets: sortedYearRows[0].startAssets,
      endAssets: sortedYearRows[sortedYearRows.length - 1].endAssets,
    })
  }

  return result.sort((a, b) => b.year.localeCompare(a.year))
}