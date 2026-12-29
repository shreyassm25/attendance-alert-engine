# Rule-Based Alert Engine for Attendance-Shortage Warnings

An intelligent college administration monitoring system that calculates student attendance percentages, evaluates configurable rule thresholds, detects at-risk students, and generates deduplicated shortage warnings with full alert history and CSV reporting.

## Technology Stack

- **Frontend:** React, TypeScript, Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Python, FastAPI, SQLite, SQLAlchemy, Pandas, Pydantic

## Project Structure

```text
attendance-alert-engine/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── requirements.txt
│   ├── app/
│   │   ├── __init__.py
│   │   ├── main.py                  # FastAPI application entrypoint & CORS/router wiring
│   │   ├── core/
│   │   │   ├── __init__.py
│   │   │   ├── config.py            # Environment settings
│   │   │   └── database.py          # SQLAlchemy engine, session & Base (Phase 2)
│   │   ├── models/                  # SQLAlchemy ORM models (Phase 2)
│   │   ├── schemas/                 # Pydantic request/response schemas (Phase 2)
│   │   ├── services/                # Pure attendance calculation, rule engine & Pandas reports
│   │   ├── routers/                 # Modular REST API endpoints
│   │   └── utils/                   # Seed data & helper utilities
│   └── tests/                       # Automated pytest suite
└── frontend/
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── tsconfig.json
    ├── tsconfig.node.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── index.css
        ├── main.tsx
        ├── api/                     # Typed REST API client modules
        ├── components/
        │   ├── layout/              # Sidebar, header, shell
        │   ├── common/              # Badges, modals, cards, tables, empty states
        │   ├── charts/              # Recharts visualizations
        │   ├── students/
        │   ├── attendance/
        │   ├── alerts/
        │   └── settings/
        ├── pages/                   # 7 core module pages
        ├── types/                   # Shared TypeScript interfaces
        └── utils/                   # Formatting & status helpers
```

## Setup Instructions

### 1. Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

API health check: `http://localhost:8000/api/health`
Interactive API docs: `http://localhost:8000/docs`

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Frontend dev server: `http://localhost:5173`

## Default Alert Rules

- **SAFE:** Attendance >= 75%
- **WARNING:** Attendance >= 65% and < 75%
- **CRITICAL:** Attendance < 65%

**Formula:** `Attendance Percentage = (Classes Attended / Total Classes) * 100`
