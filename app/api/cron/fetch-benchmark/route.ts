import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'
import { fetchSPYMonthly } from '@/lib/fetch-spy'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const secret = searchParams.get('secret')
    const cronSecret = process.env.CRON_SECRET

    if (!cronSecret) {
      return NextResponse.json(
        { error: 'CRON_SECRET가 설정되지 않았습니다.' },
        { status: 500 }
      )
    }

    if (secret !== cronSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const rows = await fetchSPYMonthly()

    const { error } = await supabaseAdmin
      .from('benchmark_prices')
      .upsert(rows, { onConflict: 'symbol,price_date' })

    if (error) {
      return NextResponse.json(
        { error: `Supabase upsert 실패: ${error.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({
      ok: true,
      inserted: rows.length,
      latest: rows.at(-1) ?? null,
    })
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : '알 수 없는 오류',
      },
      { status: 500 }
    )
  }
}