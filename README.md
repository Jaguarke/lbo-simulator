# Interactive LBO-Deal Screener & Returns Simulator

An institutional-grade **5-Year Leveraged Buyout (LBO) Financial Modeling Engine** paired with a dark-mode **Private Equity Deal Workbench** UI. Built to screen mid-market buyouts, public take-private candidates (`yfinance`), and private CIM targets (CSV) in real time, and synthesize model outputs into a downloadable **1-Page Investment Committee (IC) Screening Memo**.

---

## Key Features

- **5-Year Institutional LBO Engine (`backend/engine.py`):**
  - **Sources & Uses (Year 0):** Automatic Sponsor Equity plug with strict balance assertion (`Total Sources == Total Uses`).
  - **Operating & Levered FCF Schedule (Years 1–5):** Dynamic revenue growth, EBITDA margin trajectory, D&A, CapEx, incremental Net Working Capital, straight-line 5-year financing fee amortization, and corporate cash taxes (`max(0, EBT * tax_rate)`).
  - **Iterative Interest Circularity Solver:** Computes Senior Debt cash interest on `(Beginning + Ending) / 2` via fixed-point convergence (tolerance `1e-6`, max `50` iterations), with a toggle for beginning-balance mode.
  - **Debt Waterfall & Distress Handling:** Senior Debt mandatory amortization (`5.0%` of initial principal) + optional excess FCF cash sweep (`75.0%`), Mezzanine cash + compounding PIK interest, debt balance flooring at `0.0` with cash accumulation, and an emergency liquidity revolver draw when FCF turns negative.
- **Returns, Value Creation Bridge & 5×5 Sensitivity (`backend/sensitivity.py`):**
  - Selectable exit horizon (`Year 3`, `Year 4`, or `Year 5`), `MOIC`, and `IRR` (`numpy_financial.irr`).
  - Exact 3-driver **Value Creation Bridge** (`EBITDA Growth`, `Multiple Expansion`, `Deleveraging & Cash Generation`) plus explicit `Entry Fees Drag` reconciling identically to `Exit Equity - Initial Sponsor Equity`.
  - 5×5 conditional heatmap across **Exit EV/EBITDA Multiples** (`±2.0x`) and **Exit-Year EBITDA Margins** (`±2.0%`) with live `IRR (%)` / `MOIC (x)` switching.
- **Target Company Data Import (`backend/market_data.py` & `ImportTargetModal.tsx`):**
  - **Public Take-Private Lookup:** Fetches live financials via `yfinance` (`GET /api/company/{ticker}`), calculates trading `EV / LTM EBITDA`, applies a `+25%` control premium entry multiple, extracts LTM D&A/CapEx ratios and 3Y historical Revenue CAGR, and auto-populates the model.
  - **Private Target CSV Upload:** Drag-and-drop CSV parser with a 1-click downloadable sample CSV template (`company_name, ltm_revenue, ltm_ebitda, da_pct, capex_pct, nwc_pct, revenue_growth`).
- **Automated Risk Screening & IC Memo Generator (`backend/memo_generator.py` & `ICMemoModal.tsx`):**
  - Programmatically evaluates 5 institutional deal checks: `20.0%` IRR hurdle, `> 5.5x` entry / `> 3.5x` exit leverage, `< 2.0x` minimum interest coverage, `> 50%` multiple-expansion reliance, and negative Levered FCF.
  - Generates a 1-page executive IC Memo with verdict (`Proceed to Diligence`, `Marginal — Requires Operational Upside`, or `Pass`), editable **Deal Thesis / Analyst Notes**, **Copy Markdown**, **Download `.md`**, and **Print / Save as PDF** (`@media print` layout isolation).

---

## Financial Methodology & Modeling Conventions

| Driver / Formula | Institutional Convention Used |
|---|---|
| **Entry Valuation** | `Purchase EV = LTM EBITDA × Entry EV/EBITDA Multiple`; `Sponsor Equity = Total Uses - Total Debt` |
| **Senior Cash Interest** | `((Beg Senior + End Senior) / 2) × Senior Rate` solved iteratively (`tol = 1e-6`, `max_iter = 50`) |
| **Mezzanine PIK Interest** | Deducted in EBT (tax-shielded), added back as non-cash in Levered FCF, and compounded onto Mezzanine principal |
| **Levered FCF (Pre-Sweep)** | `Net Income + D&A + Fee Amort. + PIK Interest - CapEx - ΔNWC - Mandatory Senior Amort.` |
| **Value Creation Bridge** | `(Exit EBITDA - Entry EBITDA) × Entry Mult. + (Exit Mult. - Entry Mult.) × Exit EBITDA + (Entry Net Debt - Exit Net Debt) - Entry Fees == Sponsor Equity Gain` |
| **Liquidity Shortfalls** | Negative FCF draws down Cash first and then draws an emergency Revolver facility (`Cash >= 0.0` invariant) |

---

## Architecture & Tech Stack

