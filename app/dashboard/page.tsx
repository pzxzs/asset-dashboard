'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { 
  TrendingUp, Target, Calendar, PlusCircle, 
  History, Wallet, LineChart, Coins, ChevronDown, ChevronUp
} from 'lucide-react'

// lib 폴더 내 유틸리티 및 API
import { getCurrentUser } from '@/lib/auth'
import { createAssetSnapshot, getAssetSnapshots, updateAssetSnapshot, deleteAssetSnapshot } from '@/lib/asset-snapshots'
import { getBenchmarkPrices } from '@/lib/benchmark'
import { calculatePerformanceSummary, formatCurrency, formatPercent } from '@/lib/performance'
import { buildAssetChartData, type PeriodFilter, type ChartMode } from '@/lib/chart-data'
import { buildMonthlyReturnTable, buildYearlyReturnTable } from '@/lib/return-tables'
import { buildMonthlyCalendarBlocks } from '@/lib/calendar-returns'
import { calculateTwrSummary, calculateRelativePerformance } from '@/lib/advanced-performance'
import type { AssetSnapshot, BenchmarkPrice } from '@/lib/types'

const chartPeriodOptions: { key: PeriodFilter; label: string }[] = [
  { key: 'all', label: '전체' },
  { key: 'ytd', label: 'YTD' },
  { key: '1y', label: '1Y' },
  { key: '5y', label: '5Y' },
  { key: 'cumulative', label: '누적' },
  { key: 'custom', label: '직접입력' },
]

