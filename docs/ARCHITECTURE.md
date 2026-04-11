# Cora — System Architecture

## End-to-End Data Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                        USER DEVICE (iPhone/Android)                  │
│                                                                       │
│  ┌──────────────┐    USB-C    ┌───────────────┐                      │
│  │  Cora Sensor │───────────▶│  React Native  │                      │
│  │  (simulated) │            │  Expo App      │                      │
│  └──────────────┘            └───────┬───────┘                      │
│                                       │ HTTPS                        │
└───────────────────────────────────────┼─────────────────────────────┘
                                        │
                     ┌──────────────────▼──────────────────┐
                     │         Python FastAPI Backend        │
                     │                                       │
                     │  ┌────────────┐  ┌────────────────┐  │
                     │  │ FHIR Layer │  │  AI/RAG Layer  │  │
                     │  └─────┬──────┘  └───────┬────────┘  │
                     └────────┼─────────────────┼───────────┘
                              │                 │
              ┌───────────────▼──┐   ┌──────────▼──────────┐
              │  InterSystems    │   │   OpenAI Embeddings  │
              │  IRIS for Health │   │   + LangChain RAG    │
              │                  │   └─────────────────────┘
              │  - FHIR R4 Store │
              │  - Vector Search │◀──── 20 synthetic PCOS
              │  - SQL Analytics │      patient vectors
              └──────────────────┘
```

---

## Layer 1: Hardware (Simulated)

**What it would be:** USB-C electrochemical biosensor
- MIP (molecularly imprinted polymer) recognition layer
- 3-electrode impedance array (Au working, Pt counter, Ag/AgCl reference)
- Single-frequency EIS at 100 Hz
- ARM Cortex-M0 ADC microcontroller
- Calibrated curve → ng/mL output
- No battery, no wireless, no onboard storage

**What it is for hackathon:**
- `SensorSimulator` class in React Native
- Generates a cortisol value based on:
  - Time of day (circadian curve)
  - User's stored baseline from FHIR
  - Small Gaussian noise (±1.2 ng/mL, CV ~8%)
  - Post-intervention: reduces by sampled effect size (8-18%)
- 3-second animation with "scanning" UI to simulate 3-minute measurement
- Returns: `{ value: 18.2, unit: "ng/mL", timestamp: ISO8601, quality: "GOOD" }`

**Why this is honest:** The product document explicitly states hardware is simulated. Judges know. The point is the software intelligence layer is fully functional.

---

## Layer 2: React Native App

### Navigation Structure
```
AppNavigator
├── AuthStack
│   ├── WelcomeScreen
│   └── OnboardingStack (5 steps)
│       ├── Step1_ClinicalContext
│       ├── Step2_ActivityPreferences  
│       ├── Step3_SchedulePreferences
│       ├── Step4_IntegrationSetup
│       └── Step5_FirstMeasurement
└── MainStack (Tab Navigator)
    ├── Tab: Dashboard (HomeScreen)
    ├── Tab: Measure (MeasurementScreen)
    ├── Tab: History (HistoryScreen)
    └── Tab: Report (ReportScreen)
    └── Modal: NudgeScreen (overlays any tab)
