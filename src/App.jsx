import { useState, useCallback } from "react";

const API_KEY = "d86hni9r01qgiu45fofgd86hni9r01qgiu45fog0";

const SECTOR_SYMBOLS = {
  All:     ["AAPL","MSFT","NVDA","TSLA","AMD","META","AMZN","GOOGL","NFLX","PYPL","SOFI","PLTR","RIVN","LCID","NIO","BBAI","SOUN","IONQ","QBTS","RXRX","SAVA","ACMR","IDEX","MARA","RIOT","CLSK","HIMS","CLOV","HOOD","DKNG"],
  Biotech: ["RXRX","SAVA","HIMS","CLOV","ACMR","IDEX","QBTS","IONQ","BBAI","SOUN"],
  Tech:    ["AAPL","MSFT","NVDA","AMD","META","GOOGL","PLTR","SOFI","HOOD","DKNG"],
  Energy:  ["MARA","RIOT","CLSK"],
  EV:      ["TSLA","RIVN","LCID","NIO"],
  Finance: ["PYPL","SOFI","HOOD","AMZN"],
};

const PRICE_RANGES = {
  All: { min: 0, max: Infinity },
  "Under $5": { min: 0, max: 5 },
  "$5–$20": { min: 5, max: 20 },
  "$20–$100": { min: 20, max: 100 },
  "Over $100": { min: 100, max: Infinity },
};

const VOLUME_THRESHOLDS = {
  All: 0, ">100K": 100000, ">500K": 500000, ">1M": 1000000, ">5M": 5000000,
};

const RSI_RANGES = {
  All: { min: 0, max: 100 },
  "Oversold (<40)": { min: 0, max: 40 },
  "Neutral (40–60)": { min: 40, max: 60 },
  "Overbought (>60)": { min: 60, max: 100 },
};

const MA_FILTERS = {
  All: "all",
  "Price > 50-day MA": "above50",
  "Price < 50-day MA": "below50",
  "50-day > 200-day (Bullish)": "golden",
  "50-day < 200-day (Bearish)": "death",
};

const WEEK52_FILTERS = {
  All: "all",
  "Near 52-Week High (>80%)": "nearHigh",
  "Near 52-Week Low (<20%)": "nearLow",
  "Middle Range (20–80%)": "mid",
};

const BETA_FILTERS = {
  All: "all",
  "Low (<0.5)": { min: 0, max: 0.5 },
  "Moderate (0.5–1.5)": { min: 0.5, max: 1.5 },
  "High (>1.5)": { min: 1.5, max: Infinity },
};

const PE_FILTERS = {
  All: "all",
  "Under 15 (Value)": { min: 0, max: 15 },
  "15–30 (Fair)": { min: 15, max: 30 },
  "Over 30 (Growth)": { min: 30, max: Infinity },
  "Negative (Loss)": "negative",
};

const DIVIDEND_FILTERS = {
  All: "all",
  "No Dividend": "none",
  ">1%": { min: 1, max: Infinity },
  ">3%": { min: 3, max: Infinity },
  ">5%": { min: 5, max: Infinity },
};

const ATH_FILTERS = {
  All: "all",
  "Within 10% of ATH": { min: 90, max: 100 },
  "10–30% off ATH": { min: 70, max: 90 },
  "30–50% off ATH": { min: 50, max: 70 },
  "Over 50% off ATH": { min: 0, max: 50 },
};

const EARNINGS_FILTERS = {
  All: "all",
  "Next 7 days": 7,
  "Next 30 days": 30,
  "Next 90 days": 90,
};

