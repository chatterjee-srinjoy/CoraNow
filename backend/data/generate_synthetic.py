"""
generate_synthetic.py — Seed IRIS with 20 synthetic PCOS patients

Generates clinically plausible synthetic data based on:
- Benjamin et al. 2021 (PCOS cortisol ranges, SMD = 0.83 vs controls)
- Published intervention effect sizes from RCTs
- PCOS phenotype distribution (lean PCOS, obese PCOS, insulin resistant)

Run this script once before the demo:
    python data/generate_synthetic.py

It will:
1. Create 20 Patient FHIR resources in IRIS
2. Generate 7 days of cortisol readings per patient (as FHIR Observations)
3. Generate intervention history per patient (as FHIR Procedures)
4. Build context vectors and store in CoraUserVector table
5. Print a summary of the synthetic population
"""

import sys
import os
import json
import random
import math
import numpy as np
from datetime import datetime, timedelta
from typing import Dict, List

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ai.embeddings import build_context_vector, vector_to_iris_string, ACTIVITY_TYPES
from fhir.client import FHIRClient

random.seed(42)
np.random.seed(42)

# ─── SYNTHETIC POPULATION PARAMETERS ────────────────────────────────────────

# PCOS phenotype distribution (Rotterdam criteria)
PHENOTYPES = [
    {'name': 'Classic PCOS', 'weight': 0.5, 'cortisol_boost': 1.25, 'ir_proxy': 0.7},
    {'name': 'Ovulatory PCOS', 'weight': 0.15, 'cortisol_boost': 1.15, 'ir_proxy': 0.5},
    {'name': 'Lean PCOS', 'weight': 0.2, 'cortisol_boost': 1.2, 'ir_proxy': 0.4},
    {'name': 'Non-androgenic PCOS', 'weight': 0.15, 'cortisol_boost': 1.1, 'ir_proxy': 0.3},
]

# Activity preferences — randomized but realistic
ACTIVITY_POOLS = [
    ['walk', 'music', 'breathwork'],        # outdoorsy, music lover
    ['yoga', 'meditation', 'breathwork'],   # mindful
    ['run', 'dance', 'walk'],              # active
    ['journal', 'music', 'break'],          # introspective
    ['walk', 'friend', 'music'],           # social
]

# Intervention efficacy by phenotype (personalized effect sizes)
PHENOTYPE_EFFICACY = {
    'Classic PCOS': {'walk': -0.14, 'run': -0.16, 'yoga': -0.10, 'breathwork': -0.09, 'music': -0.06},
    'Lean PCOS':    {'walk': -0.12, 'run': -0.14, 'yoga': -0.11, 'breathwork': -0.08, 'music': -0.07},
    'Ovulatory PCOS': {'walk': -0.11, 'breathwork': -0.09, 'music': -0.08, 'meditation': -0.08},
    'Non-androgenic PCOS': {'walk': -0.10, 'breathwork': -0.08, 'music': -0.07, 'meditation': -0.09},
}


def generate_synthetic_population(n: int = 20) -> List[Dict]:
    patients = []
    for i in range(n):
        patient_id = f'synthetic-pcos-{i+1:03d}'
        phenotype = np.random.choice(PHENOTYPES, p=[p['weight'] for p in PHENOTYPES])
        age = random.randint(21, 38)
        bmi = np.random.normal(27.5, 5.0)  # PCOS BMI distribution
        bmi = np.clip(bmi, 18, 42)

        # Personal cortisol baseline (elevated in PCOS vs controls)
        baseline_mean = np.random.normal(13.8 * phenotype['cortisol_boost'], 2.2)
        baseline_mean = np.clip(baseline_mean, 8, 22)

        # Sleep (often disrupted in PCOS)
        sleep_hours = np.random.normal(6.4, 0.9)
        sleep_quality = np.random.uniform(0.4, 0.8)

        # Activity preferences
        pref_pool = random.choice(ACTIVITY_POOLS)
        preferences = {}
        for act in ACTIVITY_TYPES:
            if act in pref_pool:
                preferences[act] = round(random.uniform(0.7, 1.0), 2)
            else:
                preferences[act] = round(random.uniform(0.1, 0.4), 2)

        patient = {
            'id': patient_id,
            'first_name': f'Patient{i+1}',
            'age': age,
            'bmi': round(bmi, 1),
            'phenotype': phenotype['name'],
            'baseline_mean': round(baseline_mean, 2),
            'sleep_hours': round(sleep_hours, 1),
            'sleep_quality': round(sleep_quality, 2),
            'insulin_resistance_proxy': round(phenotype['ir_proxy'] + random.uniform(-0.1, 0.1), 2),
            'preferences': preferences,
            'favorite_activities': pref_pool,
            'steps_daily': int(np.random.normal(6800, 2000)),
            'hrv_morning': round(np.random.normal(40, 10), 1),
            'on_metformin': random.random() < 0.3,
            'on_ocp': random.random() < 0.35,
            'diagnosis_months_ago': random.randint(3, 60),
        }
        patients.append(patient)
    return patients


