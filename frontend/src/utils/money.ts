import type { PortfolioPosition, Quote } from '../types'

export function currencySymbol(currency?: string): string {
  if (!currency) return '€'
  switch (currency) {
    case 'EUR': return '€'
    case 'USD': return '$'
    case 'GBP': return '£'
    case 'GBp': return 'p'
    case 'JPY': return '¥'
    default: return currency
  }
}

export function fmtMoney(v: number, dec = 0, cur = '€'): string {
  return v.toLocaleString('fr-FR', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + ' ' + cur
}

export interface PortfolioTotals {
  cost: number
  value: number
  fees: number
  pnl: number
  pct: number
  missing: string[]
}

export function portfolioTotals(
  positions: PortfolioPosition[],
  quotes: Record<string, Quote | undefined>
): PortfolioTotals {
  let cost = 0
  let value = 0
  let fees = 0
  const missing: string[] = []

  for (const pos of positions) {
    const quote = quotes[pos.symbol]
    const rate = quote?.currency === 'EUR' ? 1 : quote?.fx_eur
    if (!quote?.price || !rate) {
      if (!missing.includes(pos.symbol)) missing.push(pos.symbol)
      continue
    }

    const posCost = (pos.buy_price * pos.quantity + (pos.fees ?? 0)) * rate
    const posValue = quote.price * pos.quantity * rate
    const posFees = (pos.fees ?? 0) * rate

    cost += posCost
    value += posValue
    fees += posFees
  }

  const pnl = value - cost
  const pct = cost === 0 ? 0 : (pnl / cost) * 100

  return { cost, value, fees, pnl, pct, missing }
}
