import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getBatchQuotes } from '../services/api'
import { portfolioTotals } from '../utils/money'
import type { PortfolioPosition, Quote } from '../types'

/** Totaux du portefeuille en euros, partagés par tous les écrans (une seule requête). */
export function usePortfolioTotals(positions: PortfolioPosition[]) {
  const symbols = [...new Set(positions.map(p => p.symbol))].sort()
  const { data: quotes = {}, isSuccess, isPlaceholderData } = useQuery<Record<string, Quote | undefined>>({
    queryKey:        ['portfolio-quotes', symbols.join(',')],
    queryFn:         () => getBatchQuotes(symbols),
    enabled:         symbols.length > 0,
    refetchInterval: 60_000,
    staleTime:       30_000,
    placeholderData: keepPreviousData,   // pas de total à 0 pendant le rechargement
  })
  const totals = portfolioTotals(positions, quotes)
  return { quotes, ...totals, missing: isSuccess && !isPlaceholderData ? totals.missing : [] }
}
