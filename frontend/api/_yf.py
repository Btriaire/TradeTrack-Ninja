"""Helper Yahoo Finance partagé (underscore = pas de route Vercel)."""
import httpx, math, re
from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urlparse, parse_qs

YF_HEADERS = {
    "User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Accept":"*/*","Accept-Language":"fr-FR,fr;q=0.9,en;q=0.8",
    "Origin":"https://finance.yahoo.com","Referer":"https://finance.yahoo.com/",
}

def clean(v) -> Optional[float]:
    try:
        f=float(v); return None if (math.isnan(f) or math.isinf(f)) else round(f,2)
    except: return None

def cors(h,status=200):
    h.send_response(status)
    h.send_header("Content-type","application/json")
    h.send_header("Access-Control-Allow-Origin","*")
    h.send_header("Access-Control-Allow-Methods","GET,POST,OPTIONS")
    h.send_header("Access-Control-Allow-Headers","Content-Type")
    h.end_headers()

def qs_params(path):
    return {k:v[0] for k,v in parse_qs(urlparse(path).query).items()}

def slug(path, prefix):
    """Retourne les segments après /api/{prefix}/ ex: ['quote','MC.PA']"""
    parts=[p for p in urlparse(path).path.split("/") if p]
    try: i=parts.index(prefix); return parts[i+1:]
    except ValueError: return []

PERIOD_MAP={"1mo":"1mo","3mo":"3mo","6mo":"6mo","1y":"1y","2y":"2y","5y":"5y"}

def yf_chart(symbol, interval="1d", rng="5d", include_pre=False):
    url=f"https://query1.finance.yahoo.com/v8/finance/chart/{symbol}"
    r=httpx.get(url,params={"interval":interval,"range":rng,
        "includePrePost":"true" if include_pre else "false","events":"div,splits"},
        headers=YF_HEADERS,timeout=12,follow_redirects=True)
    return r.json()

_FX_CACHE = {}  # devise -> (taux, timestamp)

def _prev_close(res):
    if not res:
        return None
    meta = res.get("meta") or {}
    rmt = meta.get("regularMarketTime")
    if rmt is None:
        return None
    gmt = meta.get("gmtoffset") or 0
    local_day = (rmt + gmt) // 86400
    ts = res.get("timestamp") or []
    closes = (res.get("indicators") or {}).get("quote", [{}])[0].get("close") or []
    for i in range(len(ts) - 1, -1, -1):
        if i >= len(closes):
            continue
        c = closes[i]
        if c is None:
            continue
        if (ts[i] + gmt) // 86400 < local_day:
            return c
    return None

def yf_fx_eur(currency):
    if not currency or currency == "EUR":
        return 1.0
    if currency == "GBp":
        gbp = yf_fx_eur("GBP")
        if gbp is None:
            return None
        return gbp / 100
    import time
    now = time.time()
    cached = _FX_CACHE.get(currency)
    if cached and now - cached[1] < 3600:
        return cached[0]
    try:
        data = yf_chart(f"{currency}EUR=X", "1d", "5d")
        res = (data.get("chart") or {}).get("result") or [{}]
        meta = res[0].get("meta") or {}
        price = meta.get("regularMarketPrice")
        if price is None:
            raise ValueError("no price")
        _FX_CACHE[currency] = (price, now)
        return price
    except Exception:
        if cached:
            return cached[0]
        return None

def yf_fx_eur_on(currency, date):
    import datetime as _dt

    def _rate(cur, day):
        if not cur or cur == "EUR":
            return 1.0
        if cur == "GBp":
            gbp = _rate("GBP", day)
            return None if gbp is None else gbp / 100.0
        data = yf_chart(f"{cur}EUR=X", "1d", "5y")
        result = data["chart"]["result"][0]
        timestamps = result["timestamp"]
        gmtoffset = result["meta"]["gmtoffset"]
        closes = result["indicators"]["quote"][0]["close"]
        epoch = _dt.datetime(1970, 1, 1)
        best_value = None
        best_day = None
        for ts, close in zip(timestamps, closes):
            if close is None:
                continue
            local = (epoch + _dt.timedelta(seconds=ts + gmtoffset)).strftime("%Y-%m-%d")
            if local <= day and (best_day is None or local >= best_day):
                best_day = local
                best_value = close
        return best_value

    try:
        if not currency or currency == "EUR":
            return 1.0
        return _rate(currency, date)
    except Exception:
        return None

