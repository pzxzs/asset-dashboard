import 'dotenv/config'
import xlsx from 'xlsx'
import { createClient } from '@supabase/supabase-js'
import path from 'path'
import fs from 'fs'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error('Supabase 환경변수가 없습니다.')
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const filePath = path.resolve(process.cwd(), 'SPY_1d_20260421_205814.xlsx')

if (!fs.existsSync(filePath)) {
  throw new Error(`엑셀 파일을 찾을 수 없습니다: ${filePath}`)
}

function normalizeDate(value) {
  if (!value) return null

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const yyyy = value.getFullYear()
    const mm = String(value.getMonth() + 1).padStart(2, '0')
    const dd = String(value.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }

  if (typeof value === 'string') {
    // 이미 YYYY-MM-DD 형태면 그대로 사용
    const trimmed = value.trim()
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed
    }

    const parsed = new Date(trimmed)
    if (!Number.isNaN(parsed.getTime())) {
      const yyyy = parsed.getFullYear()
      const mm = String(parsed.getMonth() + 1).padStart(2, '0')
      const dd = String(parsed.getDate()).padStart(2, '0')
      return `${yyyy}-${mm}-${dd}`
    }
  }

  return null
}

const workbook = xlsx.readFile(filePath, { cellDates: true })
const sheetName = workbook.SheetNames[0]
const sheet = workbook.Sheets[sheetName]

// raw: false 로 읽어서 엑셀 표시값 기준으로 가져오기
const rows = xlsx.utils.sheet_to_json(sheet, { defval: null, raw: false })

console.log(`엑셀 원본 행 수: ${rows.length}`)
console.log('컬럼 예시:', Object.keys(rows[0] ?? {}))
console.log('첫 Date 값 예시:', rows[0]?.Date)

const rawPayload = rows
  .map((row) => {
    const priceDate = normalizeDate(row.Date)
    const closePrice = Number(row.Close)

    if (!priceDate || Number.isNaN(closePrice)) {
      return null
    }

    return {
      symbol: 'SPY',
      price_date: priceDate,
      close_price: closePrice,
      source: 'xlsx-backfill',
    }
  })
  .filter(Boolean)

console.log(`날짜/종가 변환 성공 행 수: ${rawPayload.length}`)

// 중복 제거
const uniqueMap = new Map()

for (const item of rawPayload) {
  const key = `${item.symbol}_${item.price_date}`
  uniqueMap.set(key, item)
}

const payload = Array.from(uniqueMap.values()).sort((a, b) =>
  a.price_date.localeCompare(b.price_date)
)

console.log(`중복 제거 후 행 수: ${payload.length}`)
console.log('가장 오래된 날짜:', payload[0]?.price_date)
console.log('가장 최신 날짜:', payload[payload.length - 1]?.price_date)

const chunkSize = 500

for (let i = 0; i < payload.length; i += chunkSize) {
  const chunk = payload.slice(i, i + chunkSize)

  const { error } = await supabase
    .from('benchmark_prices')
    .upsert(chunk, { onConflict: 'symbol,price_date' })

  if (error) {
    console.error('업서트 실패:', error.message)
    throw new Error(error.message)
  }

  console.log(
    `업서트 완료: ${i + 1} ~ ${Math.min(i + chunkSize, payload.length)}`
  )
}

console.log('SPY 장기 백필 완료')