- **Backend:** Python 3.12, FastAPI, Pydantic v2, NumPy, `numpy-financial`, Pandas, `yfinance`, Pytest.
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (dark institutional slate/navy theme with `tabular-nums`), Recharts, Lucide React.

```text
├── backend/
│   ├── __init__.py
│   ├── main.py              # FastAPI app, CORS, and REST endpoints
│   ├── models.py            # Pydantic v2 input/output & memo schemas
│   ├── engine.py            # 5-year LBO engine, circularity solver & waterfall
│   ├── sensitivity.py       # Value creation bridge & 5x5 sensitivity matrix
│   ├── market_data.py       # Public ticker lookup & take-private mapping (yfinance)
│   └── memo_generator.py    # Automated risk screening & IC memo synthesis
├── docs/
│   └── screenshots/
│       └── dashboard_workbench.png
├── frontend/
│   ├── src/
│   │   ├── api/lboClient.ts
│   │   ├── components/      # HeaderBar, AssumptionsSidebar, KpiRibbon, RiskAlertsStrip,
│   │   │                    # ChartsGrid, SensitivityHeatmap, FinancialTables, Modals
│   │   ├── types/lbo.ts
│   │   └── utils/           # Formatters & Base/Upside/Downside presets
│   └── package.json
├── tests/
│   ├── test_engine.py       # Core LBO accounting, edge-case & API tests
│   └── test_extensions.py   # Market data, risk flag & IC memo tests
├── .gitignore
├── launch_app.bat           # Silent Windows single-URL server + browser launcher
├── launch_app.vbs           # Hidden-window VBScript wrapper for Desktop shortcut
├── Procfile                 # Railway / Heroku unified web process
├── pyproject.toml
├── render.yaml              # Render.com Blueprint (Python + React static build)
├── requirements.txt
├── start.ps1                # Dev dual-server launcher for Windows PowerShell
├── start.sh                 # Dev dual-server launcher for macOS/Linux
└── README.md
```

---

## API Reference

- `GET /health` — Health check (`{"status": "ok"}`).
- `GET /api/defaults` — Returns default mid-market `LBOInputs`.
- `POST /api/calculate` — Runs the 5-year LBO model, 5×5 sensitivity matrix, and 5 automated `risk_flags`.
- `GET /api/company/{ticker}` — Fetches real-world financials via `yfinance` and maps take-private defaults.
- `POST /api/generate-memo` — Returns structured IC Memo sections, verdict, risk flags, and formatted Markdown.

Interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs` when the backend is running.

---

## Quick Start

### 1. Install Dependencies

**Backend (Python 3.11+):**
```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

**Frontend (Node.js 18+ / 22 LTS):**
```bash
cd frontend
npm install
cd ..
```

### 2. Run Locally (3 Options)

#### Option A: Single-URL Production Mode & Windows Desktop Shortcut (No Terminal)
Build the frontend once (`cd frontend && npm run build`), then double-click **`LBO Deal Screener.lnk`** on your Desktop (or **`launch_app.vbs`** in the project root). It starts the unified FastAPI server silently in the background and opens **`http://127.0.0.1:8000`** in your browser.

#### Option B: One-Command Dev Mode (Hot Reload)
**Windows (PowerShell):**
```powershell
.\start.ps1
```

**macOS / Linux:**
```bash
chmod +x start.sh
./start.sh
```

#### Option C: Manual Commands
```bash
# Single-URL mode (serves React dist + FastAPI API on port 8000)
cd frontend && npm run build && cd ..
uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
Open **`http://127.0.0.1:8000`** (single-URL mode) or **`http://127.0.0.1:5173`** (Vite dev mode) in your browser.

---

## Live Cloud Deployment (Render)

This repository includes a zero-config **`render.yaml`** Blueprint (and **`Procfile`** for Railway/Heroku) that builds the React bundle into `frontend/dist` and serves both the UI and API from a single URL:

1. Push this repository to **GitHub** (e.g., via GitHub Desktop).
2. Log in to **[Render.com](https://render.com)** → click **New +** → **Blueprint** (or **Web Service**), and connect your GitHub repository.
3. Click **Apply** / **Deploy** — Render automatically installs Python & Node dependencies, builds `frontend/dist`, runs `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`, and gives you a live public `https://<your-app>.onrender.com` URL.

---

## Screenshots & Verification Artifacts

![LBO Deal Screener & Returns Simulator Workbench](docs/screenshots/dashboard_workbench.png)

### Verification & Testing

Run the backend test suite:
```bash
pytest -v
```

Run TypeScript typechecking and production bundle build:
```bash
cd frontend && npm run build
```

All core financial invariants (Sources & Uses balance, Value Creation Bridge exact reconciliation, high-FCF debt floor & cash build, negative-FCF liquidity revolver, circularity solver convergence, `yfinance` take-private mapping, and IC Memo risk-flag logic) are verified in `tests/test_engine.py` and `tests/test_extensions.py`, alongside live Chrome QA across normal and distressed scenarios. To capture updated screenshots locally, start both servers via `./start.sh` or `.\start.ps1` and open `http://127.0.0.1:5173`.