def yf_quote(symbol):
    try:
        data=yf_chart(symbol,"1d","5d")
        res=data.get("chart",{}).get("result")
        if not res: return {"symbol":symbol,"price":None}
        meta=res[0].get("meta",{})
        price=clean(meta.get("regularMarketPrice"))
        # chartPreviousClose = clôture avant toute la fenêtre de 5 jours, pas celle de la veille
        prev=clean(_prev_close(res[0]) or meta.get("previousClose") or meta.get("chartPreviousClose"))
        vol=meta.get("regularMarketVolume")
        change=pct=None
        if price and prev and prev!=0:
            change=round(price-prev,2); pct=round(change/prev*100,2)
        q0=res[0].get("indicators",{}).get("quote",[{}])[0]
        sp=[round(c,2) for c in q0.get("close",[]) if c is not None][-7:]
        return {"symbol":symbol,"price":price,"prev_close":prev,"change":change,
                "change_pct":pct,"volume":vol,"market_cap":None,
                "currency":meta.get("currency","EUR"),"fx_eur":yf_fx_eur(meta.get("currency")),"sparkline":sp}
    except Exception as e:
        return {"symbol":symbol,"price":None,"error":str(e)}

def yf_history(symbol, period="6mo", interval="1d"):
    try:
        data=yf_chart(symbol,interval,PERIOD_MAP.get(period,"6mo"))
        res=data.get("chart",{}).get("result")
        if not res: return []
        r0=res[0]; ts=r0.get("timestamp",[])
        q0=r0.get("indicators",{}).get("quote",[{}])[0]
        opens=q0.get("open",[]); highs=q0.get("high",[]); lows=q0.get("low",[])
        closes=q0.get("close",[]); vols=q0.get("volume",[])
        candles=[]
        for i,t in enumerate(ts):
            o=clean(opens[i] if i<len(opens) else None)
            h=clean(highs[i] if i<len(highs) else None)
            l=clean(lows[i]  if i<len(lows)  else None)
            c=clean(closes[i] if i<len(closes) else None)
            v=vols[i] if i<len(vols) else 0
            if None in (o,h,l,c): continue
            candles.append({"time":datetime.utcfromtimestamp(t).strftime("%Y-%m-%d"),
                "open":o,"high":h,"low":l,"close":c,"volume":int(v or 0)})
        return candles
    except: return []

def yf_indicators(symbol):
    candles=yf_history(symbol,"6mo")
    if len(candles)<20: return {}
    closes=[c["close"] for c in candles[-120:]]
    n=len(closes)
    # SMA
    sma20=round(sum(closes[-20:])/20,2) if n>=20 else None
    sma50=round(sum(closes[-50:])/50,2) if n>=50 else None
    # RSI 14
    gains,losses=[],[]
    for i in range(1,min(15,n)):
        d=closes[-i]-closes[-i-1]
        (gains if d>0 else losses).append(abs(d))
    ag=sum(gains)/14 if gains else 0; al=sum(losses)/14
    rsi=round(100*ag/(ag+al),2) if ag+al else 50.0
    # Simple MACD
    def ema(d,p):
        if len(d)<p: return d[-1] if d else 0
        k=2/(p+1); e=sum(d[:p])/p
        for x in d[p:]: e=x*k+e*(1-k)
        return e
    macds=[ema(closes[:i],12)-ema(closes[:i],26) for i in range(min(26,n),n+1)]
    macd=round(macds[-1],4)
    signal=round(ema(macds,9),4)
    # BB
    if n>=20:
        m=sum(closes[-20:])/20
        std=(sum((x-m)**2 for x in closes[-20:])/20)**0.5
        bb_upper=round(m+2*std,2); bb_lower=round(m-2*std,2)
    else: bb_upper=bb_lower=None
    # Le MACD donne le sens ; un RSI extrême dans ce même sens (surachat/survente) ramène à neutre
    sig="HAUSSIER" if macd>signal and rsi<=70 else "BAISSIER" if macd<signal and rsi>=30 else "NEUTRE"
    return {"rsi":rsi,"macd":macd,"macd_signal":signal,"bb_upper":bb_upper,"bb_lower":bb_lower,
            "sma20":sma20,"sma50":sma50,"signal":sig}

def yf_batch(symbols):
    from concurrent.futures import ThreadPoolExecutor, as_completed
    result={}
    with ThreadPoolExecutor(max_workers=min(len(symbols),8)) as pool:
        futures={pool.submit(yf_quote,s):s for s in symbols}
        for f in as_completed(futures):
            s=futures[f]
            try: result[s]=f.result()
            except: result[s]={"symbol":s,"price":None}
    return result

# ── Objectifs de cours analystes (quoteSummary — nécessite un "crumb") ────────
_YF_CRUMB_CACHE = {"cookie": None, "crumb": None, "ts": 0}
_YF_CRUMB_TTL = 50 * 60  # 50 min

def _get_yf_crumb():
    import time as _time
    now = _time.time()
    if _YF_CRUMB_CACHE["crumb"] and now - _YF_CRUMB_CACHE["ts"] < _YF_CRUMB_TTL:
        return _YF_CRUMB_CACHE["cookie"], _YF_CRUMB_CACHE["crumb"]
    client = httpx.Client(headers=YF_HEADERS, timeout=8, follow_redirects=True)
    try:
        client.get("https://fc.yahoo.com")
        r = client.get("https://query1.finance.yahoo.com/v1/test/getcrumb")
        crumb = r.text.strip()
        if not crumb or "{" in crumb:
            return None, None
        cookie = "; ".join(f"{k}={v}" for k, v in client.cookies.items())
        _YF_CRUMB_CACHE.update({"cookie": cookie, "crumb": crumb, "ts": now})
        return cookie, crumb
    except Exception:
        return None, None
    finally:
        client.close()