```

### State Management
- **React Context** for user profile, preferences, and current session
- **AsyncStorage** for local cache of last 7 days of readings
- **FHIR resources** as source of truth (fetched on app open, cached locally)

### Key Screens

#### HomeScreen (Dashboard)
Components:
1. `CortisolRingGauge` — animated ring showing current vs baseline, color-coded
2. `TodaysCurveChart` — line chart of today's readings with circadian expected overlay
3. `LastNudgeCard` — what you did last, what the result was
4. `WeeklyStreakBar` — habit completion streak
5. `MeasureNowButton` — primary CTA, always visible

#### MeasurementScreen
States:
1. `IDLE` — "Ready to measure. Plug in your Cora sensor." (simulated: just a button)
2. `SCANNING` — animated sensor graphic, 3s countdown, "Reading your cortisol..."
3. `COMPLETE` — reading displayed, context interpretation, CTA for nudge

#### NudgeScreen (Modal)
Components:
1. `CortisolContextBadge` — "18.2 ng/mL — above your usual for 9 AM"
2. `NudgeCard` — the specific recommended intervention
3. `PersonalizationRationale` — "Last Tuesday, this dropped your cortisol 14%"
4. `CalendarContext` — "You're free until 11:00 AM"
5. `SpotifyPlayer` — auto-starts linked playlist
6. `AcceptButton` / `DifferentSuggestionButton`

---

## Layer 3: Backend API

### Endpoints

```
POST /api/readings          # Store new cortisol reading as FHIR Observation
GET  /api/readings/{userId} # Fetch readings history
POST /api/nudge             # Generate personalized intervention
POST /api/interventions     # Log completed intervention as FHIR Procedure
GET  /api/report/{userId}   # Generate weekly DiagnosticReport
POST /api/onboarding        # Create Patient + QuestionnaireResponse
GET  /api/similar-users     # IRIS Vector Search results (for transparency)
GET  /api/health            # Health check
```

### `/api/nudge` — The Core Endpoint

**Request body:**
```json
{
  "userId": "patient-001",
  "reading": { "value": 18.2, "timestamp": "2026-04-10T09:45:00Z" },
  "calendarFreeSlots": ["10:00-11:00", "14:30-15:30"],
  "currentWeather": { "condition": "sunny", "temp_f": 68 },
  "recentInterventions": ["walk", "breathwork", "music"]
}
```

**Response:**
```json
{
  "nudge": {
    "type": "walk",
    "duration_minutes": 15,
    "headline": "You're free until 11 AM",
    "message": "A 15-min walk dropped your cortisol 14% last Tuesday. Today is sunny and 68°F. Your Cora Walk playlist is ready.",
    "spotify_playlist_id": "37i9dQZF1DX3rxVfibe1L0",
    "start_time": "10:00",
    "rationale": "Among 8 users with your cortisol pattern at this time of day, walking was the highest-efficacy intervention (mean delta: -13.2%)",
    "similar_users_count": 8,
    "confidence": 0.84
  }
}
```

---

## Layer 4: InterSystems IRIS for Health

### FHIR R4 Resource Model (Complete)

#### Patient Resource
```json
{
  "resourceType": "Patient",
  "id": "cora-patient-001",
  "extension": [
    {
      "url": "http://cora.health/fhir/StructureDefinition/pcos-preferences",
      "extension": [
        { "url": "favoriteActivities", "valueString": "[\"walk\",\"music\",\"breathwork\"]" },
        { "url": "chronotype", "valueString": "morning" },
        { "url": "environmentPreference", "valueString": "outdoors" },
        { "url": "spotifyConnected", "valueBoolean": true },
        { "url": "calendarConnected", "valueBoolean": true }
      ]
    }
  ],
  "condition": [{
    "code": {
      "coding": [{ "system": "http://hl7.org/fhir/sid/icd-10", "code": "E28.2", "display": "Polycystic ovarian syndrome" }]
    }
  }]
}
```

#### Observation Resource (Cortisol Reading)
```json
{
  "resourceType": "Observation",
  "id": "obs-001",
  "status": "final",
  "code": {
    "coding": [{
      "system": "http://loinc.org",
      "code": "2143-6",
      "display": "Cortisol [Mass/volume] in Saliva (oral fluid)"
    }]
  },
  "subject": { "reference": "Patient/cora-patient-001" },
  "effectiveDateTime": "2026-04-10T09:45:00Z",
  "valueQuantity": { "value": 18.2, "unit": "ng/mL", "system": "http://unitsofmeasure.org", "code": "ng/mL" },
  "interpretation": [{
    "coding": [{
      "system": "http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation",
      "code": "H",
      "display": "High"
    }]
  }],
  "extension": [{
    "url": "http://cora.health/fhir/StructureDefinition/quality-flag",
    "valueString": "GOOD"
  }]
}
```

#### CarePlan Resource (AI-Generated Nudge)
```json
{
  "resourceType": "CarePlan",
  "id": "cp-001",
  "status": "active",
  "intent": "plan",
  "subject": { "reference": "Patient/cora-patient-001" },
  "activity": [{
    "detail": {
      "kind": "ServiceRequest",
      "code": { "text": "walk" },
      "scheduledTiming": { "event": ["2026-04-10T10:00:00Z"] },
      "duration": { "value": 15, "unit": "min" },
      "extension": [
        { "url": "spotify-playlist-id", "valueString": "37i9dQZF1DX3rxVfibe1L0" },
        { "url": "ai-rationale", "valueString": "kNN match: 8 similar users, mean cortisol delta -13.2%" },
        { "url": "trigger-cortisol", "valueDecimal": 18.2 }
      ]
    }
  }]
}
```

#### Procedure Resource (Completed Intervention)
```json
{
  "resourceType": "Procedure",
  "id": "proc-001",
  "status": "completed",
  "subject": { "reference": "Patient/cora-patient-001" },
  "performedPeriod": {
    "start": "2026-04-10T10:00:00Z",
    "end": "2026-04-10T10:17:00Z"
  },
  "code": { "text": "walk" },
  "extension": [
    { "url": "pre-cortisol", "valueDecimal": 18.2 },
    { "url": "post-cortisol", "valueDecimal": 15.5 },
    { "url": "cortisol-delta-pct", "valueDecimal": -14.8 },
    { "url": "user-rating", "valueInteger": 5 },
    { "url": "actual-duration-minutes", "valueInteger": 17 }
  ]
}
```

### IRIS Vector Search Schema

Each user's context vector is a **128-dimensional float array** stored in IRIS:

```sql
-- IRIS SQL to create vector table
CREATE TABLE CoraUserVector (
  PatientId VARCHAR(64) PRIMARY KEY,
  ContextVector VECTOR(FLOAT, 128),
  LastUpdated TIMESTAMP
)

