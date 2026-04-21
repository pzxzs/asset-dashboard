import { supabase } from '@/lib/supabase'
import type { AssetSnapshot, Goal } from '@/lib/types'

type UpsertGoalInput = {
  userId: string
  goalId?: string | null
  goalName: string
  startDate: string
  targetDate: string
  startAsset: number
  targetAsset: number
  growthMode: 'linear' | 'compound'
}

export async function getMyGoal() {
  const { data, error } = await supabase
    .from('goals')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  return { data: (data ?? null) as Goal | null, error }
}

export async function upsertGoal(input: UpsertGoalInput) {
  if (input.goalId) {
    return await supabase
      .from('goals')
      .update({
        goal_name: input.goalName,
        start_date: input.startDate,
        target_date: input.targetDate,
        start_asset: input.startAsset,
        target_asset: input.targetAsset,
        growth_mode: input.growthMode,
      })
      .eq('id', input.goalId)
  }

  return await supabase.from('goals').insert({
    user_id: input.userId,
    goal_name: input.goalName,
    start_date: input.startDate,
    target_date: input.targetDate,
    start_asset: input.startAsset,
    target_asset: input.targetAsset,
    growth_mode: input.growthMode,
  })
}

type GoalProgress = {
  progressRate: number | null
  remainingAmount: number | null
  daysLeft: number | null
  onTrackRate: number | null
  estimatedTargetDate: string | null
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function calculateGoalProgress(
  goal: Goal | null,
  snapshots: AssetSnapshot[]
): GoalProgress {
  if (!goal || snapshots.length === 0) {
    return {
      progressRate: null,
      remainingAmount: null,
      daysLeft: null,
      onTrackRate: null,
      estimatedTargetDate: null,
    }
  }

  const sorted = [...snapshots].sort(
    (a, b) =>
      new Date(a.snapshot_date).getTime() - new Date(b.snapshot_date).getTime()
  )

  const latest = sorted[sorted.length - 1]
  const latestAsset = Number(latest.total_assets)
  const startAsset = Number(goal.start_asset)
  const targetAsset = Number(goal.target_asset)

  const totalGap = targetAsset - startAsset
  const achievedGap = latestAsset - startAsset

  const progressRate =
    totalGap > 0 ? clamp(achievedGap / totalGap, 0, 1.5) : null
  const remainingAmount = targetAsset - latestAsset

  const today = new Date()
  const targetDate = new Date(goal.target_date)
  const daysLeft = Math.ceil(
    (targetDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  )

  const startDate = new Date(goal.start_date)
  const totalDays = Math.max(
    1,
    Math.ceil(
      (targetDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)
    )
  )
  const elapsedDays = Math.max(
    0,
    Math.ceil((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24))
  )

  const plannedRate = clamp(elapsedDays / totalDays, 0, 1.5)
  const onTrackRate =
    progressRate !== null && plannedRate > 0 ? progressRate / plannedRate : null

  let estimatedTargetDate: string | null = null

  if (sorted.length >= 2) {
    const first = sorted[0]
    const firstDate = new Date(first.snapshot_date)
    const latestDate = new Date(latest.snapshot_date)

    const elapsedMs = latestDate.getTime() - firstDate.getTime()
    const elapsedDaysForTrend = elapsedMs / (1000 * 60 * 60 * 24)
    const assetGrowth = latestAsset - Number(first.total_assets)

    if (elapsedDaysForTrend > 0 && assetGrowth > 0 && remainingAmount > 0) {
      const dailyGrowth = assetGrowth / elapsedDaysForTrend
      const neededDays = Math.ceil(remainingAmount / dailyGrowth)

      const estimated = new Date(latestDate)
      estimated.setDate(estimated.getDate() + neededDays)
      estimatedTargetDate = estimated.toISOString().slice(0, 10)
    }
  }

  return {
    progressRate,
    remainingAmount,
    daysLeft,
    onTrackRate,
    estimatedTargetDate,
  }
}