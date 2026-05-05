'use client'

import { Inter } from 'next/font/google'
import localFont from 'next/font/local'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import {
  TrendingUp,
  Calendar,
  PlusCircle,
  History,
  Wallet,
  LineChart,
  Coins,
  ChevronDown,
  Trash2,
  Edit2,
  AlertCircle,
  Settings2,
  ArrowLeftRight,
  ShieldAlert,
  Flag,
  Smile,
  LogOut,
  Target,
} from 'lucide-react'

import { getCurrentUser, signOut } from '@/lib/auth'
import {
  createAssetSnapshot,
  getAssetSnapshots,
  updateAssetSnapshot,
  deleteAssetSnapshot,
} from '@/lib/asset-snapshots'
import { getBenchmarkPrices } from '@/lib/benchmark'
import {
  calculatePerformanceSummary,
  formatCurrency,
  formatPercent,
} from '@/lib/performance'
import {
  buildAssetChartData,
  type PeriodFilter,
} from '@/lib/chart-data'
import { buildMonthlyReturnTable } from '@/lib/return-tables'
import {
  calculateDrawdownDetail,
  calculateProjectedAsset,
  calculatePreviousDecemberAssetChange,
  calculateTwrSummary,
} from '@/lib/advanced-performance'
import type { AssetSnapshot, BenchmarkPrice } from '@/lib/types'

const inter = Inter({
  subsets: ['latin'],
})

const pretendard = localFont({
  src: '../fonts/PretendardGOVVariable.woff2',
  weight: '100 900',
  display: 'swap',
})



type ChartMode = 'amount' | 'compare'

type DashboardChartMode = ChartMode | 'goal' | 'projection'

type GoalProjectionPoint = {
  date: string
  totalAssets: number | null
  normalizedAsset: number | null
  benchmarkClose: number | null
  normalizedBenchmark: number | null
  goalValue: number | null
  normalizedGoal: number | null
}

type AssetProjectionPoint = {
  date: string
  totalAssets: number | null
  normalizedAsset: number | null
  benchmarkClose: number | null
  normalizedBenchmark: number | null
  goalValue: number | null
  normalizedGoal: number | null
  projectedAssets: number | null
}

const chartPeriodOptions: { key: PeriodFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'ytd', label: 'YTD' },
  { key: '1y', label: '1Y' },
  { key: '5y', label: '5Y' },
  { key: 'custom', label: '직접입력' },
]

