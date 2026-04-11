"""
rag_pipeline.py — LangChain RAG pipeline for Cora nudge generation

Architecture:
  RETRIEVE: IRIS Vector Search → k similar PCOS users → their best interventions
  AUGMENT:  Filter by user preferences + calendar + weather
  GENERATE: GPT-4o-mini → natural language nudge card

The LLM is only used for the final text generation.
All logic (which activity, timing, rationale) is determined by the
IRIS Vector Search retrieval. The LLM turns it into empathetic,
non-alarming language appropriate for PCOS women.
"""

import os
from datetime import datetime
from typing import Dict, List, Optional, Any
import numpy as np

from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.messages import SystemMessage, HumanMessage

from .embeddings import build_context_vector, PREFERENCE_ACTIVITIES
from .vector_search import IRISVectorSearch, NudgeCandidate


# PCOS-aware system prompt — critical for tone and safety
SYSTEM_PROMPT = """You are Cora, an AI coach for women with PCOS/PCOD.
Your role is to generate a single, specific intervention nudge.

TONE RULES (non-negotiable):
- Empowering, not alarming. Never say "your cortisol is dangerously high."
- Specific and personal, not generic. Use the user's data and history.
- Action-focused. One clear thing to do right now.
- Concise. The nudge message should be 2-3 sentences maximum.
- Evidence-informed but accessible. No jargon.

FORMAT: Return a JSON object with exactly these fields:
{
  "headline": "<1 sentence — the key context, e.g. 'You're free until 11 AM'>",
  "message": "<2-3 sentence nudge with personal context, history reference, and encouragement>",
  "start_time": "<HH:MM or null>",
  "duration_minutes": <integer>
}

Do not include any text outside the JSON object."""


NUDGE_PROMPT_TEMPLATE = """
User: {user_name}, {user_age}yo, PCOS diagnosed {diagnosis_time}
Current cortisol: {current_value} ng/mL (personal baseline: {personal_mean} ng/mL)
Time: {current_time} on {day_of_week}
Deviation from baseline: {deviation_pct:+.0f}%

Recommended intervention: {activity} for {duration} minutes
Recommendation rationale: {rationale}
Best free calendar slot: {calendar_slot}
Weather: {weather}
User preference score for this activity: {preference_score:.0%}

Personal history for this activity:
{intervention_history}

Generate the nudge card JSON.
"""


