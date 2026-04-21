import { supabase } from '@/lib/supabase'
import type { BenchmarkPrice } from '@/lib/types'

export async function getBenchmarkPrices(symbol = 'SPY') {
  const pageSize = 1000
  let from = 0
  let allRows: BenchmarkPrice[] = []

  while (true) {
    const to = from + pageSize - 1

    const { data, error } = await supabase
      .from('benchmark_prices')
      .select('*')
      .eq('symbol', symbol)
      .order('price_date', { ascending: true })
      .range(from, to)

    if (error) {
      return { data: [] as BenchmarkPrice[], error }
    }

    const rows = (data ?? []) as BenchmarkPrice[]
    allRows = [...allRows, ...rows]

    if (rows.length < pageSize) {
      break
    }

    from += pageSize
  }

  return { data: allRows, error: null }
}