function getDefaultProjectionMonth() {
  const date = new Date()
  date.setMonth(date.getMonth() + 12)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function getDefaultGoalTargetMonth() {
  const date = new Date()
  date.setFullYear(date.getFullYear() + 5)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function getMonthEndDate(yearMonth: string) {
  if (!yearMonth) return ''
  const [year, month] = yearMonth.split('-').map(Number)
  if (!year || !month) return ''
  const lastDay = new Date(year, month, 0)
  return `${lastDay.getFullYear()}-${String(lastDay.getMonth() + 1).padStart(2, '0')}-${String(lastDay.getDate()).padStart(2, '0')}`
}

function parseYmdToDate(ymd: string) {
  const [year, month, day] = ymd.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function formatDateToYmd(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatYearMonthLabel(yearMonth: string | null) {
  if (!yearMonth) return '-'
  const [year, month] = yearMonth.split('-')
  return `${Number(year)}년 ${Number(month)}월`
}

function sortSnapshotsAsc(snapshots: AssetSnapshot[]) {
  return [...snapshots].sort((a, b) =>
    a.snapshot_date.localeCompare(b.snapshot_date)
  )
}

function buildGoalProjectionData(
  snapshots: AssetSnapshot[],
  targetMonth: string,
  targetAsset: number
): {
  data: GoalProjectionPoint[]
  requiredAnnualGrowthRate: number | null
  currentAnnualGrowthRate: number | null
  estimatedMonth: string | null
  message: string
} {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length < 2) {
    return {
      data: [],
      requiredAnnualGrowthRate: null,
      currentAnnualGrowthRate: null,
      estimatedMonth: null,
      message: '최소 2개 이상의 자산 기록이 필요합니다.',
    }
  }

  if (!targetMonth || targetAsset <= 0) {
    return {
      data: [],
      requiredAnnualGrowthRate: null,
      currentAnnualGrowthRate: null,
      estimatedMonth: null,
      message: '목표 연월과 목표 자산을 입력하세요.',
    }
  }

  const first = sorted[0]
  const latest = sorted[sorted.length - 1]

  const firstAsset = Number(first.total_assets)
  const latestAsset = Number(latest.total_assets)

  if (firstAsset <= 0 || latestAsset <= 0) {
    return {
      data: [],
      requiredAnnualGrowthRate: null,
      currentAnnualGrowthRate: null,
      estimatedMonth: null,
      message: '자산이 0보다 커야 계산할 수 있습니다.',
    }
  }

  const firstDate = parseYmdToDate(first.snapshot_date)
  const latestDate = parseYmdToDate(latest.snapshot_date)
  const targetDate = parseYmdToDate(getMonthEndDate(targetMonth))

  const historyYears =
    (latestDate.getTime() - firstDate.getTime()) /
    (1000 * 60 * 60 * 24 * 365.25)

  const targetYears =
    (targetDate.getTime() - firstDate.getTime()) /
    (1000 * 60 * 60 * 24 * 365.25)

  if (historyYears <= 0) {
    return {
      data: [],
      requiredAnnualGrowthRate: null,
      currentAnnualGrowthRate: null,
      estimatedMonth: null,
      message: '기록 기간이 더 필요합니다.',
    }
  }

  if (targetYears <= 0) {
    return {
      data: [],
      requiredAnnualGrowthRate: null,
      currentAnnualGrowthRate: null,
      estimatedMonth: null,
      message: '목표 연월은 기록 시작 월보다 뒤여야 합니다.',
    }
  }

  const { cagr } = calculatePerformanceSummary(snapshots)
  const currentAnnualGrowthRate = cagr

  const requiredAnnualGrowthRate =
    Math.pow(targetAsset / firstAsset, 1 / targetYears) - 1

  let estimatedMonth: string | null = null

  if (latestAsset >= targetAsset) {
    estimatedMonth = latest.snapshot_date.slice(0, 7)
  } else if (currentAnnualGrowthRate !== null && currentAnnualGrowthRate > 0) {
    const yearsToTarget =
      Math.log(targetAsset / latestAsset) /
      Math.log(1 + currentAnnualGrowthRate)

    const estimatedDate = new Date(latestDate)
    estimatedDate.setMonth(
      estimatedDate.getMonth() + Math.ceil(yearsToTarget * 12)
    )
    estimatedMonth = formatDateToYmd(estimatedDate).slice(0, 7)
  }

  const historyData: GoalProjectionPoint[] = sorted.map((snapshot) => {
    const currentDate = parseYmdToDate(snapshot.snapshot_date)
    const progress =
      (currentDate.getTime() - firstDate.getTime()) /
      (targetDate.getTime() - firstDate.getTime())
    const clampedProgress = Math.max(0, Math.min(progress, 1))

    return {
      date: snapshot.snapshot_date,
      totalAssets: Number(snapshot.total_assets),
      normalizedAsset: null,
      benchmarkClose: null,
      normalizedBenchmark: null,
      goalValue:
        firstAsset * Math.pow(targetAsset / firstAsset, clampedProgress),
      normalizedGoal: null,
    }
  })

  const futureGoalData: GoalProjectionPoint[] = []

  const latestMonthDate = new Date(latestDate)
  latestMonthDate.setDate(1)

  const targetMonthDate = new Date(targetDate)
  targetMonthDate.setDate(1)

  const cursor = new Date(latestMonthDate)
  cursor.setMonth(cursor.getMonth() + 1)

  while (cursor <= targetMonthDate) {
  const cursorMonthEnd = parseYmdToDate(
    getMonthEndDate(formatDateToYmd(cursor).slice(0, 7))
  )

  const progress =
    (cursorMonthEnd.getTime() - firstDate.getTime()) /
    (targetDate.getTime() - firstDate.getTime())

  const clampedProgress = Math.max(0, Math.min(progress, 1))

  futureGoalData.push({
    date: getMonthEndDate(formatDateToYmd(cursor).slice(0, 7)),
    totalAssets: null,
    normalizedAsset: null,
    benchmarkClose: null,
    normalizedBenchmark: null,
    goalValue:
      firstAsset * Math.pow(targetAsset / firstAsset, clampedProgress),
    normalizedGoal: null,
  })

  cursor.setMonth(cursor.getMonth() + 1)
}

  return {
    data: [...historyData, ...futureGoalData],
    requiredAnnualGrowthRate,
    currentAnnualGrowthRate,
    estimatedMonth,
    message: estimatedMonth
      ? `${formatYearMonthLabel(estimatedMonth)} 도달 예상`
      : '현재 추세가 상승이 아니라 도달 예상 월을 계산하기 어렵습니다.',
  }
}

function buildAssetProjectionData(
  snapshots: AssetSnapshot[],
  targetMonth: string
): {
  data: AssetProjectionPoint[]
  projectedAsset: number | null
  message: string
} {
  const sorted = sortSnapshotsAsc(snapshots)

  if (sorted.length < 2) {
    return {
      data: [],
      projectedAsset: null,
      message: '최소 2개 이상의 자산 기록이 필요합니다.',
    }
  }

  if (!targetMonth) {
    return {
      data: [],
      projectedAsset: null,
      message: '예상 연월을 입력하세요.',
    }
  }

  const latest = sorted[sorted.length - 1]
  const latestDate = parseYmdToDate(latest.snapshot_date)
  const targetDate = getMonthEndDate(targetMonth)

  if (!targetDate) {
    return {
      data: [],
      projectedAsset: null,
      message: '예상 연월을 입력하세요.',
    }
  }

  if (targetDate <= latest.snapshot_date) {
    return {
      data: sorted.map((snapshot) => ({
  date: snapshot.snapshot_date,
  totalAssets: Number(snapshot.total_assets),
  normalizedAsset: null,
  benchmarkClose: null,
  normalizedBenchmark: null,
  goalValue: null,
  normalizedGoal: null,
  projectedAssets: null,
})),
      projectedAsset: Number(latest.total_assets),
      message: '예상 연월은 최신 기록 월보다 뒤여야 그래프를 그릴 수 있습니다.',
    }
  }

  const historyData: AssetProjectionPoint[] = sorted.map((snapshot) => {
    const isLatest = snapshot.id === latest.id

    return {
  date: snapshot.snapshot_date,
  totalAssets: Number(snapshot.total_assets),
  normalizedAsset: null,
  benchmarkClose: null,
  normalizedBenchmark: null,
  goalValue: null,
  normalizedGoal: null,
  projectedAssets: isLatest ? Number(snapshot.total_assets) : null,
}
  })

  const futureData: AssetProjectionPoint[] = []

  const latestMonthDate = new Date(latestDate)
  latestMonthDate.setDate(1)

  const targetMonthDate = parseYmdToDate(targetDate)
  targetMonthDate.setDate(1)

  const cursor = new Date(latestMonthDate)
  cursor.setMonth(cursor.getMonth() + 1)

  while (cursor <= targetMonthDate) {
    const monthEnd = getMonthEndDate(formatDateToYmd(cursor).slice(0, 7))
    const value = calculateProjectedAsset(snapshots, monthEnd)

    futureData.push({
  date: monthEnd,
  totalAssets: null,
  normalizedAsset: null,
  benchmarkClose: null,
  normalizedBenchmark: null,
  goalValue: null,
  normalizedGoal: null,
  projectedAssets: value,
})

    cursor.setMonth(cursor.getMonth() + 1)
  }

  return {
    data: [...historyData, ...futureData],
    projectedAsset: calculateProjectedAsset(snapshots, targetDate),
    message: `${Number(targetDate.slice(0, 4))}년 ${Number(targetDate.slice(5, 7))}월 말 예상 자산`,
  }
}

function StatBox({ title, value, sub, tone = 'default', icon: Icon }: any) {
  const toneClass =
    tone === 'green'
      ? 'text-emerald-600'
      : tone === 'navy'
        ? 'text-blue-800'
        : tone === 'red'
          ? 'text-rose-500'
          : 'text-slate-900'

  return (
    <div className="rounded-3xl border border-[#e5e8eb] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-all md:p-6">
      <div className="mb-4 flex items-center gap-2">
        {Icon && <Icon size={18} className="text-slate-400" />}
        <span className="text-sm font-medium text-slate-500">{title}</span>
      </div>
      <div className={`text-2xl font-bold tracking-[-0.02em] md:text-3xl ${toneClass}`}>
        {value}
      </div>
      {sub && <div className="mt-2 text-sm font-medium text-slate-400">{sub}</div>}
    </div>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<PeriodFilter>('all')
  const [chartMode, setChartMode] = useState<DashboardChartMode>('amount')

  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [expandedYears, setExpandedYears] = useState<string[]>([])
  const formRef = useRef<HTMLDivElement | null>(null)

  const [snapshots, setSnapshots] = useState<AssetSnapshot[]>([])
  const [benchmarks, setBenchmarks] = useState<BenchmarkPrice[]>([])

  const previousMonthChange = useMemo(() => {
    if (snapshots.length < 2) {
      return { amount: null, baseAssets: null }
    }

    const sorted = [...snapshots].sort((a, b) =>
      a.snapshot_date.localeCompare(b.snapshot_date)
    )

    const latest = sorted[sorted.length - 1]
    const prev = sorted[sorted.length - 2]

    return {
      amount: Number(latest.total_assets) - Number(prev.total_assets),
      baseAssets: Number(prev.total_assets),
    }
  }, [snapshots])

  const [editingSnapshotId, setEditingSnapshotId] = useState<string | null>(null)
  const [snapshotDate, setSnapshotDate] = useState('')
  const [snapshotMonth, setSnapshotMonth] = useState('')
  const [totalAssets, setTotalAssets] = useState('')
  const [realizedPnl, setRealizedPnl] = useState('')
  const [depositAmount, setDepositAmount] = useState('')
  const [withdrawalAmount, setWithdrawalAmount] = useState('')

  const [goalTargetMonth, setGoalTargetMonth] = useState(() => {
    if (typeof window === 'undefined') return getDefaultGoalTargetMonth()
    return window.localStorage.getItem('goalTargetMonth') || getDefaultGoalTargetMonth()
  })

  const [goalTargetAsset, setGoalTargetAsset] = useState(() => {
    if (typeof window === 'undefined') return ''
    return window.localStorage.getItem('goalTargetAsset') || ''
  })

  const [projectionMonth, setProjectionMonth] = useState(() => {
    if (typeof window === 'undefined') {
      return getDefaultProjectionMonth()
    }

    return window.localStorage.getItem('projectionMonth') || getDefaultProjectionMonth()
  })

  const projectionMonthInputRef = useRef<HTMLInputElement | null>(null)
  const [message, setMessage] = useState('')

  const handleLogout = async () => {
    await signOut()
    router.push('/login')
    router.refresh()
  }

  const formatNumberInput = (value: string) => {
    if (!value) return ''

    const isNegative = value.startsWith('-')
    const digits = value.replace(/[^0-9]/g, '')

    if (!digits) return isNegative ? '-' : ''

    const formatted = Number(digits).toLocaleString('ko-KR')
    return isNegative ? `-${formatted}` : formatted
  }

  const parseNumberInput = (value: string, allowNegative = false) => {
    const cleaned = value.replace(/,/g, '')

    if (allowNegative) {
      const isNegative = cleaned.startsWith('-')
      const digits = cleaned.replace(/[^0-9]/g, '')
      return isNegative ? `-${digits}` : digits
    }

    return cleaned.replace(/[^0-9]/g, '')
  }

  const summary = calculatePerformanceSummary(snapshots)
  const twr = calculateTwrSummary(snapshots)
  const drawdown = calculateDrawdownDetail(snapshots)
  const previousDecemberChange = calculatePreviousDecemberAssetChange(snapshots)

  const projectedAsset = useMemo(
    () => calculateProjectedAsset(snapshots, getMonthEndDate(projectionMonth)),
    [snapshots, projectionMonth]
  )

  const chartData = useMemo(
    () =>
      buildAssetChartData(snapshots, benchmarks, null, period, {
        startDate: customStartDate,
        endDate: customEndDate,
      }),
    [snapshots, benchmarks, period, customStartDate, customEndDate]
  )

  const goalProjection = useMemo(
    () =>
      buildGoalProjectionData(
        snapshots,
        goalTargetMonth,
        Number(parseNumberInput(goalTargetAsset) || 0)
      ),
    [snapshots, goalTargetMonth, goalTargetAsset]
  )

  const assetProjection = useMemo(
    () => buildAssetProjectionData(snapshots, projectionMonth),
    [snapshots, projectionMonth]
  )

  const visibleChartData =
    chartMode === 'goal'
      ? goalProjection.data
      : chartMode === 'projection'
        ? assetProjection.data
        : chartData

  const monthlyRows = useMemo(() => buildMonthlyReturnTable(snapshots), [snapshots])

  const availableYears = useMemo(() => {
    const years = snapshots.map((s) => s.snapshot_date.slice(0, 4))
    return Array.from(new Set(years)).sort((a, b) => b.localeCompare(a))
  }, [snapshots])

  const yearlyRealizedPnlMap = useMemo(() => {
    return snapshots.reduce<Record<string, number>>((acc, snapshot) => {
      const year = snapshot.snapshot_date.slice(0, 4)
      acc[year] = (acc[year] || 0) + Number(snapshot.realized_pnl || 0)
      return acc
    }, {})
  }, [snapshots])

  const cumulativeRealizedPnl = useMemo(
    () => snapshots.reduce((acc, s) => acc + Number(s.realized_pnl || 0), 0),
    [snapshots]
  )

  useEffect(() => {
    if (projectionMonth) {
      window.localStorage.setItem('projectionMonth', projectionMonth)
    }
  }, [projectionMonth])

  useEffect(() => {
    window.localStorage.setItem('goalTargetMonth', goalTargetMonth)
  }, [goalTargetMonth])

  useEffect(() => {
    window.localStorage.setItem('goalTargetAsset', goalTargetAsset)
  }, [goalTargetAsset])

  useEffect(() => {
    const init = async () => {
      try {
        const { user } = await getCurrentUser()
        if (!user) {
          router.push('/login')
          return
        }
        setUserId(user.id)
        await refreshData()
        setLoading(false)
      } catch (error) {
        setLoading(false)
      }
    }
    init()
  }, [router])

  const refreshData = async () => {
const [s, spy] = await Promise.all([
  getAssetSnapshots(),
  getBenchmarkPrices('SPY'),
])

setBenchmarks(spy.data || [])

const snapshotData = s.data || []

setSnapshots(snapshotData)

setBenchmarks(spy.data || [])

    if (snapshotData.length > 0 && expandedYears.length === 0) {
      const sortedSnapshots = [...snapshotData].sort((a, b) =>
        b.snapshot_date.localeCompare(a.snapshot_date)
      )
      const latestYear = sortedSnapshots[0]?.snapshot_date?.substring(0, 4)
      if (latestYear) {
        setExpandedYears([latestYear])
      }
    }
  }

  const handleMonthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setSnapshotMonth(val)

    if (!val) {
      setSnapshotDate('')
      return
    }

    setSnapshotDate(getMonthEndDate(val))
  }

  const toggleYear = (year: string) => {
    setExpandedYears((prev) =>
      prev.includes(year) ? prev.filter((y) => y !== year) : [...prev, year]
    )
  }

  const handleSubmit = async (e: any) => {
    e.preventDefault()
    setMessage('저장 중...')

    const input = {
      userId: userId!,
      snapshotDate,
      totalAssets: Number(parseNumberInput(totalAssets) || 0),
      realizedPnl: Number(parseNumberInput(realizedPnl, true) || 0),
      depositAmount: Number(parseNumberInput(depositAmount) || 0),
      withdrawalAmount: Number(parseNumberInput(withdrawalAmount) || 0),
      memo: '',
    }

    const { error } = editingSnapshotId
      ? await updateAssetSnapshot({ id: editingSnapshotId, ...input })
      : await createAssetSnapshot(input)

    if (error) {
      alert(`오류: ${error.message}`)
      return
    }

    await refreshData()
    resetForm()
    setMessage('반영되었습니다.')
    setTimeout(() => setMessage(''), 3000)
  }

  const resetForm = () => {
    setEditingSnapshotId(null)
    setSnapshotDate('')
    setSnapshotMonth('')
    setTotalAssets('')
    setRealizedPnl('')
    setDepositAmount('')
    setWithdrawalAmount('')
  }

  const handleEditSnapshot = (item: AssetSnapshot) => {
    setEditingSnapshotId(item.id)
    setSnapshotDate(item.snapshot_date)
    setSnapshotMonth(item.snapshot_date.slice(0, 7))
    setTotalAssets(formatNumberInput(String(item.total_assets)))
    setRealizedPnl(formatNumberInput(String(item.realized_pnl)))
    setDepositAmount(formatNumberInput(String(item.deposit_amount ?? 0)))
    setWithdrawalAmount(formatNumberInput(String(item.withdrawal_amount ?? 0)))

    setTimeout(() => {
      formRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }, 0)
  }

  const handleDeleteSnapshot = async (id: string) => {
    if (confirm('기록을 삭제할까요?')) {
      const { error } = await deleteAssetSnapshot(id)
      if (error) {
        alert('삭제 실패')
        return
      }
      await refreshData()
      setMessage('삭제 성공')
      setTimeout(() => setMessage(''), 3000)
    }
  }

  const cleanDateText = (dateVal: any) => {
    const str = String(dateVal).replace(/[^0-9]/g, '')
    if (str.length >= 6) return `${str.slice(2, 4)}.${str.slice(4, 6)}`
    return dateVal
  }

  const formatMonthEndLabel = (dateStr: string | null) => {
    if (!dateStr) return '-'
    const [year, month] = dateStr.split('-')
    return `${Number(year)}년 ${Number(month)}월 말`
  }

  if (loading) {
    return (
      <div className={`flex h-screen items-center justify-center bg-[#f2f4f6] text-2xl font-bold text-slate-900 ${pretendard.className}`}>
        로딩 중 ...
      </div>
    )
  }

  return (
    <main className={`min-h-screen bg-[#f2f4f6] px-3 py-5 text-slate-900 md:px-12 md:py-10 ${inter.className}`}>
      <div className="mx-auto max-w-[1500px] space-y-6 md:space-y-10">
        <header className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="mb-3 text-sm font-semibold text-slate-500">
              내 자산을 한눈에 관리하세요
            </p>
            <h1 className="text-4xl font-bold tracking-[-0.03em] text-slate-900 md:text-5xl">
              자산 대시보드
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {message && (
              <div className="flex items-center gap-2 rounded-2xl bg-blue-50 px-4 py-2 font-semibold text-blue-600">
                <AlertCircle size={18} />
                {message}
              </div>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-2xl border border-[#e5e8eb] bg-white px-4 py-2 text-sm font-semibold text-slate-600 shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition hover:bg-slate-50"
            >
              <LogOut size={16} className="text-slate-400" />
              로그아웃
            </button>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatBox
            title="현재 자산"
            value={`${formatCurrency(summary.currentTotalAssets)}원`}
            icon={Wallet}
          />
          <StatBox
            title="연평균 수익률"
            value={formatPercent(summary.cagr)}
            tone="green"
            icon={TrendingUp}
          />
          <StatBox
            title="올해 수익률"
            value={formatPercent(twr.twrYtd)}
            tone="green"
            icon={Calendar}
          />
          <StatBox
            title="누적 수익률"
            value={formatPercent(twr.twrCumulative)}
            tone="green"
            icon={Smile}
          />

          <StatBox
            title="작년 대비"
            value={
  previousDecemberChange.amount !== null
    ? `${previousDecemberChange.amount > 0 ? '+ ' : previousDecemberChange.amount < 0 ? '- ' : ''}${formatCurrency(Math.abs(previousDecemberChange.amount))}원`
    : '-'
}
            sub={
              previousDecemberChange.baseAssets !== null
                ? `${formatCurrency(previousDecemberChange.baseAssets)}원 기준`
                : '작년 12월 데이터 필요'
            }
            tone={previousDecemberChange.amount !== null && previousDecemberChange.amount < 0 ? 'red' : 'navy'}
            icon={ArrowLeftRight}
          />

<StatBox
  title="전달 대비"
  value={
  previousMonthChange.amount !== null
    ? `${previousMonthChange.amount > 0 ? '+ ' : previousMonthChange.amount < 0 ? '- ' : ''}${formatCurrency(Math.abs(previousMonthChange.amount))}원`
    : '-'
}
  sub={
    previousMonthChange.baseAssets !== null
      ? `${formatCurrency(previousMonthChange.baseAssets)}원 기준`
      : '이전 데이터 필요'
  }
  tone={previousMonthChange.amount !== null && previousMonthChange.amount < 0 ? 'red' : 'navy'}
  icon={ArrowLeftRight}
/>

          <StatBox
            title="예상 자산"
            value={projectedAsset !== null ? `${formatCurrency(Math.round(projectedAsset))}원` : '-'}
            sub={
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (projectionMonthInputRef.current?.showPicker) {
                      projectionMonthInputRef.current.showPicker()
                    } else {
                      projectionMonthInputRef.current?.click()
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-500"
                >
                  <Settings2 size={12} />
                  <span>
                    {(() => {
                      const [year, month] = projectionMonth.split('-')
                      return `${Number(year)}년 ${Number(month)}월 기준`
                    })()}
                  </span>
                </button>

                <input
                  ref={projectionMonthInputRef}
                  type="month"
                  value={projectionMonth}
                  onChange={(e) => setProjectionMonth(e.target.value)}
                  className="pointer-events-none absolute left-0 top-0 h-full w-full opacity-0"
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </div>
            }
            tone="navy"
            icon={Flag}
          />

          <StatBox
            title="누적 실현손익"
            value={`${formatCurrency(cumulativeRealizedPnl)}원`}
            icon={Coins}
            tone="red"
          />


        </div>

        <div className="rounded-3xl border border-[#e5e8eb] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] md:p-7">
          <div className="mb-6 flex flex-col items-stretch justify-between gap-4 md:mb-8 md:flex-row md:items-center md:gap-6">
            <h2 className="flex items-center gap-3 text-xl font-bold text-slate-900 md:text-2xl">
              <LineChart size={24} className="text-blue-600" />
              자산 추이
            </h2>

            <div className="grid w-full grid-cols-2 gap-2 md:flex md:w-auto md:flex-wrap">
              <button
                onClick={() => setChartMode('amount')}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all md:px-5 ${
                  chartMode === 'amount'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-[#e5e8eb] bg-white text-slate-500'
                }`}
              >
                금액
              </button>
              <button
                onClick={() => setChartMode('compare')}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all md:px-5 ${
                  chartMode === 'compare'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-[#e5e8eb] bg-white text-slate-500'
                }`}
              >
                지수 비교
              </button>
              <button
                onClick={() => setChartMode('goal')}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all md:px-5 ${
                  chartMode === 'goal'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-[#e5e8eb] bg-white text-slate-500'
                }`}
              >
                목표 자산
              </button>
              <button
                onClick={() => setChartMode('projection')}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition-all md:px-5 ${
                  chartMode === 'projection'
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-[#e5e8eb] bg-white text-slate-500'
                }`}
              >
                예상 자산
              </button>
            </div>
          </div>

          {chartMode === 'amount' && (
            <div className="mb-6 grid w-full grid-cols-2 rounded-2xl bg-[#f2f4f6] p-1 sm:grid-cols-5 md:w-fit">
              {chartPeriodOptions.map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setPeriod(opt.key)}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition-all md:px-5 ${
                    period === opt.key
                      ? 'bg-white text-blue-600 shadow-[0_1px_4px_rgba(15,23,42,0.08)]'
                      : 'text-slate-500'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {chartMode !== 'goal' && chartMode !== 'projection' && period === 'custom' && (
            <div className="mb-6 flex flex-wrap items-end gap-3 rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] p-4">
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-600">시작일</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="rounded-xl border border-[#e5e8eb] bg-white px-4 py-2 text-sm font-medium outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-slate-600">종료일</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="rounded-xl border border-[#e5e8eb] bg-white px-4 py-2 text-sm font-medium outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setCustomStartDate('')
                  setCustomEndDate('')
                  setPeriod('all')
                }}
                className="rounded-xl border border-[#e5e8eb] bg-white px-4 py-2 text-sm font-medium text-slate-600"
              >
                초기화
              </button>
            </div>
          )}

          {chartMode === 'goal' && (
            <div className="mb-6 grid gap-4 rounded-3xl border border-[#e5e8eb] bg-[#f9fafb] p-5 lg:grid-cols-[1fr_1fr_2fr]">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-600">
                  목표 연월
                </label>
                <input
                  type="month"
                  value={goalTargetMonth}
                  onChange={(e) => setGoalTargetMonth(e.target.value)}
                  className="w-full rounded-2xl border border-[#e5e8eb] bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-bold text-slate-600">
                  목표 자산
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalTargetAsset}
                  onChange={(e) =>
                    setGoalTargetAsset(formatNumberInput(parseNumberInput(e.target.value)))
                  }
                  placeholder="예: 1,500,000,000"
                  className="w-full rounded-2xl border border-[#e5e8eb] bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center rounded-2xl bg-white px-5 py-4">
                <div>
                  <div className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-500">
                    <Target size={16} className="text-blue-600" />
                    목표 도달 예상
                  </div>
                  <div className="text-2xl font-black text-blue-700">
                    {goalProjection.estimatedMonth
                      ? formatYearMonthLabel(goalProjection.estimatedMonth)
                      : '-'}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-400">
                    {goalProjection.currentAnnualGrowthRate !== null &&
                    goalProjection.requiredAnnualGrowthRate !== null
                      ? `현재 추세 ${formatPercent(goalProjection.currentAnnualGrowthRate)} / 필요 추세 ${formatPercent(goalProjection.requiredAnnualGrowthRate)}`
                      : goalProjection.message}
                  </div>
                </div>
              </div>
            </div>
          )}

          {chartMode === 'projection' && (
            <div className="mb-6 grid gap-4 rounded-3xl border border-[#e5e8eb] bg-[#f9fafb] p-5 lg:grid-cols-[1fr_2fr]">
              <div>
                <label className="mb-2 block text-sm font-bold text-slate-600">
                  예상 연월
                </label>
                <input
                  type="month"
                  value={projectionMonth}
                  onChange={(e) => setProjectionMonth(e.target.value)}
                  className="w-full rounded-2xl border border-[#e5e8eb] bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center rounded-2xl bg-white px-5 py-4">
                <div>
                  <div className="mb-1 flex items-center gap-2 text-sm font-bold text-slate-500">
                    <Flag size={16} className="text-blue-600" />
                    예상 자산
                  </div>
                  <div className="text-2xl font-black text-blue-700">
                    {assetProjection.projectedAsset !== null
                      ? `${formatCurrency(Math.round(assetProjection.projectedAsset))}원`
                      : '-'}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-400">
                    {assetProjection.message}
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="h-[320px] w-full md:h-[500px]">
            <ResponsiveContainer>
              <AreaChart data={visibleChartData as any}>
                <defs>
                  <linearGradient id="grad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3182f6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#3182f6" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.1} />

                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fontWeight: 700, fill: '#94a3b8' }}
                  dy={15}
                  tickFormatter={cleanDateText}
                />

                <YAxis
                  axisLine={false}
                  tickLine={false}
tickCount={8}
                  tick={{ fontSize: 12, fontWeight: 700, fill: '#94a3b8' }}
                  tickFormatter={(v) => {
                    if (chartMode === 'compare') return Number(v).toFixed(0)

                    if (v >= 100000000) {
                      return `${Number((v / 100000000).toFixed(1))}억`
                    }

                    return `${Math.round(Number(v) / 10000)}만`
                  }}
                />

                <Tooltip
                  contentStyle={{
                    borderRadius: '20px',
                    border: '1px solid #e5e8eb',
                    padding: '16px',
                    fontWeight: 700,
                    boxShadow: '0 6px 24px rgba(15, 23, 42, 0.08)',
                  }}
                  labelFormatter={(label) => {
                    const str = String(label).replace(/[^0-9]/g, '')
                    return str.length >= 6
                      ? `${str.slice(0, 4)}년 ${str.slice(4, 6)}월`
                      : label
                  }}
                  formatter={(value: any, name: string | number | undefined) => {
                    const key = String(name ?? '')

if (chartMode === 'compare') {
  const label =
    key === 'normalizedAsset'
      ? '자산'
      : key === 'normalizedSPY'
        ? 'SPY'
          : key

  return [Number(value).toFixed(1), label]
}

                    const label =
                      key === 'goalValue'
                        ? '목표 자산선'
                        : key === 'projectedAssets'
                          ? '예상 자산'
                          : key === 'totalAssets'
                            ? '실제 자산'
                            : key

                    return [`${Math.round(Number(value)).toLocaleString()}원`, label]
                  }}
                />

                {chartMode === 'amount' && (
                  <Area
                    type="monotone"
                    dataKey={chartMode === 'amount' ? 'totalAssets' : 'normalizedAsset'}
                    stroke="#3182f6"
                    strokeWidth={3}
                    fill="url(#grad)"
                  />
                )}

                {chartMode === 'compare' && (
  <>
    {/* 자산 */}
    <Area
      type="monotone"
      dataKey="normalizedAsset"
      stroke="#3182f6"
      strokeWidth={3}
      fill="url(#grad)"
    />

    {/* SPY */}
    <Area
      type="monotone"
      dataKey="normalizedSPY"
      stroke="#22c55e"
      strokeWidth={2}
      strokeDasharray="4 4"
      fill="none"
    />

  </>
)}

                {chartMode === 'goal' && (
                  <>
                    <Area
                      type="monotone"
                      dataKey="totalAssets"
                      stroke="#3182f6"
                      strokeWidth={3}
                      fill="url(#grad)"
                      connectNulls
                    />
                    <Area
                      type="monotone"
                      dataKey="goalValue"
                      stroke="#22c55e"
                      strokeWidth={3}
                      strokeDasharray="6 6"
                      fill="none"
                      connectNulls
                    />
                  </>
                )}

                {chartMode === 'projection' && (
                  <>
                    <Area
                      type="monotone"
                      dataKey="totalAssets"
                      stroke="#3182f6"
                      strokeWidth={3}
                      fill="url(#grad)"
                      connectNulls
                    />
                    <Area
                      type="monotone"
                      dataKey="projectedAssets"
                      stroke="#f97316"
                      strokeWidth={3}
                      strokeDasharray="6 6"
                      fill="none"
                      connectNulls
                    />
                  </>
                )}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 md:gap-10 xl:grid-cols-3">
          <div className="space-y-6 xl:col-span-2">
            <div className="rounded-3xl border border-[#e5e8eb] bg-white p-4 shadow-[0_2px_8px_rgba(15,23,42,0.04)] md:p-8">
              <h3 className="mb-8 flex items-center gap-2 text-xl font-bold text-slate-900">
                <History className="text-blue-600" size={22} />
                타임라인
              </h3>

              <div className="space-y-4">
                {availableYears.map((year) => (
                  <div key={year} className="overflow-hidden rounded-3xl border border-slate-100">
                    <button
                      onClick={() => toggleYear(year)}
                      className="flex w-full items-center justify-between bg-slate-50/70 p-6 transition-colors hover:bg-slate-100"
                    >
                      <div className="flex flex-col items-start">
                        <span className="text-lg font-bold text-slate-900">{year}년</span>
                        <span
                          className={`mt-1 text-sm font-semibold ${
                            (yearlyRealizedPnlMap[year] || 0) >= 0 ? 'text-blue-600' : 'text-rose-500'
                          }`}
                        >
                          실현손익 {formatCurrency(yearlyRealizedPnlMap[year] || 0)}원
                        </span>
                      </div>

                      <ChevronDown
                        size={20}
                        className={`transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          expandedYears.includes(year) ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <div
                      className={`overflow-hidden transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        expandedYears.includes(year)
                          ? 'max-h-[1000px] opacity-100'
                          : 'max-h-0 opacity-0'
                      }`}
                    >
                      <div
                        className={`origin-top overflow-x-auto bg-white transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          expandedYears.includes(year)
                            ? 'translate-y-0 scale-y-100'
                            : '-translate-y-2 scale-y-95'
                        }`}
                      >
                        <table className="w-full border-collapse text-left">
                          <thead>
                            <tr className="border-b border-slate-50 text-[13px] font-black uppercase tracking-widest text-slate-500">
                              <th className="px-6 py-4">월</th>
                              <th className="px-6 py-4">자산</th>
                              <th className="px-6 py-4">입금</th>
                              <th className="px-6 py-4">출금</th>
                              <th className="px-6 py-4">실현손익</th>
                              <th className="px-6 py-4 text-center">수익률</th>
                              <th className="px-6 py-4 text-right">관리</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-50">
                            {snapshots
                              .filter((s) => s.snapshot_date.startsWith(year))
                              .sort((a, b) => b.snapshot_date.localeCompare(a.snapshot_date))
                              .map((item) => {
                                const monthKey = item.snapshot_date.slice(0, 7)
                                const monthlyRow = monthlyRows.find((r) => r.month === monthKey)
                                return (
                                  <tr key={item.id} className="group transition-colors hover:bg-slate-50/30">
                                    <td className="px-6 py-4 font-black text-slate-600">
                                      {parseInt(item.snapshot_date.slice(5, 7))}월
                                    </td>
                                    <td className="px-6 py-4 font-bold text-slate-900">
                                      {formatCurrency(Number(item.total_assets))}원
                                    </td>
                                    <td className="px-6 py-4 font-semibold text-slate-600">
                                      {Number(item.deposit_amount) > 0
                                        ? `${formatCurrency(Number(item.deposit_amount))}원`
                                        : '-'}
                                    </td>
                                    <td className="px-6 py-4 font-semibold text-slate-600">
                                      {Number(item.withdrawal_amount) > 0
                                        ? `${formatCurrency(Number(item.withdrawal_amount))}원`
                                        : '-'}
                                    </td>
                                    <td
                                      className={`px-6 py-4 font-bold ${
                                        Number(item.realized_pnl) >= 0 ? 'text-blue-600' : 'text-rose-600'
                                      }`}
                                    >
                                      {formatCurrency(Number(item.realized_pnl))}원
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                      {monthlyRow?.periodReturn != null ? (
                                        <span
                                          className={`inline-block rounded-full px-3 py-1 text-xs font-black ${
                                            monthlyRow.periodReturn >= 0
                                              ? 'bg-indigo-50 text-indigo-600'
                                              : 'bg-rose-50 text-rose-600'
                                          }`}
                                        >
                                          {formatPercent(monthlyRow.periodReturn)}
                                        </span>
                                      ) : (
                                        <span className="text-[12px] font-bold text-slate-400">
                                          기록 시작
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                      <div className="flex justify-end gap-2">
                                        <button
                                          onClick={() => handleEditSnapshot(item)}
                                          className="rounded-lg p-2 text-indigo-600 hover:bg-indigo-50"
                                        >
                                          <Edit2 size={16} />
                                        </button>
                                        <button
                                          onClick={() => handleDeleteSnapshot(item.id)}
                                          className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                )
                              })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-10">
            <div ref={formRef} className="rounded-3xl border border-[#e5e8eb] bg-white p-4 text-slate-900 shadow-[0_2px_8px_rgba(15,23,42,0.04)] md:sticky md:top-10 md:p-8">
              <h3 className="mb-8 flex items-center gap-2 text-xl font-bold text-slate-900">
                <PlusCircle className="text-blue-600" />
                {editingSnapshotId ? '기록 수정' : '자산 기록'}
              </h3>

              <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 text-black">
                <div className="flex flex-col">
                  <label className="mb-1 block text-sm font-medium text-slate-600">
                    기록 월 선택
                  </label>
                  <input
                    type="month"
                    value={snapshotMonth}
                    onChange={handleMonthChange}
                    className="w-full rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    required
                  />
                </div>

                <div className="flex flex-col">
                  <label className="mb-1 block text-sm font-medium text-slate-600">자산</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={totalAssets}
                    onChange={(e) => setTotalAssets(formatNumberInput(parseNumberInput(e.target.value)))}
                    className="w-full rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    placeholder="0"
                    required
                  />
                </div>

                <div className="flex flex-col">
                  <label className="mb-1 block text-sm font-medium text-slate-600">실현손익</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={realizedPnl}
                    onChange={(e) =>
                      setRealizedPnl(formatNumberInput(parseNumberInput(e.target.value, true)))
                    }
                    className="w-full rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    placeholder="0"
                  />
                </div>

                <div className="flex flex-col">
                  <label className="mb-1 block text-sm font-medium text-slate-600">입금액</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(formatNumberInput(parseNumberInput(e.target.value)))}
                    className="w-full rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    placeholder="0"
                  />
                </div>

                <div className="flex flex-col">
                  <label className="mb-1 block text-sm font-medium text-slate-600">출금액</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={withdrawalAmount}
                    onChange={(e) =>
                      setWithdrawalAmount(formatNumberInput(parseNumberInput(e.target.value)))
                    }
                    className="w-full rounded-2xl border border-[#e5e8eb] bg-[#f9fafb] px-4 py-3 text-sm font-semibold outline-none focus:border-blue-500 focus:bg-white"
                    placeholder="0"
                  />
                </div>

                <button className="w-full rounded-2xl bg-blue-600 py-4 text-base font-semibold text-white transition-transform active:scale-[0.99]">
                  기록 저장
                </button>

                {editingSnapshotId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="mt-2 text-sm font-medium text-slate-400"
                  >
                    수정 취소
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
