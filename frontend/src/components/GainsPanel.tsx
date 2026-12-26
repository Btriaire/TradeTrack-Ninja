import { useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Undo2 } from 'lucide-react'
import { getHistory } from '../services/api'
import { usePortfolioTotals } from '../hooks/usePortfolioTotals'
import { heldGain, periodStart, realizedGain, saleGain, type Period } from '../utils/gains'
import { fmtMoney } from '../utils/money'
import type { PortfolioPosition } from '../types'

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'week', label: 'Semaine' },
  { value: 'month', label: 'Mois' },
  { value: 'quarter', label: 'Trimestre' },
  { value: 'total', label: 'Total' },
]

function signedMoney(value: number): string {
  const sign = value >= 0 ? '+' : '−'
  return `${sign}${fmtMoney(Math.abs(value))}`
}

function percentOf(gain: number, base: number): string {
  return `${((gain / base) * 100).toFixed(2)} %`
}

function gainColor(value: number): string {
  return value >= 0 ? 'text-emerald-400' : 'text-red-400'
}

function formatFrDate(value: string | null | undefined): string {
  if (!value) return '—'
  const datePart = value.slice(0, 10)
  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) return value
  return `${day}/${month}/${year}`
}

export function GainsPanel({
  positions,
  sales,
  onCancelSale,
}: {
  positions: PortfolioPosition[]
  sales: PortfolioPosition[]
  onCancelSale: (id: string) => void
}) {
  const [period, setPeriod] = useState<Period>('total')
  const { quotes } = usePortfolioTotals(positions)
  const uniqueSymbols = Array.from(new Set(positions.map((position) => position.symbol)))

  const queries = useQueries({
    queries: uniqueSymbols.map((symbol) => ({
      queryKey: ['history', symbol, 'gains-6mo'],
      queryFn: () => getHistory(symbol, '6mo'),
      staleTime: 3600000,
      enabled: period !== 'total',
    })),
  })

  if (positions.length === 0 && sales.length === 0) return null

  const today = new Date().toLocaleDateString('sv-SE')
  const start = periodStart(period, today)

  const histories: Record<string, (typeof queries)[number]['data']> = {}
  uniqueSymbols.forEach((symbol, index) => {
    histories[symbol] = queries[index]?.data
  })

  const held = heldGain(positions, quotes, histories, start)
  const realized = realizedGain(sales, start)
  const loading = positions.length > 0 && (Object.keys(quotes).length === 0 ||
    (period !== 'total' && queries.some((query) => query.isLoading)))
  const salesInPeriod = sales.filter((sale) => (sale.sell_date ?? '') >= start)
  const realizedSalesLabel = `${realized.count} vente${realized.count > 1 ? 's' : ''}`

  return (
    <section
      aria-label="Gains du portefeuille"
      className="bg-dark-800 rounded-xl border border-dark-600/50 overflow-hidden"
    >
      <div className="grid grid-cols-4 border-b border-dark-700">
        {PERIOD_OPTIONS.map((option) => {
          const active = period === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setPeriod(option.value)}
              className={`min-h-[44px] text-xs font-mono transition-colors ${
                active ? 'bg-accent-blue/20 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>

      <div className="grid grid-cols-2 divide-x divide-dark-700">
        <div className="p-4">
          <div className="text-xs text-slate-300">Gain potentiel</div>
          <div className="mt-0.5 text-[11px] text-slate-400">actions gardées</div>
          <div
            className={`mt-2 text-lg font-mono font-bold tabular-nums ${
              loading ? 'text-slate-400' : gainColor(held.gain)
            }`}
          >
            {loading ? '…' : signedMoney(held.gain)}
          </div>
          {!loading && held.base > 0 && (
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-400">
              {percentOf(held.gain, held.base)}
            </div>
          )}
        </div>

        <div className="p-4">
          <div className="text-xs text-slate-300">Gain réel</div>
          <div className="mt-0.5 text-[11px] text-slate-400">{realizedSalesLabel}</div>
          <div className={`mt-2 text-lg font-mono font-bold tabular-nums ${gainColor(realized.gain)}`}>
            {signedMoney(realized.gain)}
          </div>
          {realized.base > 0 && (
            <div className="mt-1 text-xs font-mono tabular-nums text-slate-400">
              {percentOf(realized.gain, realized.base)}
            </div>
          )}
        </div>
      </div>

      {!loading && held.missing.length > 0 && positions.length > 0 && (
        <div className="border-t border-dark-700 px-4 py-3 text-xs text-amber-400">
          Cours indisponible, hors calcul : {held.missing.join(', ')}
        </div>
      )}

      {salesInPeriod.length > 0 && (
        <details className="border-t border-dark-700">
          <summary className="min-h-[44px] flex items-center cursor-pointer text-xs text-slate-300 px-4">
            Ventes
          </summary>
          <ul className="border-t border-dark-700 divide-y divide-dark-700">
            {salesInPeriod.map((sale) => {
              const gain = saleGain(sale)
              return (
                <li
                  key={sale.id}
                  className="flex items-center justify-between gap-3 px-4 py-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-mono text-slate-200">{sale.symbol}</span>
                    <span className="text-slate-400">× {sale.quantity}</span>
                    <span className="text-slate-400 tabular-nums">
                      {formatFrDate(sale.sell_date)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`font-mono font-bold tabular-nums ${gainColor(gain)}`}>
                      {signedMoney(gain)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Annuler la vente ${sale.symbol}`}
                      onClick={() => {
                        if (
                          window.confirm(
                            'Annuler cette vente et remettre les actions dans le portefeuille ?'
                          )
                        ) {
                          onCancelSale(sale.id)
                        }
                      }}
                      className="h-11 w-11 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-dark-700 active:bg-dark-600 transition-colors"
                    >
                      <Undo2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </details>
      )}
    </section>
  )
}