const SHORT_FLOAT_FILTERS = {
  All: "all",
  "Low (<5%)": { min: 0, max: 5 },
  "Moderate (5–15%)": { min: 5, max: 15 },
  "High (>15%)": { min: 15, max: Infinity },
  "Very High (>25%)": { min: 25, max: Infinity },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchQuote(sym) {
  const r = await fetch(`https://finnhub.io/api/v1/quote?symbol=${sym}&token=${API_KEY}`);
  return r.json();
}
async function fetchCandles(sym, days = 210) {
  const to = Math.floor(Date.now() / 1000);
  const from = to - days * 24 * 3600;
  const r = await fetch(`https://finnhub.io/api/v1/stock/candle?symbol=${sym}&resolution=D&from=${from}&to=${to}&token=${API_KEY}`);
  return r.json();
}
async function fetchMetrics(sym) {
  const r = await fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${sym}&metric=all&token=${API_KEY}`);
  return r.json();
}
async function fetchEarnings(sym) {
  const from = new Date().toISOString().split("T")[0];
  const to = new Date(Date.now() + 90 * 86400000).toISOString().split("T")[0];
  const r = await fetch(`https://finnhub.io/api/v1/calendar/earnings?symbol=${sym}&from=${from}&to=${to}&token=${API_KEY}`);
  return r.json();
}

function calcRSI(closes, period = 14) {
  if (closes.length < period + 1) return null;
  let gains = 0, losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d > 0) gains += d; else losses -= d;
  }
  let ag = gains / period, al = losses / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (period - 1) + (d > 0 ? d : 0)) / period;
    al = (al * (period - 1) + (d < 0 ? -d : 0)) / period;
  }
  if (al === 0) return 100;
  return Math.round(100 - 100 / (1 + ag / al));
}

