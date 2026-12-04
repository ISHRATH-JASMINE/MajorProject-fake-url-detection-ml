# Fake URL Detection using ML

A web application for classifying URLs into **Benign**, **Phishing**, **Malware**, and **Defacement**. It combines lexical URL analysis with a TF-IDF and LightGBM model, then presents the result with probability scores and explainable signals.

## Features

- **Single URL scanning** with four-class probabilities, 27 extracted lexical features, and a lexical risk signals panel.
- **Bulk scanning** by pasting URLs or uploading `.txt` / `.csv` files. Blank lines and duplicates are removed, missing schemes are normalized to `http://`, and results can be filtered and exported as CSV.
- **Trusted-domain context** for a curated set of domains and `.edu` / `.gov` hosts. A match is informational only: every URL is still classified by the ML model.
- **Leak-free model evaluation** with duplicate URL removal before splitting, train-only TF-IDF/scaling/SMOTE, per-class metrics, and a confusion matrix exported as JSON.
- **Scan history** for signed-in users, plus the ability to report incorrect predictions.
- **Model benchmarks** and an **admin portal** with scan analytics, audit and report review, CSV exports, and user role management.
- **Authentication and role-based access control** for regular users and administrators.

## Architecture

```mermaid
flowchart LR
    Browser["React + Vite frontend"] -->|"REST /api/*"| API["Express API"]
    API -->|"Mongoose"| DB[("MongoDB")]
    API -->|"/predict or /predict/batch"| ML["FastAPI inference service"]
    Artifacts["LightGBM model, TF-IDF vectorizer, scaler, label encoder"] --> ML
    ML -->|"prediction, features, and risk signals"| API
    API --> Browser
```

### Frontend

`frontend/` contains the React application built with Vite and Tailwind CSS. Its main pages are:

- URL Scanner
- Bulk Scan
- Scan History
- Model Benchmarks
- Admin Analytics and User Management

The frontend sends requests through `frontend/src/api.js`. In development, the API base URL is configurable with `VITE_API_URL`.

### Backend API

`backend/` is a Node.js/Express REST API. It validates requests, calls the ML service, persists scan records with Mongoose, and handles authentication and admin operations.

Main route groups:

| Route | Purpose |
| --- | --- |
| `/api/auth` | Registration, login, and current-user information |
| `/api/scans` | Single scans, batch scans, user history, and incorrect-prediction reports |
| `/api/admin` | Analytics, audit logs, report review, exports, and user management |
| `/api/benchmark` | Proxies the ML holdout metrics for the benchmark page |
| `/api/health` | Reports MongoDB and ML-service health |

History, report, and audit lists use `page` (default `1`) and `limit` (default `20`, maximum `100`) query parameters. Batch scans accept at most 500 URLs per request. Authentication and scan routes have per-IP rate limits. The batch route sends all URLs to the ML service in one request. New scans store prediction probabilities, lexical features, lexical signals, and inference latency.

### ML inference service

`ml/` contains a FastAPI service. At startup, it loads the artifacts from `ml/ml_file/artifacts/`. The inference path:

1. Extracts the model's 27 lexical features and explainable lexical risk signals.
2. Records whether the root domain matches the curated allowlist.
3. Combines lexical features with TF-IDF features, scales the combined feature frame, and runs the LightGBM classifier for every URL.
4. Returns the model prediction and class probabilities, allowlist match and analysis note, extracted features, lexical signals, and inference time.

The service provides:

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Returns `{"status":"ok","model_loaded":true}` when artifacts are loaded; otherwise returns HTTP 503 |
| `GET /benchmark` | Leak-free holdout summary from `ml/ml_file/artifacts/benchmark_metrics.json` |
| `POST /predict` | Predict one URL |
| `POST /predict/batch` | Vectorized prediction for a list of URLs |
| `POST /predict-batch` | Legacy alias for batch prediction |

The model was trained using raw URL strings. Inference therefore preserves the submitted HTTP/HTTPS scheme to keep training and inference preprocessing consistent. The frontend adds `http://` to protocol-less entries before submitting them.

The training notebook removes conflicting labels and exact duplicate URLs before the split. Its final hybrid evaluation fits TF-IDF, scaling, and SMOTE on training data only, then exports overall and per-class metrics plus a labeled 4x4 confusion matrix to `ml/ml_file/artifacts/benchmark_metrics.json`. Re-run the notebook after changing the dataset or training pipeline to refresh the model artifacts and benchmark summary together.

## Repository layout

```text
backend/
  config/           MongoDB connection
  middleware/       Authentication, authorization, and error handling
  models/           Mongoose models
  routes/           Auth, scan, and admin API routes
  utils/            API response serialization
frontend/
  src/
    components/     Shared layout, scanner results, and UI
    pages/          Scanner, bulk scan, history, benchmarks, and admin pages
    utils/           URL validation and normalization
ml/
  main.py           FastAPI inference API
  ml_file/
    artifacts/      Model and preprocessing artifacts
    feature_extractor.py
    mp_final.ipynb  Training and model development notebook
  tests/            ML inference regression tests
```

## Requirements

- Python with `pip`
- Node.js and npm
- MongoDB (local or hosted)
- The model artifacts in `ml/ml_file/artifacts/`

## Run locally

Start MongoDB first, then run each service in a separate terminal from the repository root.

### 1. Install Python dependencies and start the ML service

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r ml\requirements.txt
uvicorn ml.main:app --reload --host 127.0.0.1 --port 8000
```

The ML service will be available at `http://127.0.0.1:8000`.

### 2. Configure and start the backend

Create `backend/.env` from `backend/.env.example` (PowerShell: `Copy-Item backend\.env.example backend\.env`) and set the required values:

| Variable | Description |
| --- | --- |
| `PORT` | Express port; defaults to `5000` |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Random signing secret of at least 32 characters |
| `JWT_EXPIRES_IN` | Token lifetime; defaults to `1d` |
| `ML_SERVICE_URL` | ML service base URL; for local development use `http://127.0.0.1:8000` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins; defaults to the local frontend origins |
| `TEST_MONGODB_URI` | Optional test-only MongoDB URI; tests use an ephemeral database when unset |

Install dependencies and run the development server:

```powershell
cd backend
npm install
npm run dev
```

For a non-watching start, use `npm start`.

> Keep real secrets in local environment files or a secret manager. Do not commit them.

### 3. Configure and start the frontend

Create `frontend/.env` from `frontend/.env.example` (PowerShell: `Copy-Item frontend\.env.example frontend\.env`). The default `VITE_API_URL` is `http://localhost:5000/api`.

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`).

## Validation

Run the ML regression tests from the repository root:

```powershell
python -m unittest discover -s ml/tests -v
```

Run the backend API integration suite (FastAPI is replaced by a local stub; tests use `TEST_MONGODB_URI` or an ephemeral MongoDB):

```powershell
cd backend
npm test
```

Run frontend lint and production build:

```powershell
cd frontend
npm run lint
npm run build
```
