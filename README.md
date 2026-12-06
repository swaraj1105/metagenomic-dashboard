# Metagenomic Dashboard

A web dashboard for differential abundance analysis of metagenomic data. Upload a CSV of taxon counts for two environments, and the app compares them, tests each taxon for significance, and shows the results as an interactive volcano plot, heatmap and table.

## What it does

- Reads a taxon-by-sample count table from a CSV file.
- Compares **Environment 1** (first three numeric columns) against **Environment 2** (next three numeric columns).
- Computes the log2 fold change, a p-value and a Benjamini-Hochberg adjusted p-value for every taxon.
- Marks a taxon as significant when its adjusted p-value is below 0.05.
- Returns a SHA-256 hash of the uploaded file so you can show which file a result came from.
- Shows a volcano plot, a heatmap and a results table, and exports the full results as CSV.

## How the analysis works

For each taxon the backend:

1. Adds a pseudocount of 0.01 to every count, so zeros don't break the log.
2. Takes the mean of each environment and computes `log2(mean_env2 / mean_env1)`.
3. Runs Student's independent t-test (`scipy.stats.ttest_ind`) between the two groups of three samples.
4. Corrects the p-values for multiple testing with Benjamini-Hochberg FDR (`statsmodels`, alpha 0.05).
5. Computes `-log10(padj)` for the volcano plot.

## CSV input format

- The file must be a `.csv`.
- The first non-numeric column is used as the taxon name.
- There must be at least **6 numeric columns**: the first three are Environment 1 and the next three are Environment 2. Any further numeric columns are ignored.

Example:

```csv
Taxon,A1,A2,A3,B1,B2,B3
Bacteroides,52,48,50,410,395,402
Prevotella,50,47,53,49,51,46
```

Only the first five rows are inspected to detect column types, so keep column types consistent.

## Tech stack

| Part | Stack |
| --- | --- |
| Backend | Python 3.11, FastAPI, pandas, NumPy, SciPy, statsmodels |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, Recharts, Framer Motion, html-to-image, lucide-react |
| Hosting | Frontend on Vercel, backend on Render |

## Project structure

```
metagenomic-dashboard/
├── backend/
│   ├── main.py            # FastAPI app: POST /api/analyze
│   └── requirements.txt
└── frontend/
    ├── app/
    │   ├── page.tsx       # Upload flow and all charts/tables
    │   ├── layout.tsx
    │   └── globals.css
    └── package.json
```

## API

`POST /api/analyze` with a multipart form field named `file`.

Response:

```json
{
  "hash": "sha256 of the uploaded file",
  "data": [
    {
      "taxon": "Genus_0",
      "log2fc": 3.1393,
      "mean_env1": 48.01,
      "mean_env2": 423.01,
      "p_value": 7.98e-07,
      "padj": 1.86e-05,
      "neg_log10_padj": 4.73,
      "significant": true
    }
  ]
}
```

Errors: a non-CSV upload returns `400 Only CSV files are allowed.`, and a file with fewer than 6 numeric columns returns `400` with a "Dataset too small" message.

## Running locally

### Backend

```bash
cd metagenomic-dashboard/backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload
```

The API runs at http://127.0.0.1:8000, with interactive docs at `/docs`.

### Frontend

```bash
cd metagenomic-dashboard/frontend
npm install
npm run dev
```

Open http://localhost:3000. Requires Node.js 20.9 or newer.

By default the frontend calls the hosted Render backend (`https://metagenomic-dashboard.onrender.com`). To use your local backend, copy `frontend/.env.example` to `frontend/.env.local`, which sets:

```
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Restart `npm run dev` after changing it. The free Render instance can take a while to wake up on the first request.

## Limitations

- Fixed design: exactly three samples per environment, taken from the first six numeric columns.
- With three replicates per group, the t-test has little power; treat results as exploratory.
- The volcano plot shows the first 500 taxa; the heatmap and table show 100 rows. The CSV export contains everything.
- The hash is a fingerprint of the uploaded file, not a signature or proof of origin.
- CORS is open to all origins and there are no automated tests yet.
