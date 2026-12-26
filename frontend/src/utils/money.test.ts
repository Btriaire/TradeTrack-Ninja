// node --experimental-strip-types src/utils/money.test.ts
import assert from 'node:assert/strict'
// @ts-ignore
import { currencySymbol, portfolioTotals } from './money.ts'

const pos = (symbol: string, quantity: number, buy_price: number, fees = 0) =>
  ({ id: symbol, symbol, name: symbol, quantity, buy_price, buy_date: '2026-01-01', fees })
const quote = (price: number | null, currency: string, fx_eur: number | null) => ({ price, currency, fx_eur }) as any

const t = portfolioTotals([pos('US', 10, 100, 10), pos('FR', 1, 50)], { US: quote(120, 'USD', 0.5), FR: quote(60, 'EUR', 1) })
assert.deepEqual([t.cost, t.value, t.fees, t.pnl], [555, 660, 5, 105])

const m = portfolioTotals([pos('A', 1, 10), pos('A', 1, 10), pos('B', 1, 10), pos('C', 1, 10)], { B: quote(0, 'EUR', 1), C: quote(10, 'USD', null) })
assert.deepEqual([m.missing, m.cost, m.pct], [['A', 'B', 'C'], 0, 0])
assert.equal(currencySymbol('USD'), '$')
console.log('money ok')