class CoraRAGPipeline:
    """
    Full RAG pipeline: Retrieve (IRIS Vector Search) → Augment → Generate (LLM)
    """

    def __init__(self):
        self.vector_search = IRISVectorSearch()
        self.llm = ChatOpenAI(
            model='gpt-4o-mini',
            temperature=0.4,  # some variation but not too creative
            response_format={'type': 'json_object'},
            api_key=os.getenv('OPENAI_API_KEY'),
        )
        self.prompt = ChatPromptTemplate.from_messages([
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(content=NUDGE_PROMPT_TEMPLATE),
        ])

    async def generate_nudge(
        self,
        user_context: Dict[str, Any],
        reading: Dict[str, float],
        calendar_free_slots: List[Dict],
        weather: Dict[str, Any],
    ) -> Dict[str, Any]:
        """
        Main entry point. Takes raw context, runs full RAG pipeline.

        Returns nudge dict with: type, headline, message, duration_minutes,
        start_time, spotify_playlist_id, rationale, confidence, similar_users_count
        """
        import json

        patient_id = user_context['patient_id']
        current_value = reading['value']

        # Step 1: Build context vector
        context_for_embedding = self._build_embedding_context(user_context, reading)
        query_vector = build_context_vector(context_for_embedding)

        # Step 2: Upsert current vector (so this user contributes to future searches)
        self.vector_search.upsert_user_vector(patient_id, query_vector)

        # Step 3: Get ranked interventions from IRIS Vector Search
        user_preferences = self._parse_preferences(user_context.get('preferences', {}))
        available_activities = list(user_preferences.keys()) if user_preferences else None

        ranked_interventions = self.vector_search.get_ranked_interventions(
            query_vector=query_vector,
            patient_id=patient_id,
            user_preferences=user_preferences,
            available_activities=available_activities,
            k=10,
        )

        if not ranked_interventions:
            return self._fallback_nudge(current_value, user_context, calendar_free_slots)

        # Step 4: Select best intervention
        best = ranked_interventions[0]

        # Step 5: Find best calendar slot
        best_slot = self._find_best_slot(calendar_free_slots, best.activity_type)

        # Step 6: Get Spotify playlist
        CORA_PLAYLISTS = {
            'walk': '37i9dQZF1DX3rxVfibe1L0', 'run': '37i9dQZF1DX2RxBh64BHjQ',
            'breathwork': '37i9dQZF1DWZqd5JICZI0u', 'yoga': '37i9dQZF1DWZqd5JICZI0u',
            'music': '37i9dQZF1DX4sWSpwq3LiO', 'meditation': '37i9dQZF1DWZqd5JICZI0u',
            'dance': '37i9dQZF1DX0BF4ezvoh3', 'default': '37i9dQZF1DX4sWSpwq3LiO',
        }
        playlist_id = CORA_PLAYLISTS.get(best.activity_type, CORA_PLAYLISTS['default'])

        # Step 7: Get personal history for this activity
        history_summary = self._get_history_summary(
            user_context.get('intervention_history', []),
            best.activity_type
        )

        # Step 8: LLM generation
        try:
            prompt_vars = {
                'user_name': user_context.get('first_name', 'there'),
                'user_age': user_context.get('age', 'unknown'),
                'diagnosis_time': user_context.get('diagnosis_time', 'recently'),
                'current_value': current_value,
                'personal_mean': user_context.get('personal_mean', 12.5),
                'current_time': datetime.now().strftime('%I:%M %p'),
                'day_of_week': datetime.now().strftime('%A'),
                'deviation_pct': (current_value - user_context.get('personal_mean', 12.5)) / user_context.get('personal_mean', 12.5) * 100,
                'activity': best.activity_type,
                'duration': self._get_duration(best.activity_type),
                'rationale': best.rationale,
                'calendar_slot': best_slot.get('label', 'Now') if best_slot else 'anytime in the next hour',
                'weather': self._format_weather(weather),
                'preference_score': best.preference_score,
                'intervention_history': history_summary,
            }

            messages = [
                SystemMessage(content=SYSTEM_PROMPT),
                HumanMessage(content=NUDGE_PROMPT_TEMPLATE.format(**prompt_vars)),
            ]
            response = await self.llm.ainvoke(messages)
            nudge_text = json.loads(response.content)

        except Exception as e:
            print(f"LLM generation failed: {e}, using template fallback")
            nudge_text = self._template_nudge(best, best_slot, history_summary, weather)

        # Step 9: Assemble final nudge
        return {
            'type': best.activity_type,
            'duration_minutes': self._get_duration(best.activity_type),
            'headline': nudge_text.get('headline', f"Your cortisol is above your usual for this time"),
            'message': nudge_text.get('message', f"A {self._get_duration(best.activity_type)}-minute {best.activity_type} could help."),
            'start_time': nudge_text.get('start_time') or (best_slot.get('start') if best_slot else None),
            'spotify_playlist_id': playlist_id,
            'rationale': best.rationale,
            'confidence': best.confidence,
            'similar_users_count': best.n_similar_users,
            'carePlanId': None,  # will be set after CarePlan is stored
        }

    def _build_embedding_context(self, user_context: Dict, reading: Dict) -> Dict:
        """Translate API context dict to embedding builder format."""
        return {
            'cortisol_curve': user_context.get('cortisol_curve_7d', []),
            'current_value': reading['value'],
            'personal_mean': user_context.get('personal_mean', 12.5),
            'timestamp': datetime.fromisoformat(reading['timestamp']) if isinstance(reading['timestamp'], str) else reading['timestamp'],
            'menstrual_day': user_context.get('menstrual_day'),
            'sleep_hours': user_context.get('sleep_hours'),
            'sleep_quality': user_context.get('sleep_quality', 0.6),
            'steps_yesterday': user_context.get('steps_yesterday'),
            'active_minutes_yesterday': user_context.get('active_minutes_yesterday'),
            'hrv_morning': user_context.get('hrv_morning'),
            'hrv_7day_trend': user_context.get('hrv_7day_trend', 0.0),
            'calendar_slots': user_context.get('calendar_slots', [False] * 10),
            'preferences': self._parse_preferences(user_context.get('preferences', {})),
            'intervention_history': user_context.get('intervention_history', []),
        }

    def _parse_preferences(self, raw_prefs: Any) -> Dict[str, float]:
        """Parse preference data from FHIR Patient extension."""
        if isinstance(raw_prefs, dict):
            return {k: float(v) for k, v in raw_prefs.items()}
        if isinstance(raw_prefs, list):
            # Format: [{"activity": "walk", "score": 0.9}, ...]
            return {p['activity']: float(p.get('score', 0.5)) for p in raw_prefs}
        # Default: all activities at 0.5
        return {act: 0.5 for act in ['walk', 'run', 'yoga', 'breathwork', 'music', 'journal', 'meditation', 'dance', 'friend', 'break']}

    def _find_best_slot(self, slots: List[Dict], activity_type: str) -> Optional[Dict]:
        """Find the first slot with enough duration for the activity."""
        min_duration = self._get_duration(activity_type)
        for slot in slots:
            if slot.get('durationMinutes', 0) >= min_duration:
                return slot
        return slots[0] if slots else None

    def _get_duration(self, activity_type: str) -> int:
        durations = {
            'walk': 15, 'run': 20, 'yoga': 20, 'breathwork': 8,
            'music': 10, 'journal': 10, 'meditation': 10, 'dance': 15,
            'friend': 10, 'break': 5,
        }
        return durations.get(activity_type, 15)

    def _format_weather(self, weather: Dict) -> str:
        if not weather:
            return "weather unknown"
        cond = weather.get('condition', 'clear')
        temp = weather.get('temp_f', 70)
        return f"{cond}, {temp}°F"

    def _get_history_summary(self, history: List[Dict], activity_type: str) -> str:
        past = [h for h in history if h.get('type') == activity_type and h.get('outcome_delta_pct')]
        if not past:
            return "No personal history yet for this activity — using population data."
        last = past[0]
        avg_delta = sum(h['outcome_delta_pct'] for h in past[:5]) / len(past[:5])
        return (
            f"Last time: {abs(last['outcome_delta_pct']):.1f}% cortisol reduction. "
            f"Your average across {len(past)} sessions: {abs(avg_delta):.1f}% reduction."
        )

    def _template_nudge(self, candidate: NudgeCandidate, slot: Optional[Dict], history: str, weather: Dict) -> Dict:
        """Template fallback when LLM is unavailable."""
        slot_text = slot.get('label', 'Now') if slot else 'now'
        weather_text = self._format_weather(weather)
        return {
            'headline': slot_text,
            'message': (
                f"{history} "
                f"The conditions look good ({weather_text}). "
                f"A {self._get_duration(candidate.activity_type)}-minute {candidate.activity_type} "
                f"could help bring your cortisol down."
            ),
            'start_time': slot.get('start') if slot else None,
        }

    def _fallback_nudge(self, current_value: float, user_context: Dict, slots: List[Dict]) -> Dict:
        """Emergency fallback when no similar users found."""
        slot = slots[0] if slots else None
        return {
            'type': 'breathwork',
            'duration_minutes': 8,
            'headline': 'Take a breath',
            'message': 'A short breathing exercise activates your parasympathetic system and has been shown to reduce cortisol by 8% in PCOS women. Try 4-7-8 breathing for 8 minutes.',
            'start_time': slot.get('start') if slot else None,
            'spotify_playlist_id': None,
            'rationale': 'Evidence-based default (Frontiers in Psychology 2017)',
            'confidence': 0.6,
            'similar_users_count': 0,
        }

    def close(self):
        self.vector_search.close()
