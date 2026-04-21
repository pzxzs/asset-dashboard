type AlphaVantageDailyResponse = {
  'Time Series (Daily)'?: Record<
    string,
    {
      '1. open': string
      '2. high': string
      '3. low': string
      '4. close': string
      '5. volume': string
    }
  >
  Note?: string
  Information?: string
  'Error Message'?: string
}

export type BenchmarkRow = {
  symbol: string
  price_date: string
  close_price: number
  source: string
}

export async function fetchSPYDaily(): Promise<BenchmarkRow[]> {
  const apiKey = process.env.ALPHAVANTAGE_API_KEY

  if (!apiKey) {
    throw new Error('ALPHAVANTAGE_API_KEY가 없습니다.')
  }

  const url =
    `https://www.alphavantage.co/query` +
    `?function=TIME_SERIES_DAILY` +
    `&symbol=SPY` +
    `&outputsize=compact` +
    `&apikey=${apiKey}`

  const res = await fetch(url, { cache: 'no-store' })

  if (!res.ok) {
    throw new Error(`Alpha Vantage 요청 실패: ${res.status}`)
  }

  const json = (await res.json()) as AlphaVantageDailyResponse

  if (json.Note) {
    throw new Error(`Alpha Vantage 제한: ${json.Note}`)
  }

  if (json.Information) {
    throw new Error(`Alpha Vantage 정보: ${json.Information}`)
  }

  if (json['Error Message']) {
    throw new Error(`Alpha Vantage 오류: ${json['Error Message']}`)
  }

  const series = json['Time Series (Daily)']
  if (!series) {
    throw new Error('일별 시계열 데이터가 없습니다.')
  }

  const rows = Object.entries(series).map(([date, values]) => ({
    symbol: 'SPY',
    price_date: date,
    close_price: Number(values['4. close']),
    source: 'alphavantage-spy',
  }))

  return rows.sort((a, b) => a.price_date.localeCompare(b.price_date))
}