// 통계 박스 컴포넌트 (다크모드 제거)
function StatBox({ title, value, sub, tone = 'default', icon: Icon }: any) {
  const toneClass = 
    tone === 'positive' ? 'text-indigo-600' : 
    tone === 'negative' ? 'text-rose-600' : 'text-slate-900';

  return (
    <div className="rounded-[32px] border border-slate-200 bg-white p-7 shadow-sm transition-all">
      <div className="flex items-center gap-2 mb-4">
        {Icon && <Icon size={18} className="text-slate-400" />}
        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">{title}</span>
      </div>
      <div className={`text-3xl font-black tracking-tighter ${toneClass}`}>{value}</div>
      {sub && <div className="mt-2 text-sm font-bold text-slate-400">{sub}</div>}
    </div>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const [userId, setUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<PeriodFilter>('all')
  const [chartMode, setChartMode] = useState<ChartMode>('amount')
  
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [expandedYears, setExpandedYears] = useState<string[]>([])

  const [snapshots, setSnapshots] = useState<AssetSnapshot[]>([])
  const [benchmarks, setBenchmarks] = useState<BenchmarkPrice[]>([])
  const [editingSnapshotId, setEditingSnapshotId] = useState<string | null>(null)
  const [snapshotDate, setSnapshotDate] = useState('')
  const [totalAssets, setTotalAssets] = useState('')
  const [realizedPnl, setRealizedPnl] = useState('')
  const [memo, setMemo] = useState('')

  // 데이터 계산 로직
  const summary = useMemo(() => calculatePerformanceSummary(snapshots), [snapshots])
  const twr = useMemo(() => calculateTwrSummary(snapshots), [snapshots])
  const alpha = useMemo(() => calculateRelativePerformance(snapshots, benchmarks), [snapshots, benchmarks])
  const chartData = useMemo(() => buildAssetChartData(snapshots, benchmarks, null, period, { startDate: customStartDate, endDate: customEndDate }), [snapshots, benchmarks, period, customStartDate, customEndDate])
  const monthlyRows = useMemo(() => buildMonthlyReturnTable(snapshots), [snapshots])
  const yearlyRows = useMemo(() => buildYearlyReturnTable(snapshots), [snapshots])
  const calendar = useMemo(() => buildMonthlyCalendarBlocks(monthlyRows), [monthlyRows])
  const cumulativeRealizedPnl = useMemo(() => snapshots.reduce((acc, s) => acc + Number(s.realized_pnl || 0), 0), [snapshots])

  useEffect(() => {
    const init = async () => {
      try {
        const { user } = await getCurrentUser()
        if (!user) { router.push('/login'); return }
        setUserId(user.id)
        const [s, b] = await Promise.all([getAssetSnapshots(), getBenchmarkPrices('SPY')])
        
        const snapshotData = s.data || []
        setSnapshots(snapshotData)
        setBenchmarks(b.data || [])
        
        // 에러 수정: s.data으로 접근하여 최신 연도 추출
        if (snapshotData.length > 0) {
          const latestYear = snapshotData.snapshot_date.slice(0, 4)
          setExpandedYears([latestYear])
        }
        setLoading(false)
      } catch (error) {
        console.error(error)
        setLoading(false)
      }
    }
    init()
  }, [router])

  const toggleYear = (year: string) => {
    setExpandedYears(prev => prev.includes(year) ? prev.filter(y => y !== year) : [...prev, year])
  }

  const handleSubmit = async (e: any) => {
    e.preventDefault()
    const input = { 
      userId: userId!, 
      snapshotDate, 
      totalAssets: Number(totalAssets), 
      realizedPnl: Number(realizedPnl), // 음수 입력 가능
      depositAmount: 0, 
      withdrawalAmount: 0, 
      memo 
    }
    if (editingSnapshotId) await updateAssetSnapshot({ id: editingSnapshotId, ...input })
    else await createAssetSnapshot(input)
    
    const { data } = await getAssetSnapshots()
    setSnapshots(data || [])
    resetForm()
  }

  const resetForm = () => { setEditingSnapshotId(null); setSnapshotDate(''); setTotalAssets(''); setRealizedPnl(''); setMemo('') }
  const handleEditSnapshot = (item: AssetSnapshot) => { 
    setEditingSnapshotId(item.id); 
    setSnapshotDate(item.snapshot_date); 
    setTotalAssets(String(item.total_assets)); 
    setRealizedPnl(String(item.realized_pnl)); 
    setMemo(item.memo || ''); 
    window.scrollTo({ top: 0, behavior: 'smooth' }) 
  }
  const handleDeleteSnapshot = async (id: string) => { 
    if (confirm('정말 삭제하시겠습니까?')) { 
      await deleteAssetSnapshot(id); 
      const { data } = await getAssetSnapshots(); 
      setSnapshots(data || []) 
    } 
  }

  if (loading) return <div className="flex h-screen items-center justify-center font-black text-2xl">LOADING...</div>

  return (
    <main className="min-h-screen bg-[#f8fafc] py-10 px-6 md:px-12 text-slate-900">
      <div className="mx-auto max-w-[1500px] space-y-10">
        
        <header className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="mb-2 inline-flex rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-bold text-cyan-700 italic">
              Premium Personal Asset Log
            </p>
            <h1 className="text-5xl font-black tracking-tight md:text-6xl">
              나만의 비밀 자산 금고
            </h1>
          </div>
        </header>

        {/* 2줄 지표 그리드 */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatBox title="현재 총자산" value={`${formatCurrency(summary.currentTotalAssets)}원`} icon={Wallet} />
            <StatBox title="CAGR (연평균)" value={formatPercent(summary.cagr)} tone={summary.cagr! > 0 ? 'positive' : 'negative'} />
            <StatBox title="올해 수익률" value={formatPercent(twr.twrYtd)} tone={twr.twrYtd! > 0 ? 'positive' : 'negative'} icon={Calendar} />
            <StatBox title="누적 수익률" value={formatPercent(summary.cumulativeReturn)} tone={summary.cumulativeReturn! > 0 ? 'positive' : 'negative'} icon={TrendingUp} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatBox title="누적 실현손익" value={`${formatCurrency(cumulativeRealizedPnl)}원`} icon={Coins} tone={cumulativeRealizedPnl > 0 ? 'positive' : 'negative'} />
            <StatBox title="3M 알파" value={formatPercent(alpha.alpha3M)} sub="SPY 대비" tone={alpha.alpha3M! > 0 ? 'positive' : 'negative'} icon={Target} />
            <StatBox title="6M 알파" value={formatPercent(alpha.alpha6M)} sub="SPY 대비" tone={alpha.alpha6M! > 0 ? 'positive' : 'negative'} icon={Target} />
            <StatBox title="1Y 알파" value={formatPercent(alpha.alpha1Y)} sub="SPY 대비" tone={alpha.alpha1Y! > 0 ? 'positive' : 'negative'} icon={Target} />
          </div>
        </div>

        {/* 차트 섹션 */}
        <div className="rounded-[40px] border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-6">
            <h2 className="flex items-center gap-3 text-2xl font-black">
              <LineChart size={28} className="text-indigo-600"/> 수익 곡선 분석
            </h2>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex rounded-2xl bg-slate-100 p-1">
                {chartPeriodOptions.map(opt => (
                  <button key={opt.key} onClick={() => setPeriod(opt.key)} className={`rounded-xl px-5 py-2 text-xs font-black transition-all ${period === opt.key ? 'bg-white shadow-md text-indigo-600' : 'text-slate-400'}`}>{opt.label}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setChartMode('amount')} className={`rounded-xl px-5 py-2 text-xs font-black border transition-all ${chartMode === 'amount' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400'}`}>금액</button>
                <button onClick={() => setChartMode('compare')} className={`rounded-xl px-5 py-2 text-xs font-black border transition-all ${chartMode === 'compare' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-400'}`}>지수</button>
              </div>
            </div>
          </div>

          {period === 'custom' && (
            <div className="mb-8 flex items-center gap-3 p-4 rounded-3xl bg-slate-50 w-fit animate-in fade-in slide-in-from-top-2">
              <input type="date" value={customStartDate} onChange={(e) => setCustomStartDate(e.target.value)} className="bg-transparent text-sm font-bold outline-none" />
              <span className="text-slate-400 font-bold">~</span>
              <input type="date" value={customEndDate} onChange={(e) => setCustomEndDate(e.target.value)} className="bg-transparent text-sm font-bold outline-none" />
            </div>
          )}

          <div className="h-[500px] w-full">
            <ResponsiveContainer>
              <AreaChart data={chartData}>
                <defs><linearGradient id="grad" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#6366f1" stopOpacity={0.3}/><stop offset="95%" stopColor="#6366f1" stopOpacity={0}/></linearGradient></defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.1} />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700, fill: '#94a3b8'}} dy={15} />
                <YAxis axisLine={false} tickLine={false} tick={{fontSize: 12, fontWeight: 700, fill: '#94a3b8'}} tickFormatter={(v) => chartMode === 'amount' ? `${(v/10000).toLocaleString()}만` : v.toFixed(0)} />
                <Tooltip contentStyle={{borderRadius: '24px', border: 'none', padding: '20px', fontWeight: 800}} />
                <Area type="monotone" dataKey={chartMode === 'amount' ? "totalAssets" : "normalizedAsset"} name="내 자산" stroke="#6366f1" strokeWidth={5} fill="url(#grad)" />
                {chartMode === 'compare' && <Area type="monotone" dataKey="normalizedBenchmark" name="SPY" stroke="#94a3b8" strokeWidth={2} strokeDasharray="5 5" fill="none" />}
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-10 xl:grid-cols-2">
          <div className="space-y-10">
            {/* 연간 성과 */}
            <div className="rounded-[40px] bg-white p-8 border border-slate-200">
              <h3 className="mb-6 text-xl font-black uppercase tracking-tighter">Yearly Performance</h3>
              <table className="w-full text-left">
                <thead className="text-xs font-bold text-slate-400 border-b border-slate-100">
                  <tr><th className="pb-4">연도</th><th className="pb-4 text-right">수익률</th><th className="pb-4 text-right">실현손익</th><th className="pb-4 text-right">기말자산</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {yearlyRows.map(row => (
                    <tr key={row.year} className="text-lg group">
                      <td className="py-5 font-black">{row.year}년</td>
                      <td className={`py-5 text-right font-black ${row.periodReturn! > 0 ? 'text-indigo-500' : 'text-rose-500'}`}>{formatPercent(row.periodReturn)}</td>
                      <td className={`py-5 text-right font-bold ${row.realizedPnlSum > 0 ? 'text-indigo-500' : row.realizedPnlSum < 0 ? 'text-rose-500' : 'text-slate-400'}`}>
                        {formatCurrency(row.realizedPnlSum)}원
                      </td>
                      <td className="py-5 text-right font-bold">{formatCurrency(row.endAssets || 0)}원</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 아코디언 캘린더 */}
            <div className="rounded-[40px] bg-white p-8 border border-slate-200 shadow-sm">
              <h3 className="mb-8 text-xl font-black uppercase tracking-tighter">Monthly Calendar</h3>
              <div className="space-y-4">
                {calendar.map(block => (
                  <div key={block.year} className="overflow-hidden rounded-3xl border border-slate-100">
                    <button 
                      onClick={() => toggleYear(block.year)}
                      className="flex w-full items-center justify-between bg-slate-50/50 p-6 transition-colors hover:bg-slate-100"
                    >
                      <span className="text-lg font-black text-indigo-600">{block.year} YEAR</span>
                      {expandedYears.includes(block.year) ? <ChevronUp size={20}/> : <ChevronDown size={20}/>}
                    </button>
                    {expandedYears.includes(block.year) && (
                      <div className="grid grid-cols-3 gap-3 p-6 md:grid-cols-6 animate-in slide-in-from-top-2 duration-300 bg-white">
                        {block.cells.map(cell => (
                          <div key={cell.month} className="rounded-2xl border border-slate-100 p-4 text-center bg-white shadow-sm">
                            <p className="text-[10px] text-slate-400 font-black">{cell.label}</p>
                            <p className={`text-xs font-black mt-2 ${cell.periodReturn! > 0 ? 'text-indigo-500' : 'text-rose-500'}`}>{formatPercent(cell.periodReturn)}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-10">
            {/* 자산 입력 (Indigo 테마 고정) */}
            <div className="rounded-[40px] bg-indigo-600 p-10 text-white shadow-2xl">
              <h3 className="mb-8 text-2xl font-black">Asset Entry</h3>
              <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-6 text-black">
                <div className="space-y-2">
                  <label className="text-xs font-black text-white/80 uppercase">Date</label>
                  <input type="date" value={snapshotDate} onChange={(e) => setSnapshotDate(e.target.value)} className="w-full rounded-2xl bg-white p-4 text-sm font-bold outline-none" required />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-white/80 uppercase">Total Assets</label>
                  <input type="number" value={totalAssets} onChange={(e) => setTotalAssets(e.target.value)} className="w-full rounded-2xl bg-white p-4 text-sm font-bold outline-none" placeholder="0" required />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-black text-white/80 uppercase">Realized P&L</label>
                  <input type="number" step="any" value={realizedPnl} onChange={(e) => setRealizedPnl(e.target.value)} className="w-full rounded-2xl bg-white p-4 text-sm font-bold outline-none" placeholder="음수 가능" />
                </div>
                <button className="md:col-span-2 mt-4 w-full rounded-2xl bg-white py-5 text-lg font-black text-indigo-600 shadow-lg active:scale-95 transition-transform">기록 저장</button>
              </form>
            </div>

            {/* 히스토리 */}
            <div className="rounded-[40px] bg-white p-8 border border-slate-200 shadow-sm">
              <h3 className="mb-8 text-xl font-black uppercase tracking-tighter">History</h3>
              <div className="max-h-[500px] overflow-y-auto space-y-4 pr-2">
                {snapshots.map(item => (
                  <div key={item.id} className="flex items-center justify-between p-5 rounded-[24px] bg-slate-50 hover:bg-slate-100 transition-all border border-transparent hover:border-slate-200">
                    <div>
                      <p className="text-xs font-black text-slate-400">{item.snapshot_date}</p>
                      <p className="text-xl font-black mt-1 text-slate-900">{formatCurrency(Number(item.total_assets))}원</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => handleEditSnapshot(item)} className="text-xs font-black text-indigo-600 bg-white px-4 py-2 rounded-xl shadow-sm border border-slate-200">수정</button>
                      <button onClick={() => handleDeleteSnapshot(item.id)} className="text-xs font-black text-rose-500 bg-white px-4 py-2 rounded-xl shadow-sm border border-slate-200">삭제</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}