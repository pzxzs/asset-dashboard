import type { MonthlyReturnRow } from '@/lib/return-tables'

export type MonthlyCalendarCell = {
  month: string
  label: string
  periodReturn: number | null
  assetChangeAmount: number | null
}

export type YearCalendarBlock = {
  year: string
  cells: MonthlyCalendarCell[]
}

const MONTH_LABELS = [
  '1월',
  '2월',
  '3월',
  '4월',
  '5월',
  '6월',
  '7월',
  '8월',
  '9월',
  '10월',
  '11월',
  '12월',
]

export function buildMonthlyCalendarBlocks(
  monthlyRows: MonthlyReturnRow[]
): YearCalendarBlock[] {
  const yearMap = new Map<string, Map<string, MonthlyReturnRow>>()

  for (const row of monthlyRows) {
    const year = row.month.slice(0, 4)
    const month = row.month.slice(5, 7)

    if (!yearMap.has(year)) {
      yearMap.set(year, new Map())
    }

    yearMap.get(year)!.set(month, row)
  }

  const years = Array.from(yearMap.keys()).sort((a, b) => b.localeCompare(a))

  return years.map((year) => {
    const monthMap = yearMap.get(year)!

    const cells: MonthlyCalendarCell[] = Array.from({ length: 12 }).map(
      (_, index) => {
        const monthNumber = String(index + 1).padStart(2, '0')
        const row = monthMap.get(monthNumber)

        const assetChangeAmount =
          row?.startAssets !== null &&
          row?.startAssets !== undefined &&
          row?.endAssets !== null &&
          row?.endAssets !== undefined
            ? Number(row.endAssets) - Number(row.startAssets)
            : null

        return {
          month: `${year}-${monthNumber}`,
          label: MONTH_LABELS[index],
          periodReturn: row?.periodReturn ?? null,
          assetChangeAmount,
        }
      }
    )

    return {
      year,
      cells,
    }
  })
}