def generate_readings(patient: Dict, days_back: int = 7) -> List[Dict]:
    """Generate cortisol readings for a patient (3 measurements per day)."""
    readings = []
    measure_hours = [8, 12, 17]

    # Circadian curve (PCOS: higher morning, flatter diurnal slope)
    circadian_multipliers = {8: 1.35, 12: 1.0, 17: 0.78}

    for day in range(days_back, 0, -1):
        date = datetime.now() - timedelta(days=day)
        for hour in measure_hours:
            base = patient['baseline_mean'] * circadian_multipliers[hour]
            noise = np.random.normal(0, base * 0.08)
            value = round(max(1.5, base + noise), 1)

            ts = date.replace(hour=hour, minute=random.randint(0, 45), second=0)
            readings.append({
                'patient_id': patient['id'],
                'value': value,
                'timestamp': ts.isoformat(),
                'quality': 'GOOD',
                'hour': hour,
            })

    return readings


def generate_interventions(patient: Dict, days_back: int = 7) -> List[Dict]:
    """Generate intervention history (1-2 per day, showing real outcomes)."""
    interventions = []
    efficacy_map = PHENOTYPE_EFFICACY.get(patient['phenotype'], {})
    pref_activities = patient['favorite_activities']

    for day in range(days_back, 0, -1):
        date = datetime.now() - timedelta(days=day)

        # 70% chance of doing an intervention on any given day
        if random.random() > 0.30:
            activity = random.choice(pref_activities)
            hour = random.randint(9, 16)
            pre_cortisol = patient['baseline_mean'] * (1.1 + random.uniform(0, 0.3))

            # Use phenotype-specific efficacy with noise
            mean_effect = efficacy_map.get(activity, -0.10)
            actual_effect = np.random.normal(mean_effect, abs(mean_effect) * 0.3)
            post_cortisol = round(pre_cortisol * (1 + actual_effect), 1)

            start_ts = date.replace(hour=hour, minute=0, second=0)
            duration = {'walk': 15, 'run': 20, 'yoga': 20, 'breathwork': 8,
                       'music': 10, 'journal': 10, 'meditation': 10, 'dance': 15,
                       'friend': 10, 'break': 5}.get(activity, 15)
            end_ts = start_ts + timedelta(minutes=duration)

            interventions.append({
                'patient_id': patient['id'],
                'activity': activity,
                'pre_cortisol': round(pre_cortisol, 1),
                'post_cortisol': post_cortisol,
                'delta_pct': round((post_cortisol - pre_cortisol) / pre_cortisol * 100, 1),
                'duration': duration,
                'start_time': start_ts.isoformat(),
                'end_time': end_ts.isoformat(),
            })

    return interventions


def build_patient_vector(patient: Dict, readings: List[Dict], interventions: List[Dict]) -> np.ndarray:
    """Build a 128-dim context vector for this patient."""
    cortisol_values = [r['value'] for r in sorted(readings, key=lambda r: r['timestamp'])]
    intervention_history = [
        {
            'type': i['activity'],
            'outcome_delta_pct': i['delta_pct'],
            'timestamp': i['start_time'],
        }
        for i in sorted(interventions, key=lambda i: i['start_time'], reverse=True)
    ]

    context = {
        'cortisol_curve': cortisol_values[-14:],  # last 14 readings
        'current_value': cortisol_values[-1] if cortisol_values else patient['baseline_mean'],
        'personal_mean': patient['baseline_mean'],
        'timestamp': datetime.now(),
        'sleep_hours': patient['sleep_hours'],
        'sleep_quality': patient['sleep_quality'],
        'steps_yesterday': patient['steps_daily'],
        'hrv_morning': patient['hrv_morning'],
        'preferences': patient['preferences'],
        'intervention_history': intervention_history[:20],
        'bmi': patient['bmi'],
        'insulin_resistance_proxy': patient['insulin_resistance_proxy'],
        'on_metformin': patient['on_metformin'],
        'on_ocp': patient['on_ocp'],
    }

    return build_context_vector(context)


