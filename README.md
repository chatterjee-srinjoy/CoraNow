# Cora — Closed-Loop Cortisol Management for Women with PCOS/PCOD

> **"one small step, every day"**
> InterSystems Harvard HSIL Hackathon 2026

---

## What is Cora?

Cora is the first product that **measures cortisol**, **understands your pattern**, and **delivers a personalized intervention** — then **measures again** to show you it worked.

116 million women live with PCOS/PCOD. Their cortisol is chronically dysregulated. Their doctors tell them to "manage stress." No tool exists to actually do that — until now.

**The loop:**
```
Measure (USB-C biosensor, salivary cortisol, 3 min)
    ↓
Understand (IRIS FHIR + personal baseline + circadian pattern)
    ↓
Act (AI nudge: preference-matched, calendar-timed, Spotify-activated)
    ↓
Re-measure (see the 10-15% drop in your own data)
    ↓
Repeat
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile App | React Native (Expo) |
| Backend | Python FastAPI |
| Health Data Store | InterSystems IRIS for Health (FHIR R4) |
| AI Personalization | IRIS Vector Search + LangChain RAG + OpenAI |
| Calendar | Google Calendar API (OAuth 2.0) |
| Music | Spotify Web API |
| Wearables | Apple HealthKit / Google Health Connect |
| Hardware (simulated) | USB-C EIS biosensor (MIP cortisol) |

---

## Project Structure

```
CoraNow/
├── app/                          # React Native (Expo) mobile app
│   ├── src/
│   │   ├── screens/
│   │   │   ├── Onboarding/       # 5-step onboarding flow
│   │   │   ├── Dashboard/        # Main cortisol dashboard
│   │   │   ├── Measurement/      # Sensor simulation + reading
│   │   │   ├── Nudge/            # AI intervention card
│   │   │   └── Report/           # Weekly/monthly reports
│   │   ├── components/           # Reusable UI components
│   │   ├── services/             # API integrations
│   │   │   ├── fhir.js           # IRIS FHIR client
│   │   │   ├── spotify.js        # Spotify Web API
│   │   │   ├── calendar.js       # Google Calendar
│   │   │   └── healthkit.js      # Apple HealthKit / Health Connect
│   │   ├── ai/
│   │   │   └── nudgeEngine.js    # Client-side nudge request logic
│   │   ├── data/
│   │   │   └── syntheticPatients.js  # 20 PCOS synthetic patients
│   │   └── navigation/
│   │       └── AppNavigator.js
│   └── package.json
│
├── backend/                      # Python FastAPI backend
│   ├── main.py                   # FastAPI app entry point
│   ├── fhir/
│   │   ├── client.py             # IRIS FHIR REST client
│   │   └── resources.py          # FHIR resource builders
│   ├── ai/
│   │   ├── embeddings.py         # Vector embedding logic
│   │   ├── vector_search.py      # IRIS Vector Search queries
│   │   └── rag_pipeline.py       # LangChain RAG nudge generator
│   ├── data/
│   │   └── generate_synthetic.py # Seed 20 PCOS patients into IRIS
│   └── requirements.txt
│
├── docs/
│   ├── ARCHITECTURE.md           # Deep technical architecture
│   ├── FHIR_SCHEMA.md            # FHIR resource map
│   ├── AI_SYSTEM.md              # Vector search + RAG design
│   └── DEMO_SCRIPT.md            # 3-minute judge demo
│
└── README.md
```

---

## Quick Start (Hackathon Demo)

### 1. Start the backend
```bash
cd backend
pip install -r requirements.txt
# Set env vars:
# IRIS_HOST, IRIS_PORT, IRIS_USER, IRIS_PASS, OPENAI_API_KEY
python data/generate_synthetic.py   # Seeds IRIS with 20 PCOS patients
uvicorn main:app --reload --port 8000
```

### 2. Start the mobile app
```bash
cd app
npm install
npx expo start
```

### 3. Demo flow
1. Open app → Onboarding (pre-filled for demo)
2. Tap "Measure Cortisol" → Simulated sensor reads 18.2 ng/mL
3. AI nudge appears: "You're free until 11 AM. A 15-min walk dropped your cortisol 14% last Tuesday. Tap to start."
4. Tap Start → Spotify launches, timer runs
5. Post-intervention measure → 15.5 ng/mL, -14.8%
6. Show weekly trend chart → cortisol curve flattening over 4 weeks

---

## Key Differentiators

1. **Only PCOS-specific cortisol biosensing platform** — not a generic wellness app
2. **Real closed feedback loop** — before/after measurement proves the intervention worked
3. **InterSystems IRIS Vector Search** — personalization from similar PCOS women, not generic rules
4. **Schedule-aware nudges** — checks your calendar, only nudges when you're actually free
5. **Clinical-grade data export** — FHIR R4 compliant, clinicians can query it directly

---

## FHIR Resources Used

- `Patient` — demographics, PCOS diagnosis (ICD-10: E28.2), preferences, medications
- `Observation` — cortisol readings (LOINC: 2143-6), HRV, sleep, steps
- `CarePlan` — AI-generated intervention (activity, duration, Spotify playlist)
- `Procedure` — completed intervention with pre/post cortisol delta
- `DiagnosticReport` — weekly cortisol curve analysis
- `QuestionnaireResponse` — onboarding survey and check-ins
