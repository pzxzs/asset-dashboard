'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { getCurrentUser } from '@/lib/auth'
import { createAssetSnapshot, getAssetSnapshots } from '@/lib/asset-snapshots'
import { getBenchmarkPrices } from '@/lib/benchmark'
import type { AssetSnapshot, BenchmarkPrice } from '@/lib/types'
import {
  calculatePerformanceSummary,
  formatCurrency,
  formatPercent,
} from '@/lib/performance'
import {
  buildAssetChartData,
  type PeriodFilter,
  type ChartMode,
} from '@/lib/chart-data'

const periodOptions: { key: PeriodFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'month', label: '이번달' },
  { key: 'ytd', label: 'YTD' },
  { key: '1y', label: '1Y' },
  { key: '5y', label: '5Y' },
  { key: 'cumulative', label: '누적' },
  { key: 'custom', label: '직접입력' },
]

export default function DashboardPage() {
  const router = useRouter()

  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [period, setPeriod] = useState<PeriodFilter>('all')
  const [chartMode, setChartMode] = useState<ChartMode>('amount')

  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')

  const [snapshots, setSnapshots] = useState<AssetSnapshot[]>([])
  const [benchmarks, setBenchmarks] = useState<BenchmarkPrice[]>([])

  const [snapshotDate, setSnapshotDate] = useState('')
  const [totalAssets, setTotalAssets] = useState('')
  const [realizedPnl, setRealizedPnl] = useState('')
  const [depositAmount, setDepositAmount] = useState('')
  const [withdrawalAmount, setWithdrawalAmount] = useState('')
  const [memo, setMemo] = useState('')

  const summary = calculatePerformanceSummary(snapshots)

  const chartData = useMemo(
    () =>
      buildAssetChartData(snapshots, benchmarks, period, {
        startDate: customStartDate,
        endDate: customEndDate,
      }),
    [snapshots, benchmarks, period, customStartDate, customEndDate]
  )

  useEffect(() => {
    const init = async () => {
      const { user } = await getCurrentUser()

      if (!user) {
        router.push('/login')
        return
      }

      setUserId(user.id)
      await Promise.all([loadSnapshots(), loadBenchmarks()])
      setLoading(false)
    }

    init()
  }, [router])

  const loadSnapshots = async () => {
    const { data, error } = await getAssetSnapshots()

    if (error) {
      setMessage(`자산 불러오기 오류: ${error.message}`)
      return
    }

    setSnapshots(data)
  }

  const loadBenchmarks = async () => {
    const { data, error } = await getBenchmarkPrices('SPX')

    if (error) {
      setMessage(`벤치마크 불러오기 오류: ${error.message}`)
      return
    }

    setBenchmarks(data)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!userId) {
      setMessage('로그인 정보가 없습니다.')
      return
    }

    if (!snapshotDate || !totalAssets) {
      setMessage('기준일과 총자산은 필수입니다.')
      return
    }

    const { error } = await createAssetSnapshot({
      userId,
      snapshotDate,
      totalAssets: Number(totalAssets),
      realizedPnl: Number(realizedPnl || 0),
      depositAmount: Number(depositAmount || 0),
      withdrawalAmount: Number(withdrawalAmount || 0),
      memo,
    })

    if (error) {
      setMessage(`저장 오류: ${error.message}`)
      return
    }

    setMessage('저장 완료')

    setSnapshotDate('')
    setTotalAssets('')
    setRealizedPnl('')
    setDepositAmount('')
    setWithdrawalAmount('')
    setMemo('')

    await loadSnapshots()
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-xl font-semibold">불러오는 중...</p>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-6xl space-y-8">
        <div>
          <h1 className="text-3xl font-bold">자산 기록 대시보드</h1>
          <p className="mt-2 text-gray-600">
            자산 스냅샷과 SPX를 비교하는 단계
          </p>
        </div>

        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-7">
          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">현재 총자산</p>
            <p className="mt-2 text-2xl font-bold">
              {formatCurrency(summary.currentTotalAssets)}원
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">직전 대비 수익률</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.previousPeriodReturn)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">이번달 수익률</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.monthToDateReturn)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">YTD 수익률</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.ytdReturn)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">누적 수익률</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.cumulativeReturn)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">CAGR</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.cagr)}
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-sm text-gray-500">최대 낙폭(MDD)</p>
            <p className="mt-2 text-2xl font-bold">
              {formatPercent(summary.maxDrawdown)}
            </p>
          </div>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow">
          <div className="mb-4 flex flex-col gap-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-semibold">자산 추이 차트</h2>
                <p className="mt-1 text-sm text-gray-500">
                  비교 지수화 모드에서는 내 자산과 SPX를 같은 시작점 100으로 맞춘다
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {periodOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => setPeriod(option.key)}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      period === option.key
                        ? 'bg-black text-white'
                        : 'border bg-white text-gray-700'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setChartMode('amount')}
                className={`rounded-lg px-3 py-2 text-sm ${
                  chartMode === 'amount'
                    ? 'bg-black text-white'
                    : 'border bg-white text-gray-700'
                }`}
              >
                금액 추이
              </button>
              <button
                type="button"
                onClick={() => setChartMode('compare')}
                className={`rounded-lg px-3 py-2 text-sm ${
                  chartMode === 'compare'
                    ? 'bg-black text-white'
                    : 'border bg-white text-gray-700'
                }`}
              >
                비교 지수화
              </button>
            </div>
          </div>

          {period === 'custom' && (
            <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium">시작일</label>
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium">종료일</label>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2"
                />
              </div>
            </div>
          )}

          <div className="h-[380px] w-full">
            {chartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-gray-500">
                차트에 표시할 데이터가 없습니다.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis
                    tickFormatter={(value) =>
                      chartMode === 'compare'
                        ? `${Number(value).toFixed(0)}`
                        : `${Math.round(Number(value) / 10000)}만`
                    }
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => {
                      if (chartMode === 'compare') {
                        return [`${Number(value).toFixed(2)}`, name]
                      }

                      return [`${formatCurrency(Number(value))}원`, name]
                    }}
                  />
                  <Legend />
                  {chartMode === 'amount' ? (
                    <Line
                      type="monotone"
                      dataKey="totalAssets"
                      name="내 자산"
                      strokeWidth={2}
                      dot={false}
                    />
                  ) : (
                    <>
                      <Line
                        type="monotone"
                        dataKey="normalizedAsset"
                        name="내 자산"
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="normalizedBenchmark"
                        name="SPX"
                        strokeWidth={2}
                        dot={false}
                      />
                    </>
                  )}
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-2xl bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-semibold">자산 기록 입력</h2>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 gap-4 md:grid-cols-2"
          >
            <div>
              <label className="mb-1 block text-sm font-medium">기준일</label>
              <input
                type="date"
                value={snapshotDate}
                onChange={(e) => setSnapshotDate(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">총자산</label>
              <input
                type="number"
                value={totalAssets}
                onChange={(e) => setTotalAssets(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                placeholder="예: 100000000"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">실현손익</label>
              <input
                type="number"
                value={realizedPnl}
                onChange={(e) => setRealizedPnl(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                placeholder="예: 2500000"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">입금액</label>
              <input
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                placeholder="예: 5000000"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium">출금액</label>
              <input
                type="number"
                value={withdrawalAmount}
                onChange={(e) => setWithdrawalAmount(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                placeholder="예: 1000000"
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium">메모</label>
              <textarea
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                className="w-full rounded-lg border px-3 py-2"
                rows={3}
                placeholder="예: 이번 달 중도 입금 포함"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="rounded-lg bg-black px-4 py-2 text-white"
              >
                저장하기
              </button>
            </div>
          </form>

          {message && <p className="mt-4 text-sm text-gray-700">{message}</p>}
        </section>

        <section className="rounded-2xl bg-white p-6 shadow">
          <h2 className="mb-4 text-xl font-semibold">저장된 자산 기록</h2>

          {snapshots.length === 0 ? (
            <p className="text-gray-500">아직 저장된 기록이 없습니다.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-sm">
                <thead>
                  <tr className="border-b bg-gray-100 text-left">
                    <th className="px-3 py-2">기준일</th>
                    <th className="px-3 py-2">총자산</th>
                    <th className="px-3 py-2">실현손익</th>
                    <th className="px-3 py-2">입금액</th>
                    <th className="px-3 py-2">출금액</th>
                    <th className="px-3 py-2">메모</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshots.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="px-3 py-2">{item.snapshot_date}</td>
                      <td className="px-3 py-2">
                        {Number(item.total_assets).toLocaleString()}
                      </td>
                      <td className="px-3 py-2">
                        {Number(item.realized_pnl).toLocaleString()}
                      </td>
                      <td className="px-3 py-2">
                        {Number(item.deposit_amount).toLocaleString()}
                      </td>
                      <td className="px-3 py-2">
                        {Number(item.withdrawal_amount).toLocaleString()}
                      </td>
                      <td className="px-3 py-2">{item.memo ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  )
}