def yf_targets(symbol):
    cookie, crumb = _get_yf_crumb()
    if not crumb:
        return {"symbol": symbol, "error": "not available"}
    try:
        headers = dict(YF_HEADERS)
        if cookie: headers["Cookie"] = cookie
        url = f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{symbol}"
        r = httpx.get(url, params={"modules": "financialData,recommendationTrend", "crumb": crumb},
                      headers=headers, timeout=10)
        res = r.json().get("quoteSummary", {}).get("result")
        if not res:
            return {"symbol": symbol, "error": "not available"}
        fd = res[0].get("financialData", {}) or {}
        trend = (res[0].get("recommendationTrend", {}) or {}).get("trend", [])
        t0 = trend[0] if trend else {}
        def raw(d, k):
            v = d.get(k)
            return v.get("raw") if isinstance(v, dict) else v
        current = clean(raw(fd, "currentPrice"))
        mean = clean(raw(fd, "targetMeanPrice"))
        upside = round((mean - current) / current * 100, 1) if mean and current else None
        return {
            "symbol": symbol,
            "current_price": current,
            "target_mean": mean,
            "target_median": clean(raw(fd, "targetMedianPrice")),
            "target_high": clean(raw(fd, "targetHighPrice")),
            "target_low": clean(raw(fd, "targetLowPrice")),
            "upside_mean": upside,
            "recommendation_key": fd.get("recommendationKey", "hold"),
            "recommendation_score": clean(raw(fd, "recommendationMean")),
            "nb_analysts": raw(fd, "numberOfAnalystOpinions") or 0,
            "distribution": {
                "strongBuy": t0.get("strongBuy", 0), "buy": t0.get("buy", 0),
                "hold": t0.get("hold", 0), "sell": t0.get("sell", 0),
                "strongSell": t0.get("strongSell", 0),
            },
        }
    except Exception:
        return {"symbol": symbol, "error": "not available"}


def yf_profile(symbol):
    cookie, crumb = _get_yf_crumb()
    if not crumb:
        return {"symbol": symbol, "error": "not available"}
    try:
        headers = dict(YF_HEADERS)
        if cookie: headers["Cookie"] = cookie
        url = f"https://query1.finance.yahoo.com/v10/finance/quoteSummary/{symbol}"
        mods = "assetProfile,summaryDetail,defaultKeyStatistics,financialData,price"
        r = httpx.get(url, params={"modules": mods, "crumb": crumb}, headers=headers, timeout=10)
        res = r.json().get("quoteSummary", {}).get("result")
        if not res:
            return {"symbol": symbol, "error": "not available"}
        m = res[0]
        ap, sd, ks, fd, pr = (m.get(k) or {} for k in ("assetProfile", "summaryDetail", "defaultKeyStatistics", "financialData", "price"))
        def raw(d, k):
            v = d.get(k)
            return v.get("raw") if isinstance(v, dict) else v
        officers = ap.get("companyOfficers") or []
        return {
            "symbol": symbol,
            "name": pr.get("longName") or pr.get("shortName"),
            "currency": pr.get("currency") or "EUR",
            "sector": ap.get("sector"),
            "industry": ap.get("industry"),
            "country": ap.get("country"),
            "city": ap.get("city"),
            "website": ap.get("website"),
            "description": ap.get("longBusinessSummary"),
            "ceo": officers[0].get("name") if officers else None,
            "employees": clean(ap.get("fullTimeEmployees")),
            "market_cap": clean(raw(pr, "marketCap")),
            "enterprise_value": clean(raw(ks, "enterpriseValue")),
            "beta": clean(raw(sd, "beta")),
            "pe_trailing": clean(raw(sd, "trailingPE")),
            "pe_forward": clean(raw(ks, "forwardPE")),
            "peg_ratio": clean(raw(ks, "pegRatio")),
            "price_to_book": clean(raw(ks, "priceToBook")),
            "dividend_yield": clean(raw(sd, "dividendYield")),
            "debt_to_equity": clean(raw(fd, "debtToEquity")),
            "current_ratio": clean(raw(fd, "currentRatio")),
            "roe": clean(raw(fd, "returnOnEquity")),
            "profit_margin": clean(raw(fd, "profitMargins")),
            "revenue": clean(raw(fd, "totalRevenue")),
            "revenue_growth": clean(raw(fd, "revenueGrowth")),
            "ebitda": clean(raw(fd, "ebitda")),
        }
    except Exception:
        return {"symbol": symbol, "error": "not available"}
