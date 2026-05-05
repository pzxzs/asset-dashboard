type AlphaVantageMonthlyResponse = {
  'Monthly Adjusted Time Series'?: Record<
    string,
    {
      '4. close': string
      '5. adjusted close': string
    }
  >
}

export type BenchmarkRow = {
  symbol: string
  price_date: string
  close_price: number
  adjusted_close: number
  source: string
}

export async function fetchSPYMonthly(): Promise<BenchmarkRow[]> {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY

  const url =
    `https://www.alphavantage.co/query` +
    `?function=TIME_SERIES_MONTHLY_ADJUSTED` + // 🔥 핵심 변경
    `&symbol=SPY` +
    `&apikey=${apiKey}`

  const res = await fetch(url, { cache: 'no-store' })
  const json = (await res.json()) as AlphaVantageMonthlyResponse

  const series = json['Monthly Adjusted Time Series']
  if (!series) throw new Error('데이터 없음')

  return Object.entries(series).map(([date, v]) => ({
    symbol: 'SPY',
    price_date: date,
    close_price: Number(v['4. close']),
    adjusted_close: Number(v['5. adjusted close']), // 🔥 핵심
    source: 'alphavantage-adjusted',
  }))
}