async def seed_iris(fhir_client: FHIRClient, vector_search):
    """Main seeding function: create all FHIR resources + vectors in IRIS."""
    print("Generating 20 synthetic PCOS patients...")
    patients = generate_synthetic_population(20)

    stats = {'patients': 0, 'readings': 0, 'interventions': 0, 'vectors': 0}

    for patient in patients:
        print(f"  → {patient['id']} ({patient['phenotype']}, baseline: {patient['baseline_mean']:.1f} ng/mL)")

        # 1. Create FHIR Patient resource
        patient_resource = {
            'resourceType': 'Patient',
            'id': patient['id'],
            'name': [{'given': [patient['first_name']]}],
            'extension': [
                {
                    'url': 'http://cora.health/fhir/StructureDefinition/pcos-preferences',
                    'extension': [
                        {'url': 'favoriteActivities', 'valueString': json.dumps(patient['favorite_activities'])},
                        {'url': 'baselineMean', 'valueDecimal': patient['baseline_mean']},
                        {'url': 'phenotype', 'valueString': patient['phenotype']},
                    ]
                }
            ],
        }
        await fhir_client.put_resource(patient_resource)
        stats['patients'] += 1

        # 2. Create FHIR Observations (cortisol readings)
        readings = generate_readings(patient, days_back=7)
        for r in readings:
            obs = {
                'resourceType': 'Observation',
                'status': 'final',
                'code': {
                    'coding': [{'system': 'http://loinc.org', 'code': '2143-6',
                               'display': 'Cortisol [Mass/volume] in Saliva'}]
                },
                'subject': {'reference': f"Patient/{patient['id']}"},
                'effectiveDateTime': r['timestamp'],
                'valueQuantity': {'value': r['value'], 'unit': 'ng/mL'},
            }
            await fhir_client.post_resource(obs)
        stats['readings'] += len(readings)

        # 3. Create FHIR Procedures (intervention outcomes)
        interventions = generate_interventions(patient, days_back=7)
        for iv in interventions:
            proc = {
                'resourceType': 'Procedure',
                'status': 'completed',
                'subject': {'reference': f"Patient/{patient['id']}"},
                'performedPeriod': {'start': iv['start_time'], 'end': iv['end_time']},
                'code': {'text': iv['activity']},
                'extension': [
                    {'url': 'http://cora.health/fhir/StructureDefinition/pre-cortisol', 'valueDecimal': iv['pre_cortisol']},
                    {'url': 'http://cora.health/fhir/StructureDefinition/post-cortisol', 'valueDecimal': iv['post_cortisol']},
                    {'url': 'http://cora.health/fhir/StructureDefinition/cortisol-delta-pct', 'valueDecimal': iv['delta_pct']},
                ],
            }
            await fhir_client.post_resource(proc)
            # Also store in vector search outcomes table
            vector_search.store_intervention_outcome(
                patient_id=patient['id'],
                activity_type=iv['activity'],
                pre_cortisol=iv['pre_cortisol'],
                post_cortisol=iv['post_cortisol'],
                duration=iv['duration'],
                timestamp=iv['start_time'],
            )
        stats['interventions'] += len(interventions)

        # 4. Build and store context vector
        vec = build_patient_vector(patient, readings, interventions)
        # Normalize to unit length for cosine similarity
        vec = vec / (np.linalg.norm(vec) + 1e-8)
        vector_search.upsert_user_vector(patient['id'], vec)
        stats['vectors'] += 1

    print(f"\nSeeding complete!")
    print(f"   Patients:      {stats['patients']}")
    print(f"   Observations:  {stats['readings']}")
    print(f"   Procedures:    {stats['interventions']}")
    print(f"   Vectors:       {stats['vectors']}")
    print(f"\n   IRIS is ready for demo.")
    print(f"   kNN search will find similar patients for any new query vector.")


if __name__ == '__main__':
    import asyncio

    # Import here to avoid circular imports during testing
    from fhir.client import FHIRClient
    from ai.vector_search import IRISVectorSearch

    fhir_client = FHIRClient()
    vector_search = IRISVectorSearch()

    asyncio.run(seed_iris(fhir_client, vector_search))

    vector_search.close()
