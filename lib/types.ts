export type AssetSnapshot = {
  id: string
  user_id: string
  snapshot_date: string
  total_assets: number
  realized_pnl: number
  deposit_amount: number
  withdrawal_amount: number
  memo: string | null
  created_at: string
  updated_at: string
}

export type BenchmarkPrice = {
  id: string
  symbol: string
  price_date: string
  close_price: number
  source: string | null
  created_at: string
}

export type Goal = {
  id: string
  user_id: string
  goal_name: string
  start_date: string
  target_date: string
  start_asset: number
  target_asset: number
  growth_mode: 'linear' | 'compound'
  created_at: string
  updated_at: string
}