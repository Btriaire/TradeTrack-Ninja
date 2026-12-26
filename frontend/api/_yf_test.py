"""python3 api/_yf_test.py"""
import _yf
D = 86400
def res(closes, rmt): return {"timestamp":[i*D+3600 for i in range(len(closes))],"indicators":{"quote":[{"close":closes}]},"meta":{"regularMarketTime":rmt,"gmtoffset":0}}
assert _yf._prev_close(res([1,2,3], 2*D+5000)) == 2      # séance en cours exclue
assert _yf._prev_close(res([1,None,3], 2*D+5000)) == 1   # jour férié
assert _yf._prev_close(res([1,2,3], 3*D+5000)) == 3      # bougie du jour pas encore créée
assert _yf._prev_close(res([], None)) is None
_yf.yf_chart = lambda s,*a: {"chart":{"result":[{"meta":{"regularMarketPrice":1.2}}]}}
assert _yf.yf_fx_eur("EUR") == 1.0 and _yf.yf_fx_eur("USD") == 1.2 and abs(_yf.yf_fx_eur("GBp")-0.012) < 1e-9
_yf.yf_history = lambda s,r: [{"close":100.0}]*60
assert _yf.yf_indicators("X")["rsi"] == 50 and _yf.yf_indicators("X")["signal"] == "NEUTRE"
_yf.yf_history = lambda s,r: [{"close":100.0+i**1.5} for i in range(60)]
assert _yf.yf_indicators("X")["rsi"] == 100 and _yf.yf_indicators("X")["signal"] == "NEUTRE"  # surachat
_yf.yf_chart = lambda s,*a: {"chart":{"result":[{"meta":{"gmtoffset":0},"timestamp":[0,D,4*D],"indicators":{"quote":[{"close":[0.8,0.9,1.0]}]}}]}}
assert _yf.yf_fx_eur_on("USD","1970-01-03") == 0.9 and _yf.yf_fx_eur_on("USD","1970-01-05") == 1.0  # week-end : dernier cours connu
assert _yf.yf_fx_eur_on("USD","1969-12-31") is None and _yf.yf_fx_eur_on("EUR","1970-01-03") == 1.0
print("yf ok")
