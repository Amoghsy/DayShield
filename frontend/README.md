# DayShield Frontend (React + TypeScript + Vite)

## Setup & Local Development

1. **Install dependencies**
   ```bash
   cd frontend
   npm install
   ```

2. **Configure Backend API URL**
   ```bash
   cp .env.example .env
   ```
   Default: `VITE_API_BASE_URL=http://127.0.0.1:8000` (if the Vite dev server runs on `http://localhost:5173`, ensure `CORS_ORIGINS` in the backend includes `http://localhost:5173`).

3. **Start the FastAPI Backend (separate terminal)**
   ```bash
   cd backend
   uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```

4. **Start the Frontend (separate terminal)**
   ```bash
   cd frontend
   npm run dev
   ```

5. **Verify Integration**
   - Open `http://localhost:5173` and confirm the header status badge shows **Backend Connected** (`GET /health`).
   - Grant Browser GPS or geocode a manual starting location, download `.ics` test events (`Download Test .ics` / `Download Online .ics`), and click **Run Live Analysis** or run a **Controlled Simulation** (`scenario_a`, `scenario_b`, `scenario_c`, `combined`).
   - Review agent pipeline status, approve a proposed recovery action, execute it with its one-time token, and inspect the audit trail.

## Build & Typecheck
```bash
cd frontend
npm run build
```
