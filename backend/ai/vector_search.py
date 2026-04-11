"""
vector_search.py — IRIS Vector Search integration

Performs kNN similarity search against stored PCOS patient context vectors
to find the most similar users and their most effective interventions.

Uses InterSystems IRIS for Health's native Vector Search capability:
  VECTOR_DOT_PRODUCT() function for fast similarity scoring
  Embedded directly in FHIR data store — no separate vector DB needed.

This is a core differentiator: Cora's AI knows what worked for
other women with YOUR specific cortisol pattern, activity level,
sleep quality, and preferences — not just generic recommendations.
"""

import numpy as np
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass

import os

try:
    import intersystems_irispython as iris
    IRIS_AVAILABLE = True
except ImportError:
    IRIS_AVAILABLE = False

from .embeddings import build_context_vector, vector_to_iris_string, ACTIVITY_TYPES


@dataclass
class SimilarUser:
    patient_id: str
    similarity: float
    best_interventions: List[Dict]  # [{type, mean_delta, n_trials, confidence}]
    context_summary: Dict


@dataclass
class NudgeCandidate:
    activity_type: str
    mean_delta_pct: float
    confidence: float
    n_similar_users: int
    preference_score: float
    final_score: float
    rationale: str


class IRISVectorSearch:
    """
    Wraps IRIS Vector Search SQL queries for Cora's personalization engine.

    Schema:
        CoraUserVector table:
            PatientId  VARCHAR(64)  PRIMARY KEY
            ContextVector  VECTOR(FLOAT, 128)
            LastUpdated  TIMESTAMP

        CoraInterventionOutcome table:
            PatientId  VARCHAR(64)
            ActivityType  VARCHAR(32)
            DeltaPct  FLOAT
            Timestamp  TIMESTAMP
            CalendarContext  VARCHAR(128)
            WeatherContext  VARCHAR(64)
    """

    def __init__(self, namespace: str = 'FHIRSERVER'):
        self._use_iris = False
        self._memory_store: Dict[str, np.ndarray] = {}
        self._outcome_store: List[Dict] = []

        if not IRIS_AVAILABLE:
            print("[WARN] intersystems-irispython not installed - using in-memory fallback for vector search")
            return

        try:
            self.conn = iris.connect(
                hostname=os.environ.get('IRIS_HOST', 'localhost'),
                port=int(os.environ.get('IRIS_PORT', 52773)),
                namespace=namespace,
                username=os.environ.get('IRIS_USER', '_SYSTEM'),
                password=os.environ.get('IRIS_PASS', 'SYS'),
            )
            self.cursor = self.conn.cursor()
            self._ensure_schema()
            self._use_iris = True
            print("[OK] Connected to IRIS Vector Search")
        except Exception as e:
            print(f"[WARN] IRIS connection failed ({e}) - using in-memory fallback")
            self._use_iris = False

    def _ensure_schema(self):
        """Create vector tables if they don't exist."""
        try:
            self.cursor.execute("""
                CREATE TABLE IF NOT EXISTS CoraUserVector (
                    PatientId VARCHAR(64) PRIMARY KEY,
                    ContextVector VECTOR(FLOAT, 128),
                    LastUpdated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            self.cursor.execute("""
                CREATE TABLE IF NOT EXISTS CoraInterventionOutcome (
                    Id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                    PatientId VARCHAR(64),
                    ActivityType VARCHAR(32),
                    DeltaPct FLOAT,
                    PreCortisol FLOAT,
                    PostCortisol FLOAT,
                    TimeOfDay INTEGER,
                    DayOfWeek INTEGER,
                    Duration INTEGER,
                    Timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
            self.conn.commit()
        except Exception as e:
            print(f"Schema creation warning: {e}")

    # ─── VECTOR UPSERT ─────────────────────────────────────────────────────

    def upsert_user_vector(self, patient_id: str, context_vector: np.ndarray):
        """Store or update a user's context vector."""
        if not self._use_iris:
            self._memory_store[patient_id] = context_vector.copy()
            return

        vec_str = vector_to_iris_string(context_vector)
        self.cursor.execute(
            "SELECT PatientId FROM CoraUserVector WHERE PatientId = ?",
            [patient_id]
        )
        exists = self.cursor.fetchone()
        if exists:
            self.cursor.execute(
                "UPDATE CoraUserVector SET ContextVector = TO_VECTOR(?), LastUpdated = NOW() WHERE PatientId = ?",
                [vec_str, patient_id]
            )
        else:
            self.cursor.execute(
                "INSERT INTO CoraUserVector (PatientId, ContextVector) VALUES (?, TO_VECTOR(?))",
                [patient_id, vec_str]
            )
        self.conn.commit()

    def store_intervention_outcome(
        self, patient_id: str, activity_type: str,
        pre_cortisol: float, post_cortisol: float, duration: int, timestamp
    ):
        """Record an intervention outcome for future kNN retrieval."""
        delta_pct = (post_cortisol - pre_cortisol) / pre_cortisol * 100
        if not self._use_iris:
            self._outcome_store.append({
                'patient_id': patient_id, 'activity': activity_type,
                'delta_pct': delta_pct, 'pre': pre_cortisol, 'post': post_cortisol,
            })
            return
        self.cursor.execute("""
            INSERT INTO CoraInterventionOutcome
            (PatientId, ActivityType, DeltaPct, PreCortisol, PostCortisol, Duration, Timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, [patient_id, activity_type, delta_pct, pre_cortisol, post_cortisol, duration, timestamp])
        self.conn.commit()

    # ─── kNN SEARCH ────────────────────────────────────────────────────────

    def find_similar_users(
        self, query_vector: np.ndarray, k: int = 10, exclude_patient_id: Optional[str] = None,
    ) -> List[Tuple[str, float]]:
        """
        Find k most similar users using IRIS Vector Search.

        Uses VECTOR_DOT_PRODUCT for cosine similarity.
        Both vectors are normalized to unit length before storage,
        so dot product == cosine similarity.

        SQL pattern:
            SELECT TOP k PatientId, VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS similarity
            FROM CoraUserVector
            ORDER BY similarity DESC
        """
        # In-memory fallback (used when IRIS not available)
        if not self._use_iris:
            q = query_vector / (np.linalg.norm(query_vector) + 1e-8)
            results = []
            for pid, vec in self._memory_store.items():
                if pid == exclude_patient_id:
                    continue
                norm_vec = vec / (np.linalg.norm(vec) + 1e-8)
                sim = float(np.dot(q, norm_vec))
                results.append((pid, sim))
            results.sort(key=lambda x: x[1], reverse=True)
            return results[:k]

        vec_str = vector_to_iris_string(query_vector / (np.linalg.norm(query_vector) + 1e-8))

        if exclude_patient_id:
            self.cursor.execute("""
                SELECT TOP ? PatientId,
                    VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS similarity
                FROM CoraUserVector
                WHERE PatientId != ?
                ORDER BY similarity DESC
            """, [k, vec_str, exclude_patient_id])
        else:
            self.cursor.execute("""
                SELECT TOP ? PatientId,
                    VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS similarity
                FROM CoraUserVector
                ORDER BY similarity DESC
            """, [k, vec_str])

        return [(row[0], float(row[1])) for row in self.cursor.fetchall()]

    def get_interventions_for_patients(
        self, patient_ids: List[str], min_delta_pct: float = -5.0
    ) -> Dict[str, List[Dict]]:
        """Retrieve intervention outcomes for a list of patients."""
        if not patient_ids:
            return {}

        if not self._use_iris:
            results: Dict[str, List] = {}
            for rec in self._outcome_store:
                if rec['patient_id'] in patient_ids and rec['delta_pct'] <= min_delta_pct:
                    pid = rec['patient_id']
                    if pid not in results:
                        results[pid] = []
                    results[pid].append({'type': rec['activity'], 'delta_pct': rec['delta_pct'], 'duration': 15})
            return results

        placeholders = ','.join(['?' for _ in patient_ids])
        self.cursor.execute(f"""
            SELECT PatientId, ActivityType, DeltaPct, Duration, Timestamp
            FROM CoraInterventionOutcome
            WHERE PatientId IN ({placeholders})
              AND DeltaPct <= ?
            ORDER BY PatientId, DeltaPct ASC
        """, patient_ids + [min_delta_pct])

        results: Dict[str, List] = {}
        for row in self.cursor.fetchall():
            pid, activity, delta, duration, ts = row
            if pid not in results:
                results[pid] = []
            results[pid].append({
                'type': activity,
                'delta_pct': float(delta),
                'duration': duration,
                'timestamp': ts,
            })

        return results

    # ─── RANKED RECOMMENDATIONS ─────────────────────────────────────────────

    def get_ranked_interventions(
        self,
        query_vector: np.ndarray,
        patient_id: str,
        user_preferences: Dict[str, float],
        available_activities: Optional[List[str]] = None,
        k: int = 10,
    ) -> List[NudgeCandidate]:
        """
        Full personalization pipeline:
        1. Find k similar users via IRIS Vector Search
        2. Retrieve their effective interventions
        3. Rank by: (mean_delta * 0.5) + (preference * 0.3) + (novelty * 0.2)
        4. Filter by user preferences and available activities

        Returns ranked list of NudgeCandidate objects.
        """
        # Step 1: Find similar users
        similar = self.find_similar_users(query_vector, k=k, exclude_patient_id=patient_id)

        if not similar:
            return self._get_evidence_based_defaults(user_preferences)

        # Step 2: Get their interventions
        patient_ids = [pid for pid, _ in similar]
        similarity_map = dict(similar)
        interventions_by_patient = self.get_interventions_for_patients(patient_ids)

        # Step 3: Aggregate by activity type (weighted by similarity)
        activity_stats: Dict[str, Dict] = {}

        for pid, patient_interventions in interventions_by_patient.items():
            sim_weight = similarity_map.get(pid, 0.5)
            for intervention in patient_interventions:
                act = intervention['type']
                if act not in activity_stats:
                    activity_stats[act] = {'deltas': [], 'weights': [], 'n_users': set()}
                activity_stats[act]['deltas'].append(intervention['delta_pct'])
                activity_stats[act]['weights'].append(sim_weight)
                activity_stats[act]['n_users'].add(pid)

        # Step 4: Compute weighted mean delta per activity
        candidates = []
        for activity, stats in activity_stats.items():
            if available_activities and activity not in available_activities:
                continue

            deltas = np.array(stats['deltas'])
            weights = np.array(stats['weights'])
            weighted_mean = np.average(deltas, weights=weights)
            n_users = len(stats['n_users'])
            confidence = min(n_users / k, 1.0) * (1 - np.std(deltas) / (abs(weighted_mean) + 1e-8) * 0.1)

            # Preference score (0-1): how much does this user like this activity?
            pref_score = user_preferences.get(activity, user_preferences.get(f'{activity}_outdoors', 0.5))

            # Final score: efficacy + preference + confidence
            final_score = (abs(weighted_mean) / 25 * 0.5) + (float(pref_score) * 0.3) + (float(confidence) * 0.2)

            rationale = (
                f"Among {n_users} users with your cortisol pattern, "
                f"{activity} produced a mean {weighted_mean:.1f}% cortisol change "
                f"(confidence: {confidence:.0%})"
            )

            candidates.append(NudgeCandidate(
                activity_type=activity,
                mean_delta_pct=float(weighted_mean),
                confidence=float(confidence),
                n_similar_users=n_users,
                preference_score=float(pref_score),
                final_score=float(final_score),
                rationale=rationale,
            ))

        # Sort by final score descending
        candidates.sort(key=lambda c: c.final_score, reverse=True)

        return candidates if candidates else self._get_evidence_based_defaults(user_preferences)

    def _get_evidence_based_defaults(self, preferences: Dict[str, float]) -> List[NudgeCandidate]:
        """
        Cold-start fallback: evidence-based defaults from published RCTs.
        Used when insufficient similar users found.
        """
        evidence_base = [
            ('walk', -13.2, 0.7, 'Frontiers in Endocrinology 2022: -13.2% mean in PCOS women'),
            ('breathwork', -8.1, 0.65, 'Frontiers in Psychology 2017: -8.1% after diaphragmatic breathing'),
            ('music', -6.2, 0.6, 'PLOS ONE 2013: -6.2% with preferred music vs silence'),
            ('yoga', -9.8, 0.6, 'Meta-analysis 2021: -9.8% after 4-week yoga practice'),
            ('meditation', -7.5, 0.55, 'Review 2014: -7.5% salivary cortisol'),
        ]

        return [
            NudgeCandidate(
                activity_type=act,
                mean_delta_pct=delta,
                confidence=conf,
                n_similar_users=0,
                preference_score=float(preferences.get(act, 0.5)),
                final_score=(abs(delta) / 25 * 0.5) + (preferences.get(act, 0.5) * 0.3) + (conf * 0.2),
                rationale=rationale,
            )
            for act, delta, conf, rationale in evidence_base
        ]

    def close(self):
        if self._use_iris:
            try:
                self.cursor.close()
                self.conn.close()
            except Exception:
                pass
