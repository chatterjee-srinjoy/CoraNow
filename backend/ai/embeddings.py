"""
embeddings.py — Context vector builder for IRIS Vector Search

Converts a user's full context into a 128-dimensional float vector
suitable for cosine similarity search in IRIS Vector Search.

Vector composition (128 dims):
  [0:14]   - 7-day cortisol curve (14 readings, normalized to [0,1])
  [14:16]  - Current reading deviation (from personal mean, from population mean)
  [16:18]  - Time of day (sin/cos encoding, preserves circular nature)
  [18:20]  - Day of week (sin/cos)
  [20:22]  - Menstrual cycle phase (sin/cos, 0.5 if unknown)
  [22:24]  - Sleep quality (duration z-score, quality score normalized)
  [24:26]  - Activity level (steps z-score, active minutes normalized)
  [26:28]  - HRV (morning HRV normalized, 7-day trend)
  [28:38]  - Calendar density (10 slots 9AM-7PM: 1=busy, 0=free)
  [38:58]  - Activity preference vector (20 activities, 0-1 enjoyment)
  [58:78]  - Intervention history (last 20: one-hot activity type, 10 activity types)
  [78:98]  - Intervention outcomes (last 20: cortisol delta normalized [-1,1])
  [98:108] - Phenotype flags (BMI, insulin proxy, medication flags)
  [108:128]- Reserved (zeros)
"""

import math
import numpy as np
from typing import Optional, List, Dict, Any
from datetime import datetime


# Population reference values for PCOS women (from Benjamin et al. 2021)
POPULATION_CORTISOL_MEAN = 12.5  # ng/mL salivary
POPULATION_CORTISOL_SD = 3.8
POPULATION_STEPS_MEAN = 7200
POPULATION_STEPS_SD = 2800
POPULATION_HRV_MEAN = 42.0  # ms RMSSD
POPULATION_HRV_SD = 12.0

# All supported activity types (order matters — must match across all users)
ACTIVITY_TYPES = [
    'walk', 'run', 'yoga', 'breathwork', 'music',
    'journal', 'meditation', 'dance', 'friend', 'break',
]

# Preference survey activities (20 items)
PREFERENCE_ACTIVITIES = [
    'walk_outdoors', 'running', 'yoga', 'stretching', 'breathwork_guided',
    'music_calming', 'journaling', 'meditation', 'dancing', 'friend_call',
    'screen_break', 'cold_shower', 'nap', 'cooking', 'drawing',
    'reading', 'gardening', 'swimming', 'cycling', 'nature_walk',
]


