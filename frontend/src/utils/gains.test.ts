// node --experimental-strip-types src/utils/gains.test.ts
import assert from 'node:assert/strict'
// @ts-ignore
import { heldGain, periodStart, realizedGain } from './gains.ts'

assert.equal(periodStart('week', '2026-12-27'), '2026-12-21')   // dimanche
assert.equal(periodStart('week', '2027-01-01'), '2026-12-28')   // chevauche l'année
assert.equal(periodStart('month', '2026-12-26'), '2026-12-01')
assert.equal(periodStart('quarter', '2026-12-26'), '2026-10-01')

const pos = (o: object) => ({ id: 'x', symbol: 'A', name: 'A', quantity: 10, buy_price: 100, buy_date: '2026-01-01', fees: 10, ...o }) as any
const quotes = { A: { price: 120, currency: 'USD', fx_eur: 0.5 } } as any
const hist = { A: [{ time: '2026-11-30', close: 110 }, { time: '2026-12-01', close: 115 }] } as any
assert.equal(heldGain([pos({})], quotes, hist, '').gain, 95)                                   // depuis l'achat, frais inclus
assert.equal(heldGain([pos({})], quotes, hist, '2026-12-01').gain, 50)                         // clôture avant la période
assert.equal(heldGain([pos({ buy_date: '2026-12-02' })], quotes, hist, '2026-12-01').gain, 95) // acheté pendant la période
assert.deepEqual(heldGain([pos({})], quotes, {}, '2026-12-01'), { gain: 0, base: 0, missing: ['A'] })

const sale = pos({ sell_price: 130, sell_date: '2026-12-05', sell_fx_eur: 0.5 })
assert.deepEqual(realizedGain([sale], '2026-12-01'), { gain: 145, base: 505, count: 1 })
assert.equal(realizedGain([{ ...sale, sell_fees: 20 }], '').gain, 135)
assert.equal(realizedGain([sale], '2026-12-06').count, 0)
console.log('gains ok')