-- Query: find k=10 nearest neighbors to current user context
SELECT TOP 10 PatientId, VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS similarity
FROM CoraUserVector
ORDER BY similarity DESC
```

**Vector composition (128 dims):**
- dims 0-13: 7-day cortisol curve shape (14 readings normalized to [0,1])
- dims 14-15: current reading deviation from personal mean, from population mean
- dims 16-17: time-of-day (sin, cos encoding — preserves circular nature)
- dims 18-19: day-of-week (sin, cos)
- dims 20-21: menstrual cycle phase (sin, cos, if available; else 0.5)
- dims 22-23: sleep quality last night (duration z-score, quality score)
- dims 24-25: activity yesterday (steps z-score, active minutes)
- dims 26-27: HRV (morning HRV, 7-day trend)
- dims 28-37: calendar density (10 buckets: 9am-7pm, is_slot_free flag)
- dims 38-57: activity preference vector (20 activities, 0-1 enjoyment score)
- dims 58-77: intervention history (last 20 interventions: type_encoded)
- dims 78-97: intervention outcomes (last 20: cortisol delta normalized)
- dims 98-107: phenotype flags (BMI z-score, insulin resistance proxy, medication flags)
- dims 108-127: padding / future features (zeros)

---

## Layer 5: AI Nudge Engine (RAG Pipeline)

### Full Decision Pipeline

```
Input: { reading, userId, calendarSlots, weather }
  │
  ▼
1. FETCH USER CONTEXT from IRIS FHIR
   - Last 7 days of Observations (cortisol + wearable)
   - Patient preferences + intervention history
   - Most recent QuestionnaireResponse
  │
  ▼
2. BUILD CONTEXT VECTOR (128-dim)
   - encode_cortisol_curve(readings_7d)
   - encode_time_features(now)
   - encode_sleep_hrv(wearable_observations)
   - encode_calendar(free_slots)
   - encode_preferences(patient.extension)
   - encode_intervention_history(procedures)
  │
  ▼
3. IRIS VECTOR SEARCH (kNN, k=10)
   SQL: SELECT TOP 10 PatientId, VECTOR_DOT_PRODUCT(...)
   Returns: [similar_patient_ids, similarity_scores]
  │
  ▼
4. RETRIEVE BEST INTERVENTIONS for similar users
   - For each similar patient: fetch Procedures WHERE outcome > -10%
   - Group by intervention type, compute mean delta
   - Filter by current user's preference profile
   - Filter by available calendar slots
  │
  ▼
5. SELECT TOP INTERVENTION
   score = (mean_delta * 0.5) + (preference_score * 0.3) + (recency_penalty * 0.2)
   → "walk" wins with score 0.84
  │
  ▼
6. LLM GENERATION (LangChain + GPT-4o-mini)
   System prompt: PCOS-aware, empowering, non-alarming tone
   Context: user name, reading, selected intervention, personal history, weather, calendar
   → Natural language nudge card
  │
  ▼
7. STORE as FHIR CarePlan in IRIS
8. RETURN nudge JSON to app
```

### Cold Start Handling

Week 1 (0-6 readings): Vector search uses **demographic similarity** only (age bracket, BMI range, phenotype). Falls back to evidence-based defaults from published RCTs:
- 9-11 AM + cortisol >15 ng/mL → walking (Frontiers in Endo, 2022: -12.4% mean)
- 2-4 PM slump + cortisol elevated → breathwork (Frontiers Psych, 2017: -8.1%)
- Evening + sleep concern → wind-down music (PLOS ONE, 2013: -6.2%)

Week 2+ (7-20 readings): Personal baseline established. Vector search supplements evidence base.

Week 5+ (21+ readings): Full personalization. Personal outcome history dominates.

---

## Failure Modes and Mitigations

| Failure | Detection | Response |
|---|---|---|
| False low reading (missed high cortisol) | Impedance baseline OOR | Block reading, prompt retry with new strip |
| Sudden value spike (likely contamination) | >3 SD from 7-day mean | Flag as "unusual, retry after 30 min fast" |
| API timeout (IRIS, Spotify, Calendar) | 3s timeout + retry | Graceful fallback: last cached nudge |
| No free calendar slots | Calendar query returns empty | "No scheduled time? Here's a 5-min desk reset." |
| Spotify not connected | Missing OAuth token | Fall back to text-only nudge, prompt reconnect |
| 4 weeks no cortisol response | Trend analytics | In-app prompt: "Consider sharing your data with your doctor" + export CTA |
| User marks nudge "not for me" 3x same type | Preference feedback loop | Suppress type, boost alternatives |
| Pregnancy mode trigger | Onboarding flag or user sets | Pause cortisol coaching, switch to general wellness |