def build_context_vector(context: Dict[str, Any]) -> np.ndarray:
    """
    Build a 128-dimensional context vector for a user.

    Args:
        context: Dict with keys:
            - cortisol_curve: List[float] — up to 14 readings (7 days, 2/day)
            - current_value: float — current cortisol reading
            - personal_mean: float — user's 30-day cortisol mean
            - timestamp: datetime — measurement time
            - menstrual_day: Optional[int] — day of cycle (1-28), None if unknown
            - sleep_hours: Optional[float] — last night's sleep duration
            - sleep_quality: Optional[float] — 0-1 score
            - steps_yesterday: Optional[int]
            - active_minutes_yesterday: Optional[int]
            - hrv_morning: Optional[float]
            - hrv_7day_trend: Optional[float] — positive = improving
            - calendar_slots: List[bool] — 10 slots (9AM-7PM, 1hr each), True=busy
            - preferences: Dict[str, float] — activity_id -> enjoyment score (0-1)
            - intervention_history: List[Dict] — last 20 interventions
              Each: {type, outcome_delta_pct, timestamp}

    Returns:
        np.ndarray of shape (128,), dtype float32
    """
    vec = np.zeros(128, dtype=np.float32)

    # [0:14] — Cortisol curve shape
    curve = context.get('cortisol_curve', [])
    if curve:
        normalized = _normalize_cortisol_curve(curve)
        n = min(len(normalized), 14)
        vec[0:n] = normalized[:n]
        # Pad with personal mean if fewer than 14 points
        if n < 14:
            personal_mean_norm = _normalize_cortisol(context.get('personal_mean', POPULATION_CORTISOL_MEAN))
            vec[n:14] = personal_mean_norm

    # [14:16] — Current reading deviations
    current = context.get('current_value', POPULATION_CORTISOL_MEAN)
    personal_mean = context.get('personal_mean', POPULATION_CORTISOL_MEAN)
    vec[14] = (current - personal_mean) / (personal_mean + 1e-8)  # deviation from personal mean
    vec[15] = (current - POPULATION_CORTISOL_MEAN) / POPULATION_CORTISOL_SD  # z-score vs population

    # [16:18] — Time of day (circular encoding)
    ts = context.get('timestamp', datetime.now())
    hour = ts.hour + ts.minute / 60.0
    vec[16] = math.sin(2 * math.pi * hour / 24)
    vec[17] = math.cos(2 * math.pi * hour / 24)

    # [18:20] — Day of week (circular)
    dow = ts.weekday()  # 0=Monday
    vec[18] = math.sin(2 * math.pi * dow / 7)
    vec[19] = math.cos(2 * math.pi * dow / 7)

    # [20:22] — Menstrual cycle phase (circular, 28-day cycle)
    menstrual_day = context.get('menstrual_day')
    if menstrual_day is not None:
        vec[20] = math.sin(2 * math.pi * menstrual_day / 28)
        vec[21] = math.cos(2 * math.pi * menstrual_day / 28)
    else:
        vec[20] = 0.5  # unknown — neutral encoding
        vec[21] = 0.5

    # [22:24] — Sleep quality (use `or` to handle explicit None values)
    sleep_hours = context.get('sleep_hours') or 7.0
    sleep_quality = context.get('sleep_quality') or 0.6
    vec[22] = np.clip((sleep_hours - 7.0) / 2.0, -1, 1)
    vec[23] = np.clip(sleep_quality, 0, 1)

    # [24:26] — Activity level
    steps = context.get('steps_yesterday') or POPULATION_STEPS_MEAN
    active_mins = context.get('active_minutes_yesterday') or 30
    vec[24] = np.clip((steps - POPULATION_STEPS_MEAN) / POPULATION_STEPS_SD, -2, 2) / 2
    vec[25] = np.clip(active_mins / 60.0, 0, 1)

    # [26:28] — HRV
    hrv = context.get('hrv_morning') or POPULATION_HRV_MEAN
    hrv_trend = context.get('hrv_7day_trend') or 0.0
    vec[26] = np.clip((hrv - POPULATION_HRV_MEAN) / POPULATION_HRV_SD, -2, 2) / 2
    vec[27] = np.clip(hrv_trend / 5.0, -1, 1)

    # [28:38] — Calendar density (10 hourly slots: 9AM-7PM)
    calendar_slots = context.get('calendar_slots', [False] * 10)
    for i, busy in enumerate(calendar_slots[:10]):
        vec[28 + i] = 1.0 if busy else 0.0

    # [38:58] — Activity preferences
    preferences = context.get('preferences', {})
    for i, activity in enumerate(PREFERENCE_ACTIVITIES):
        vec[38 + i] = float(preferences.get(activity, 0.5))

    # [58:78] — Intervention history (last 20, activity type one-hot compressed)
    history = context.get('intervention_history', [])
    for i, intervention in enumerate(history[:20]):
        act_type = intervention.get('type', 'walk')
        act_idx = ACTIVITY_TYPES.index(act_type) if act_type in ACTIVITY_TYPES else 0
        # Encode as soft one-hot position (0-1 per slot)
        vec[58 + i] = act_idx / len(ACTIVITY_TYPES)

    # [78:98] — Intervention outcomes (cortisol delta, normalized to [-1, 1])
    for i, intervention in enumerate(history[:20]):
        delta = intervention.get('outcome_delta_pct', 0.0)
        vec[78 + i] = np.clip(delta / 25.0, -1, 1)  # 25% = max expected delta

    # [98:108] — Phenotype flags
    vec[98] = np.clip((context.get('bmi', 25) - 25) / 10, -1, 1)  # BMI deviation
    vec[99] = float(context.get('insulin_resistance_proxy', 0.5))
    vec[100] = float(context.get('on_metformin', False))
    vec[101] = float(context.get('on_ocp', False))
    vec[102] = float(context.get('on_spironolactone', False))
    # 103-107: reserved for future phenotype flags

    # [108:128] — Reserved (zeros, already initialized)

    return vec


def _normalize_cortisol_curve(readings: List[float]) -> List[float]:
    """Normalize a cortisol curve to [0, 1] using population range [0, 30 ng/mL]."""
    return [np.clip(v / 30.0, 0, 1) for v in readings]


def _normalize_cortisol(value: float) -> float:
    return np.clip(value / 30.0, 0, 1)


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Compute cosine similarity between two vectors."""
    norm_a = np.linalg.norm(a)
    norm_b = np.linalg.norm(b)
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return float(np.dot(a, b) / (norm_a * norm_b))


def vector_to_iris_string(vec: np.ndarray) -> str:
    """Convert numpy array to IRIS Vector Search compatible string format."""
    return '[' + ','.join(f'{v:.6f}' for v in vec) + ']'
