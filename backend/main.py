"""
main.py — Cora FastAPI backend

Entry point for the Cora AI coaching platform backend.
Connects InterSystems IRIS for Health (FHIR + Vector Search) with the mobile app.

Start with:
    uvicorn main:app --reload --port 8000

Environment variables:
    IRIS_HOST         IRIS hostname (default: localhost)
    IRIS_PORT         IRIS FHIR port (default: 52773)
    IRIS_USER         IRIS username (default: _SYSTEM)
    IRIS_PASS         IRIS password (default: SYS)
    OPENAI_API_KEY    OpenAI API key for LLM generation
    GOOGLE_CLIENT_ID  Google OAuth client ID
    GOOGLE_CLIENT_SECRET
    SPOTIFY_CLIENT_ID
    SPOTIFY_CLIENT_SECRET
"""

import os
import sys
from pathlib import Path
from datetime import datetime
from typing import Optional, List
import asyncio

# Load .env before anything else
from dotenv import load_dotenv
load_dotenv(Path(__file__).parent / '.env')

# Add backend dir to path so sub-packages resolve
sys.path.insert(0, str(Path(__file__).parent))

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from fhir.client import FHIRClient
from ai.rag_pipeline import CoraRAGPipeline
from ai.vector_search import IRISVectorSearch

app = FastAPI(
    title='Cora API',
    description='Closed-loop cortisol management for women with PCOS/PCOD',
    version='1.0.0',
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=['*'],  # tighten in production
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)

# Services (initialized at startup)
fhir_client: Optional[FHIRClient] = None
rag_pipeline: Optional[CoraRAGPipeline] = None
vector_search: Optional[IRISVectorSearch] = None


@app.on_event('startup')
async def startup():
    global fhir_client, rag_pipeline, vector_search
    fhir_client = FHIRClient()
    vector_search = IRISVectorSearch()
    rag_pipeline = CoraRAGPipeline()

    # Seed in-memory vector store with synthetic patients on startup
    # (Only runs when IRIS is not available — for hackathon demo)
    if not vector_search._use_iris:
        await _seed_memory_store()

    print('[OK] Cora backend started.')


async def _seed_memory_store():
    """Seed 20 synthetic PCOS patients into in-memory vector store at startup."""
    import sys
    sys.path.insert(0, str(Path(__file__).parent))
    try:
        import numpy as np
        from data.generate_synthetic import (
            generate_synthetic_population,
            generate_readings,
            generate_interventions,
            build_patient_vector,
        )
        patients = generate_synthetic_population(20)
        for p in patients:
            readings = generate_readings(p, days_back=7)
            interventions = generate_interventions(p, days_back=7)
            vec = build_patient_vector(p, readings, interventions)
            vec = vec / (np.linalg.norm(vec) + 1e-8)
            vector_search.upsert_user_vector(p['id'], vec)
            for iv in interventions:
                vector_search.store_intervention_outcome(
                    patient_id=p['id'],
                    activity_type=iv['activity'],
                    pre_cortisol=iv['pre_cortisol'],
                    post_cortisol=iv['post_cortisol'],
                    duration=iv['duration'],
                    timestamp=iv['start_time'],
                )
        print(f'[OK] Seeded {len(patients)} synthetic PCOS patients into vector store ({len(vector_search._outcome_store)} outcomes)')
        # Also update RAG pipeline's vector_search reference
        rag_pipeline.vector_search = vector_search
    except Exception as e:
        print(f'[WARN] Synthetic seeding failed: {e}')


@app.on_event('shutdown')
async def shutdown():
    if rag_pipeline:
        rag_pipeline.close()


# ─── HEALTH CHECK ────────────────────────────────────────────────────────────

@app.get('/api/health')
async def health():
    return {
        'status': 'ok',
        'service': 'cora-api',
        'iris_connected': fhir_client is not None,
        'timestamp': datetime.now().isoformat(),
    }


