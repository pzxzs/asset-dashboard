import { supabase } from '@/lib/supabase'
import type { AssetSnapshot } from '@/lib/types'

type CreateAssetSnapshotInput = {
  userId: string
  snapshotDate: string
  totalAssets: number
  realizedPnl: number
  depositAmount: number
  withdrawalAmount: number
  memo: string
}

type UpdateAssetSnapshotInput = {
  id: string
  snapshotDate: string
  totalAssets: number
  realizedPnl: number
  depositAmount: number
  withdrawalAmount: number
  memo: string
}

export async function createAssetSnapshot(input: CreateAssetSnapshotInput) {
  return await supabase.from('asset_snapshots').insert({
    user_id: input.userId,
    snapshot_date: input.snapshotDate,
    total_assets: input.totalAssets,
    realized_pnl: input.realizedPnl,
    deposit_amount: input.depositAmount,
    withdrawal_amount: input.withdrawalAmount,
    memo: input.memo,
  })
}

export async function updateAssetSnapshot(input: UpdateAssetSnapshotInput) {
  return await supabase
    .from('asset_snapshots')
    .update({
      snapshot_date: input.snapshotDate,
      total_assets: input.totalAssets,
      realized_pnl: input.realizedPnl,
      deposit_amount: input.depositAmount,
      withdrawal_amount: input.withdrawalAmount,
      memo: input.memo,
    })
    .eq('id', input.id)
}

export async function deleteAssetSnapshot(id: string) {
  return await supabase.from('asset_snapshots').delete().eq('id', id)
}

export async function getAssetSnapshots() {
  const { data, error } = await supabase
    .from('asset_snapshots')
    .select('*')
    .order('snapshot_date', { ascending: false })

  return { data: (data ?? []) as AssetSnapshot[], error }
}