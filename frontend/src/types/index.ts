export interface Quote {
  symbol: string
  price: number
  prev_close: number
  change: number
  change_pct: number
  volume: number
  market_cap: number
  currency: string
  fx_eur?: number | null   // euros pour 1 unité de `currency`
}

export interface Candle {
  time: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface Indicators {
  rsi: number
  macd: number
  macd_signal: number
  bb_upper: number
  bb_lower: number
  sma20: number
  sma50: number | null
  signal: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE'
}

export interface Article {
  source: string
  title: string
  summary: string
  url: string
  date: string
}

export interface FeeBreakdown {
  montant_brut: number
  courtage: number
  ttf: number
  srd: number
  droits_garde_annuels: number
  total_frais: number
  montant_net_achat: number
  montant_net_vente: number
  taux_effectif_pct: number
  seuil_rentabilite_par_action: number
  methode: string
  types_ordres: string[]
  note: string
}

export interface AIAnalysis {
  sentiment: 'HAUSSIER' | 'BAISSIER' | 'NEUTRE'
  score: number
  resume: string
  points_cles: string[]
  risques: string[]
  horizon: string
}

export interface WatchlistItem {
  symbol: string
  name: string
}

export interface SearchResult {
  symbol: string
  name: string
  exchange: string
  type: string
  market: string
}

export interface MarketIndex {
  name: string
  symbol: string
  price: number
  change_pct: number
  change: number
}

export interface PortfolioPosition {
  id: string
  symbol: string
  name: string
  quantity: number
  buy_price: number
  buy_date: string
  fees?: number      // frais de courtage, dans la devise de l'action — optionnel, défaut 0
  notes?: string
  // Lot vendu : renseignés à la vente
  sell_price?: number
  sell_date?: string
  sell_fees?: number     // frais de vente, dans la devise de l'action
  sell_fx_eur?: number   // euros pour 1 unité de devise au moment de la vente
}

// ── Simulateur (Labo Trading) — 100% isolé du vrai portfolio ──────────────────
export interface VirtualPosition {
  id: string
  symbol: string
  name: string
  quantity: number
  buy_price: number
  buy_date: string
  fees?: number
}

export interface SimulatorCapital {
  balance: number
  starting_capital: number
}
