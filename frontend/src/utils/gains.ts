import type { Candle, PortfolioPosition, Quote } from '../types'

export type Period = 'week' | 'month' | 'quarter' | 'total'

function pad2(value: number): string {
  return value < 10 ? `0${value}` : `${value}`
}

export function periodStart(period: Period, today: string): string {
  if (period === 'total') return ''

  const [year, month, day] = today.slice(0, 10).split('-').map(Number)

  if (period === 'month') {
    return `${year}-${pad2(month)}-01`
  }

  if (period === 'quarter') {
    const quarterStartMonth = Math.floor((month - 1) / 3) * 3 + 1
    return `${year}-${pad2(quarterStartMonth)}-01`
  }

  const current = new Date(Date.UTC(year, month - 1, day))
  const dow = current.getUTCDay()
  const offset = (dow + 6) % 7
  const monday = new Date(Date.UTC(year, month - 1, day - offset))
  return monday.toISOString().slice(0, 10)
}

export function heldGain(
  positions: PortfolioPosition[],
  quotes: Record<string, Quote | undefined>,
  histories: Record<string, Candle[] | undefined>,
  start: string,
): { gain: number; base: number; missing: string[] } {
  let gain = 0
  let base = 0
  const missing: string[] = []

  const addMissing = (symbol: string): void => {
    if (!missing.includes(symbol)) missing.push(symbol)
  }

  for (const position of positions) {
    const quote = quotes[position.symbol]
    const price = quote ? quote.price : null
    const rate = quote && quote.currency === 'EUR' ? 1 : quote?.fx_eur ?? null

    if (!price || !rate) {
      addMissing(position.symbol)
      continue
    }

    let basis: number

    if (start === '' || position.buy_date >= start) {
      basis = position.buy_price * position.quantity + (position.fees ?? 0)
    } else {
      const candles = histories[position.symbol]
      let reference: Candle | undefined
      if (candles) {
        for (const candle of candles) {
          if (candle.time < start) reference = candle
        }
      }

      if (!reference) {
        addMissing(position.symbol)
        continue
      }

      basis = reference.close * position.quantity
    }

    gain += (price * position.quantity - basis) * rate
    base += basis * rate
  }

  return { gain, base, missing }
}

export function saleGain(position: PortfolioPosition): number {
  return (
    ((position.sell_price ?? 0) * position.quantity -
      position.buy_price * position.quantity -
      (position.fees ?? 0) -
      (position.sell_fees ?? 0)) *
    (position.sell_fx_eur ?? 1)
  )
}

export function realizedGain(
  sales: PortfolioPosition[],
  start: string,
): { gain: number; base: number; count: number } {
  let gain = 0
  let base = 0
  let count = 0

  for (const sale of sales) {
    if ((sale.sell_date ?? '') < start) continue

    count += 1
    gain += saleGain(sale)
    base +=
      (sale.buy_price * sale.quantity + (sale.fees ?? 0)) *
      (sale.sell_fx_eur ?? 1)
  }

  return { gain, base, count }
}