function calcMA(closes, period) {
  if (closes.length < period) return null;
  const slice = closes.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcMomentum(closes) {
  if (closes.length < 5) return null;
  return ((closes[closes.length - 1] - closes[closes.length - 5]) / closes[closes.length - 5]) * 100;
}

const S = {
  select: {
    background: "#0f1a2e", border: "1px solid #1e3a5f", borderRadius: 6,
    padding: "8px 10px", color: "#e2e8f0",
    fontFamily: "'IBM Plex Mono', monospace", fontSize: 11,
    outline: "none", cursor: "pointer", width: "100%",
  },
  label: {
    fontSize: 10, color: "#64748b", display: "block", marginBottom: 4, letterSpacing: 1,
  },
};

function Badge({ label, color }) {
  const colors = { green: "#00ff9d", yellow: "#ffd700", red: "#ff4d6d", blue: "#60a5fa", purple: "#c084fc" };
  return (
    <span style={{
      background: `${colors[color]}22`, color: colors[color],
      border: `1px solid ${colors[color]}55`, borderRadius: 4,
      padding: "2px 7px", fontSize: 10, fontWeight: 700, letterSpacing: 1,
    }}>{label}</span>
  );
}

function FilterBox({ label, value, onChange, options }) {
  return (
    <div>
      <label style={S.label}>{label}</label>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={S.select}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </div>
  );
}

export default function StockScreener() {
  const [mode, setMode] = useState("swing");
  const [sector, setSector] = useState("All");
  const [priceRange, setPriceRange] = useState("All");
  const [volumeThreshold, setVolumeThreshold] = useState("All");
  const [rsiRange, setRsiRange] = useState("All");
  const [maFilter, setMaFilter] = useState("All");
  const [week52Filter, setWeek52Filter] = useState("All");
  const [betaFilter, setBetaFilter] = useState("All");
  const [peFilter, setPeFilter] = useState("All");
  const [dividendFilter, setDividendFilter] = useState("All");
  const [athFilter, setAthFilter] = useState("All");
  const [earningsFilter, setEarningsFilter] = useState("All");
  const [shortFloatFilter, setShortFloatFilter] = useState("All");
  const [customSymbols, setCustomSymbols] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [scanned, setScanned] = useState(0);

  const runScreen = useCallback(async () => {
    setLoading(true);
    setResults([]);
    setProgress(0);
    setScanned(0);

    const symbols = customSymbols.trim()
      ? customSymbols.toUpperCase().split(/[\s,]+/).filter(Boolean)
      : SECTOR_SYMBOLS[sector] || SECTOR_SYMBOLS.All;

    const found = [];

    for (let i = 0; i < symbols.length; i++) {
      const sym = symbols[i];
      setProgress(Math.round(((i + 1) / symbols.length) * 100));
      setScanned(i + 1);

      try {
        const [quote, candles, metrics, earnings] = await Promise.all([
          fetchQuote(sym),
          fetchCandles(sym, 210),
          fetchMetrics(sym),
          earningsFilter !== "All" ? fetchEarnings(sym) : Promise.resolve(null),
        ]);
        await sleep(300);

        if (!quote?.c || quote.c === 0) continue;

        const price = quote.c;
        const prevClose = quote.pc;
        const changePercent = prevClose ? ((price - prevClose) / prevClose) * 100 : 0;
        const volume = quote.v || 0;
        const closes = candles?.c || [];
        const highs = candles?.h || [];
        const lows = candles?.l || [];

        const rsi = calcRSI(closes);
        const ma50 = calcMA(closes, 50);
        const ma200 = calcMA(closes, 200);
        const momentum = calcMomentum(closes);

        const week52High = metrics?.metric?.["52WeekHigh"] || Math.max(...highs.slice(-252));
        const week52Low = metrics?.metric?.["52WeekLow"] || Math.min(...lows.slice(-252));
        const beta = metrics?.metric?.beta ?? null;
        const pe = metrics?.metric?.peNormalizedAnnual ?? null;
        const dividendYield = metrics?.metric?.["dividendYieldIndicatedAnnual"] ?? null;
        const shortFloat = metrics?.metric?.shortInterestPercent ?? null;

        // 52-week position (0–100%)
        const week52Range = week52High - week52Low;
        const week52Pos = week52Range > 0 ? ((price - week52Low) / week52Range) * 100 : 50;

        // % from ATH (approximate using 52-week high)
        const pctOfATH = week52High > 0 ? (price / week52High) * 100 : null;

        // Earnings check
        if (earningsFilter !== "All") {
          const days = EARNINGS_FILTERS[earningsFilter];
          const cutoff = Date.now() + days * 86400000;
          const earningsData = earnings?.earningsCalendar || [];
          const hasUpcoming = earningsData.some((e) => new Date(e.date).getTime() <= cutoff);
          if (!hasUpcoming) continue;
        }

        // Price filter
        const pf = PRICE_RANGES[priceRange];
        if (price < pf.min || price > pf.max) continue;

        // Volume filter
        if (volume < VOLUME_THRESHOLDS[volumeThreshold]) continue;

        // RSI filter
        if (rsiRange !== "All" && rsi !== null) {
          const rf = RSI_RANGES[rsiRange];
          if (rsi < rf.min || rsi > rf.max) continue;
        }

        // MA filter
        if (maFilter !== "All") {
          const maf = MA_FILTERS[maFilter];
          if (maf === "above50" && ma50 !== null && price <= ma50) continue;
          if (maf === "below50" && ma50 !== null && price >= ma50) continue;
          if (maf === "golden" && (ma50 === null || ma200 === null || ma50 <= ma200)) continue;
          if (maf === "death" && (ma50 === null || ma200 === null || ma50 >= ma200)) continue;
        }

        // 52-week filter
        if (week52Filter !== "All") {
          const wf = WEEK52_FILTERS[week52Filter];
          if (wf === "nearHigh" && week52Pos < 80) continue;
          if (wf === "nearLow" && week52Pos > 20) continue;
          if (wf === "mid" && (week52Pos < 20 || week52Pos > 80)) continue;
        }

        // Beta filter
        if (betaFilter !== "All" && beta !== null) {
          const bf = BETA_FILTERS[betaFilter];
          if (beta < bf.min || beta > bf.max) continue;
        }

        // P/E filter
        if (peFilter !== "All" && pe !== null) {
          const pef = PE_FILTERS[peFilter];
          if (pef === "negative" && pe >= 0) continue;
          if (pef !== "negative" && (pe < pef.min || pe > pef.max)) continue;
        }

        // Dividend filter
        if (dividendFilter !== "All") {
          const df = DIVIDEND_FILTERS[dividendFilter];
          if (df === "none" && dividendYield > 0) continue;
          if (df !== "none" && (dividendYield === null || dividendYield < df.min)) continue;
        }

        // ATH filter
        if (athFilter !== "All" && pctOfATH !== null) {
          const af = ATH_FILTERS[athFilter];
          if (pctOfATH < af.min || pctOfATH > af.max) continue;
        }

        // Short float filter
        if (shortFloatFilter !== "All" && shortFloat !== null) {
          const sf = SHORT_FLOAT_FILTERS[shortFloatFilter];
          if (shortFloat < sf.min || shortFloat > sf.max) continue;
        }

        // Mode filters
        if (mode === "swing") {
          if (Math.abs(changePercent) < 1) continue;
        } else {
          if (changePercent < -15 || price < 0.5) continue;
        }

        found.push({
          sym, price, changePercent, volume, rsi, momentum,
          ma50, ma200, week52High, week52Low, week52Pos,
          beta, pe, dividendYield, shortFloat, pctOfATH,
        });
      } catch { /* skip */ }
    }

    found.sort((a, b) => Math.abs(b.changePercent) - Math.abs(a.changePercent));
    setResults(found);
    setLoading(false);
  }, [mode, sector, priceRange, volumeThreshold, rsiRange, maFilter, week52Filter,
      betaFilter, peFilter, dividendFilter, athFilter, earningsFilter, shortFloatFilter, customSymbols]);

  const fmt = (n, dec = 2) => (n != null ? Number(n).toFixed(dec) : "—");
  const fmtVol = (v) => v >= 1e6 ? (v / 1e6).toFixed(1) + "M" : v >= 1e3 ? (v / 1e3).toFixed(0) + "K" : v;

  return (
    <div style={{
      minHeight: "100vh", background: "#060a12", color: "#e2e8f0",
      fontFamily: "'IBM Plex Mono', monospace", padding: "28px 20px",
      backgroundImage: "radial-gradient(ellipse at 20% 0%, #0f2027 0%, transparent 60%)",
    }}>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600;700&family=Space+Grotesk:wght@400;600;700&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{ marginBottom: 24, borderBottom: "1px solid #1e3a5f55", paddingBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
          <span style={{ fontSize: 22 }}>📈</span>
          <h1 style={{
            margin: 0, fontSize: 22, fontWeight: 700, fontFamily: "'Space Grotesk', sans-serif",
            background: "linear-gradient(90deg, #00ff9d, #60a5fa)",
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", letterSpacing: -1,
          }}>StockRadar Pro</h1>
        </div>
        <p style={{ margin: 0, color: "#64748b", fontSize: 11, letterSpacing: 1 }}>
          13-FILTER STOCK SCREENER · POWERED BY FINNHUB
        </p>
      </div>

      {/* Mode Toggle */}
      <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
        {["swing", "exclusion"].map((m) => (
          <button key={m} onClick={() => setMode(m)} style={{
            padding: "8px 18px", borderRadius: 6,
            border: mode === m ? "1px solid #00ff9d" : "1px solid #1e3a5f",
            background: mode === m ? "#00ff9d15" : "transparent",
            color: mode === m ? "#00ff9d" : "#64748b",
            fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700,
            fontSize: 11, cursor: "pointer", letterSpacing: 1,
          }}>
            {m === "swing" ? "⚡ SWING TRADE" : "🛡️ QUALITY FILTER"}
          </button>
        ))}
      </div>

      {/* All Filters */}
      <div style={{
        background: "#0a1628", border: "1px solid #1e3a5f55",
        borderRadius: 10, padding: "16px 18px", marginBottom: 18,
      }}>
        <div style={{ fontSize: 10, color: "#00ff9d", letterSpacing: 2, marginBottom: 14, fontWeight: 700 }}>
          ⚙ FILTERS — leave All for broadest results
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
          <FilterBox label="SECTOR" value={sector} onChange={setSector} options={Object.keys(SECTOR_SYMBOLS)} />
          <FilterBox label="PRICE RANGE" value={priceRange} onChange={setPriceRange} options={Object.keys(PRICE_RANGES)} />
          <FilterBox label="MIN VOLUME" value={volumeThreshold} onChange={setVolumeThreshold} options={Object.keys(VOLUME_THRESHOLDS)} />
          <FilterBox label="RSI RANGE" value={rsiRange} onChange={setRsiRange} options={Object.keys(RSI_RANGES)} />
          <FilterBox label="MOVING AVERAGE" value={maFilter} onChange={setMaFilter} options={Object.keys(MA_FILTERS)} />
          <FilterBox label="52-WEEK POSITION" value={week52Filter} onChange={setWeek52Filter} options={Object.keys(WEEK52_FILTERS)} />
          <FilterBox label="BETA (VOLATILITY)" value={betaFilter} onChange={setBetaFilter} options={Object.keys(BETA_FILTERS)} />
          <FilterBox label="P/E RATIO" value={peFilter} onChange={setPeFilter} options={Object.keys(PE_FILTERS)} />
          <FilterBox label="DIVIDEND YIELD" value={dividendFilter} onChange={setDividendFilter} options={Object.keys(DIVIDEND_FILTERS)} />
          <FilterBox label="% OFF ATH" value={athFilter} onChange={setAthFilter} options={Object.keys(ATH_FILTERS)} />
          <FilterBox label="EARNINGS DATE" value={earningsFilter} onChange={setEarningsFilter} options={Object.keys(EARNINGS_FILTERS)} />
          <FilterBox label="SHORT FLOAT %" value={shortFloatFilter} onChange={setShortFloatFilter} options={Object.keys(SHORT_FLOAT_FILTERS)} />
        </div>
      </div>

      {/* Custom Symbols */}
      <div style={{ marginBottom: 16 }}>
        <label style={S.label}>CUSTOM SYMBOLS (optional — overrides sector)</label>
        <input value={customSymbols} onChange={(e) => setCustomSymbols(e.target.value)}
          placeholder="e.g. SAVA IONQ RXRX BBAI NVDA"
          style={{ ...S.select, width: "100%", boxSizing: "border-box", padding: "9px 12px" }} />
      </div>

      {/* Run Button */}
      <button onClick={runScreen} disabled={loading} style={{
        padding: "11px 32px",
        background: loading ? "#1e3a5f" : "linear-gradient(90deg, #00ff9d, #00d4ff)",
        color: loading ? "#64748b" : "#060a12",
        border: "none", borderRadius: 6,
        fontFamily: "'IBM Plex Mono', monospace", fontWeight: 700,
        fontSize: 13, cursor: loading ? "not-allowed" : "pointer",
        letterSpacing: 1, marginBottom: 16,
      }}>
        {loading ? `SCANNING ${scanned}/${(customSymbols.trim() ? customSymbols.split(/[\s,]+/).filter(Boolean).length : SECTOR_SYMBOLS[sector].length)} · ${progress}%` : "▶ RUN SCREEN"}
      </button>

      {/* Progress Bar */}
      {loading && (
        <div style={{ height: 3, background: "#1e3a5f", borderRadius: 2, marginBottom: 18, overflow: "hidden" }}>
          <div style={{
            height: "100%", width: `${progress}%`,
            background: "linear-gradient(90deg, #00ff9d, #60a5fa)",
            transition: "width 0.3s", borderRadius: 2,
          }} />
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <>
          <div style={{ fontSize: 11, color: "#64748b", marginBottom: 10, letterSpacing: 1 }}>
            {results.length} MATCHES FOUND
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {results.map((r) => (
              <div key={r.sym} style={{
                background: "#0f1a2e", border: "1px solid #1e3a5f", borderRadius: 8,
                padding: "14px 16px",
              }}
                onMouseEnter={(e) => (e.currentTarget.style.borderColor = "#00ff9d55")}
                onMouseLeave={(e) => (e.currentTarget.style.borderColor = "#1e3a5f")}
              >
                {/* Row 1: main stats */}
                <div style={{ display: "grid", gridTemplateColumns: "70px repeat(5, 1fr)", gap: 10, marginBottom: 10 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, color: "#f1f5f9", alignSelf: "center" }}>{r.sym}</div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>PRICE</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>${fmt(r.price)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>CHANGE</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: r.changePercent >= 0 ? "#00ff9d" : "#ff4d6d" }}>
                      {r.changePercent >= 0 ? "+" : ""}{fmt(r.changePercent)}%
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>VOLUME</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{fmtVol(r.volume)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>RSI</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{r.rsi ?? "—"}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>BETA</div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{fmt(r.beta)}</div>
                  </div>
                </div>
                {/* Row 2: extra stats */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 10, marginBottom: 10, paddingTop: 8, borderTop: "1px solid #1e3a5f55" }}>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>50-DAY MA</div>
                    <div style={{ fontSize: 12, color: r.ma50 ? (r.price > r.ma50 ? "#00ff9d" : "#ff4d6d") : "#64748b" }}>
                      {r.ma50 ? `$${fmt(r.ma50)}` : "—"}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>200-DAY MA</div>
                    <div style={{ fontSize: 12, color: r.ma200 ? (r.price > r.ma200 ? "#00ff9d" : "#ff4d6d") : "#64748b" }}>
                      {r.ma200 ? `$${fmt(r.ma200)}` : "—"}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>52W HIGH</div>
                    <div style={{ fontSize: 12 }}>${fmt(r.week52High)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>P/E RATIO</div>
                    <div style={{ fontSize: 12 }}>{fmt(r.pe)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: "#64748b", marginBottom: 1 }}>DIV YIELD</div>
                    <div style={{ fontSize: 12 }}>{r.dividendYield ? fmt(r.dividendYield) + "%" : "—"}</div>
                  </div>
                </div>
                {/* Signals */}
                <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {r.changePercent > 5 && <Badge label="MOMENTUM" color="green" />}
                  {r.rsi !== null && r.rsi < 40 && <Badge label="OVERSOLD" color="yellow" />}
                  {r.rsi !== null && r.rsi > 60 && <Badge label="OVERBOUGHT" color="red" />}
                  {r.volume > 1000000 && <Badge label="HIGH VOL" color="blue" />}
                  {r.ma50 && r.ma200 && r.ma50 > r.ma200 && <Badge label="GOLDEN X" color="green" />}
                  {r.ma50 && r.ma200 && r.ma50 < r.ma200 && <Badge label="DEATH X" color="red" />}
                  {r.week52Pos > 80 && <Badge label="52W HIGH" color="green" />}
                  {r.week52Pos < 20 && <Badge label="52W LOW" color="yellow" />}
                  {r.beta !== null && r.beta > 2 && <Badge label="HIGH BETA" color="purple" />}
                  {r.shortFloat !== null && r.shortFloat > 20 && <Badge label="HIGH SHORT" color="red" />}
                  {r.momentum !== null && r.momentum > 5 && <Badge label="TRENDING" color="green" />}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {!loading && results.length === 0 && (
        <div style={{ textAlign: "center", color: "#334155", padding: "50px 0", fontSize: 12, letterSpacing: 1 }}>
          SET YOUR FILTERS AND RUN A SCREEN
        </div>
      )}

      <div style={{ marginTop: 36, color: "#334155", fontSize: 10, letterSpacing: 1 }}>
        ⚠ NOT FINANCIAL ADVICE · FOR RESEARCH ONLY · DATA VIA FINNHUB.IO
      </div>
    </div>
  );
}
