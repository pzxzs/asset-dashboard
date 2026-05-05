import { fetchSPYMonthly } from '@/lib/fetch-spy'
import { createClient } from '@supabase/supabase-js'

export async function GET() {
  const data = await fetchSPYMonthly()

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  const { error } = await supabase
    .from('benchmark_prices')
    .upsert(data, {
      onConflict: 'symbol,price_date',
    })

  if (error) {
    return new Response(JSON.stringify(error), { status: 500 })
  }

  return new Response(JSON.stringify({ success: true }))
}