# ─── ONBOARDING ──────────────────────────────────────────────────────────────

class OnboardingRequest(BaseModel):
    patient: dict


@app.post('/api/onboarding')
async def onboarding(req: OnboardingRequest):
    """Create Patient FHIR resource + initial QuestionnaireResponse in IRIS."""
    try:
        # Create Patient resource
        result = await fhir_client.put_resource(req.patient)

        # Create initial QuestionnaireResponse
        survey_response = {
            'resourceType': 'QuestionnaireResponse',
            'status': 'completed',
            'subject': {'reference': f"Patient/{req.patient['id']}"},
            'authored': datetime.now().isoformat(),
            'item': [
                {'linkId': 'diagnosis', 'answer': [{'valueString': 'PCOS'}]},
                {'linkId': 'onboarding_complete', 'answer': [{'valueBoolean': True}]},
            ],
        }
        await fhir_client.post_resource(survey_response)

        return {'success': True, 'patientId': req.patient['id']}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── READINGS ────────────────────────────────────────────────────────────────

class ReadingRequest(BaseModel):
    userId: str
    value: float
    timestamp: str
    quality: str = 'GOOD'


@app.post('/api/readings')
async def post_reading(req: ReadingRequest, background_tasks: BackgroundTasks):
    """Store cortisol reading as FHIR Observation. Update user vector in background."""
    observation = {
        'resourceType': 'Observation',
        'status': 'final',
        'code': {
            'coding': [{
                'system': 'http://loinc.org',
                'code': '2143-6',
                'display': 'Cortisol [Mass/volume] in Saliva (oral fluid)',
            }]
        },
        'subject': {'reference': f"Patient/{req.userId}"},
        'effectiveDateTime': req.timestamp,
        'valueQuantity': {'value': req.value, 'unit': 'ng/mL',
                          'system': 'http://unitsofmeasure.org', 'code': 'ng/mL'},
        'extension': [{'url': 'http://cora.health/fhir/StructureDefinition/quality-flag',
                       'valueString': req.quality}],
    }

    try:
        result = await fhir_client.post_resource(observation)
        obs_id = result.get('id', f'obs-{datetime.now().timestamp():.0f}')
    except Exception:
        # IRIS not running — store locally and continue (demo mode)
        obs_id = f'obs-local-{datetime.now().timestamp():.0f}'
        result = {'id': obs_id}

    background_tasks.add_task(update_user_vector_background, req.userId)
    return {'success': True, 'id': obs_id, 'fhirId': obs_id}


@app.get('/api/readings/{userId}')
async def get_readings(userId: str, count: int = 50):
    """Fetch last N cortisol readings for a user."""
    try:
        bundle = await fhir_client.search_resources(
            resource_type='Observation',
            params={
                'subject': f'Patient/{userId}',
                'code': '2143-6',
                '_sort': '-date',
                '_count': count,
            }
        )
        readings = [
            {
                'id': e['resource']['id'],
                'value': e['resource']['valueQuantity']['value'],
                'timestamp': e['resource']['effectiveDateTime'],
                'quality': next(
                    (ext['valueString'] for ext in e['resource'].get('extension', [])
                     if 'quality-flag' in ext.get('url', '')),
                    'GOOD'
                ),
            }
            for e in bundle.get('entry', [])
        ]
        return {'readings': readings, 'count': len(readings)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── AI NUDGE ────────────────────────────────────────────────────────────────

class NudgeRequest(BaseModel):
    userId: str
    reading: dict
    calendarFreeSlots: List[dict] = []
    currentWeather: dict = {}


@app.post('/api/nudge')
async def get_nudge(req: NudgeRequest):
    """
    Generate a personalized intervention nudge.

    Full RAG pipeline:
    1. Fetch user context from IRIS FHIR
    2. Build 128-dim context vector
    3. IRIS Vector Search (kNN k=10)
    4. Rank interventions by efficacy + preference
    5. LLM generation of nudge text
    6. Store as FHIR CarePlan
    """
    try:
        # Fetch user context from IRIS
        user_context = await _build_user_context(req.userId)

        # Generate nudge
        nudge = await rag_pipeline.generate_nudge(
            user_context=user_context,
            reading=req.reading,
            calendar_free_slots=req.calendarFreeSlots,
            weather=req.currentWeather,
        )

        # Store as FHIR CarePlan
        care_plan = await _store_care_plan(req.userId, nudge, req.reading['value'])
        nudge['carePlanId'] = care_plan.get('id')

        return {'nudge': nudge, 'success': True}

    except Exception as e:
        print(f"Nudge generation error: {e}")
        # Return safe fallback nudge
        return {
            'nudge': _safe_fallback_nudge(),
            'success': False,
            'error': str(e),
        }


# ─── INTERVENTIONS ───────────────────────────────────────────────────────────

class InterventionRequest(BaseModel):
    userId: str
    activity: str
    preCortisol: float
    postCortisol: float
    deltaPct: float
    startTime: str
    endTime: str
    carePlanId: Optional[str] = None


@app.post('/api/interventions')
async def log_intervention(req: InterventionRequest, background_tasks: BackgroundTasks):
    """Log a completed intervention as FHIR Procedure + update outcome table."""
    procedure = {
        'resourceType': 'Procedure',
        'status': 'completed',
        'subject': {'reference': f"Patient/{req.userId}"},
        'performedPeriod': {'start': req.startTime, 'end': req.endTime},
        'code': {'text': req.activity},
        'basedOn': [{'reference': f"CarePlan/{req.carePlanId}"}] if req.carePlanId else [],
        'extension': [
            {'url': 'http://cora.health/fhir/StructureDefinition/pre-cortisol', 'valueDecimal': req.preCortisol},
            {'url': 'http://cora.health/fhir/StructureDefinition/post-cortisol', 'valueDecimal': req.postCortisol},
            {'url': 'http://cora.health/fhir/StructureDefinition/cortisol-delta-pct', 'valueDecimal': req.deltaPct},
        ],
    }
    try:
        result = await fhir_client.post_resource(procedure)
    except Exception:
        result = {'id': f'proc-local-{datetime.now().timestamp():.0f}'}

    # Update vector search outcome table
    background_tasks.add_task(
        vector_search.store_intervention_outcome,
        patient_id=req.userId,
        activity_type=req.activity,
        pre_cortisol=req.preCortisol,
        post_cortisol=req.postCortisol,
        duration=_estimate_duration(req.startTime, req.endTime),
        timestamp=req.startTime,
    )

    # Update user vector
    background_tasks.add_task(update_user_vector_background, req.userId)

    return {'success': True, 'procedureId': result.get('id')}


# ─── REPORTS ────────────────────────────────────────────────────────────────

@app.get('/api/report/{userId}')
async def get_report(userId: str, weeks: int = 1):
    """Generate a weekly cortisol analysis as a FHIR DiagnosticReport."""
    try:
        readings_bundle = await fhir_client.search_resources(
            resource_type='Observation',
            params={'subject': f'Patient/{userId}', 'code': '2143-6', '_sort': '-date', '_count': 100}
        )
        procedures_bundle = await fhir_client.search_resources(
            resource_type='Procedure',
            params={'subject': f'Patient/{userId}', '_sort': '-date', '_count': 50}
        )

        readings = [e['resource'] for e in readings_bundle.get('entry', [])]
        procedures = [e['resource'] for e in procedures_bundle.get('entry', [])]

        # Compute analytics
        values = [r['valueQuantity']['value'] for r in readings]
        interventions = []
        for p in procedures:
            pre = next((ext['valueDecimal'] for ext in p.get('extension', []) if 'pre-cortisol' in ext.get('url', '')), None)
            post = next((ext['valueDecimal'] for ext in p.get('extension', []) if 'post-cortisol' in ext.get('url', '')), None)
            if pre and post:
                interventions.append({'activity': p['code']['text'], 'delta_pct': (post-pre)/pre*100})

        report = {
            'userId': userId,
            'period': f'{weeks} week{"s" if weeks > 1 else ""}',
            'generatedAt': datetime.now().isoformat(),
            'summary': {
                'avgCortisol': round(sum(values)/len(values), 2) if values else None,
                'minCortisol': round(min(values), 2) if values else None,
                'maxCortisol': round(max(values), 2) if values else None,
                'readingsCount': len(values),
                'interventionsCount': len(interventions),
            },
            'topInterventions': _rank_interventions(interventions),
            'readings': [
                {'value': r['valueQuantity']['value'], 'timestamp': r['effectiveDateTime']}
                for r in readings
            ],
        }

        # Store as FHIR DiagnosticReport
        diag_report = {
            'resourceType': 'DiagnosticReport',
            'status': 'final',
            'subject': {'reference': f'Patient/{userId}'},
            'effectivePeriod': {
                'end': datetime.now().isoformat(),
            },
            'conclusion': f"Average cortisol: {report['summary']['avgCortisol']} ng/mL over {report['summary']['readingsCount']} readings. {len(interventions)} interventions logged.",
        }
        await fhir_client.post_resource(diag_report)

        return report

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── SIMILAR USERS (transparency endpoint) ──────────────────────────────────

@app.get('/api/similar-users/{userId}')
async def get_similar_users(userId: str):
    """Return which synthetic users are most similar (for demo transparency)."""
    try:
        user_context = await _build_user_context(userId)
        from ai.embeddings import build_context_vector
        import numpy as np
        # Use a mock reading for this endpoint
        context = {
            'cortisol_curve': user_context.get('cortisol_curve_7d', []),
            'current_value': user_context.get('personal_mean', 12.5),
            'personal_mean': user_context.get('personal_mean', 12.5),
            'timestamp': datetime.now(),
            'preferences': user_context.get('preferences', {}),
            'intervention_history': user_context.get('intervention_history', []),
        }
        vec = build_context_vector(context)
        vec = vec / (np.linalg.norm(vec) + 1e-8)
        similar = vector_search.find_similar_users(vec, k=5, exclude_patient_id=userId)
        return {
            'userId': userId,
            'similarUsers': [
                {'patientId': pid, 'similarity': round(sim, 3)}
                for pid, sim in similar
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── HELPERS ────────────────────────────────────────────────────────────────

async def _build_user_context(userId: str) -> dict:
    """Fetch all user context needed for nudge generation from IRIS FHIR."""
    patient = await fhir_client.get_resource('Patient', userId)
    readings_bundle = await fhir_client.search_resources(
        'Observation',
        {'subject': f'Patient/{userId}', 'code': '2143-6', '_sort': '-date', '_count': 21}
    )
    procedures_bundle = await fhir_client.search_resources(
        'Procedure',
        {'subject': f'Patient/{userId}', '_sort': '-date', '_count': 20}
    )

    readings = [e['resource']['valueQuantity']['value'] for e in readings_bundle.get('entry', [])]
    personal_mean = sum(readings) / len(readings) if readings else 12.5

    prefs_ext = next(
        (ext for ext in patient.get('extension', [])
         if 'pcos-preferences' in ext.get('url', '')),
        {}
    )
    fav_activities = []
    baseline = personal_mean
    for sub_ext in prefs_ext.get('extension', []):
        if sub_ext.get('url') == 'favoriteActivities':
            import json
            try:
                fav_activities = json.loads(sub_ext.get('valueString', '[]'))
            except:
                pass
        elif sub_ext.get('url') == 'baselineMean':
            baseline = sub_ext.get('valueDecimal', personal_mean)

    preferences = {act: (0.9 if act in fav_activities else 0.3) for act in
                   ['walk', 'run', 'yoga', 'breathwork', 'music', 'journal', 'meditation', 'dance', 'friend', 'break']}

    intervention_history = []
    for entry in procedures_bundle.get('entry', []):
        proc = entry['resource']
        pre = next((e.get('valueDecimal') for e in proc.get('extension', []) if 'pre-cortisol' in e.get('url', '')), None)
        post = next((e.get('valueDecimal') for e in proc.get('extension', []) if 'post-cortisol' in e.get('url', '')), None)
        if pre and post:
            intervention_history.append({
                'type': proc.get('code', {}).get('text', 'walk'),
                'outcome_delta_pct': (post - pre) / pre * 100,
                'timestamp': proc.get('performedPeriod', {}).get('start', ''),
            })

    return {
        'patient_id': userId,
        'first_name': patient.get('name', [{}])[0].get('given', ['there'])[0],
        'personal_mean': round(baseline, 2),
        'cortisol_curve_7d': readings[:14],
        'preferences': preferences,
        'intervention_history': intervention_history,
    }


async def _store_care_plan(user_id: str, nudge: dict, trigger_cortisol: float) -> dict:
    care_plan = {
        'resourceType': 'CarePlan',
        'status': 'active',
        'intent': 'plan',
        'subject': {'reference': f'Patient/{user_id}'},
        'activity': [{
            'detail': {
                'kind': 'ServiceRequest',
                'code': {'text': nudge['type']},
                'scheduledTiming': {'event': [datetime.now().isoformat()]},
                'extension': [
                    {'url': 'spotify-playlist-id', 'valueString': nudge.get('spotify_playlist_id', '')},
                    {'url': 'ai-rationale', 'valueString': nudge.get('rationale', '')},
                    {'url': 'trigger-cortisol', 'valueDecimal': trigger_cortisol},
                    {'url': 'confidence', 'valueDecimal': nudge.get('confidence', 0.0)},
                ],
            }
        }],
    }
    return await fhir_client.post_resource(care_plan)


def _safe_fallback_nudge() -> dict:
    return {
        'type': 'breathwork',
        'duration_minutes': 8,
        'headline': 'Take a moment',
        'message': 'A short breathing exercise can help. Try inhaling for 4 counts, holding for 7, exhaling for 8. Repeat 4 times.',
        'start_time': None,
        'spotify_playlist_id': None,
        'rationale': 'Evidence-based default',
        'confidence': 0.6,
        'similar_users_count': 0,
    }


async def update_user_vector_background(user_id: str):
    """Update a user's context vector in IRIS after new data arrives."""
    try:
        import numpy as np
        from ai.embeddings import build_context_vector
        user_context = await _build_user_context(user_id)
        from datetime import datetime
        context = {
            'cortisol_curve': user_context.get('cortisol_curve_7d', []),
            'current_value': user_context.get('personal_mean', 12.5),
            'personal_mean': user_context.get('personal_mean', 12.5),
            'timestamp': datetime.now(),
            'preferences': user_context.get('preferences', {}),
            'intervention_history': user_context.get('intervention_history', []),
        }
        vec = build_context_vector(context)
        vec = vec / (np.linalg.norm(vec) + 1e-8)
        vector_search.upsert_user_vector(user_id, vec)
    except Exception as e:
        print(f"Background vector update failed for {user_id}: {e}")


def _rank_interventions(interventions: list) -> list:
    from collections import defaultdict
    by_activity = defaultdict(list)
    for iv in interventions:
        by_activity[iv['activity']].append(iv['delta_pct'])
    ranked = [
        {'activity': act, 'avgDeltaPct': round(sum(deltas)/len(deltas), 1), 'count': len(deltas)}
        for act, deltas in by_activity.items()
    ]
    return sorted(ranked, key=lambda x: x['avgDeltaPct'])


def _estimate_duration(start: str, end: str) -> int:
    try:
        s = datetime.fromisoformat(start)
        e = datetime.fromisoformat(end)
        return int((e - s).total_seconds() / 60)
    except:
        return 15
