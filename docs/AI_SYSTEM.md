# Cora AI System Design
## Vector Search + RAG Personalization Engine

---

## Why RAG and not a classifier?

A supervised classifier (e.g., "given these features, predict best activity") would require:
- Labeled training data (which activity produced best outcome for which context)
- Enough data per user to personalize
- Retraining when new users join

**Problems:**
1. Cold start: week-1 users have zero personal labels
2. Label sparsity: even active users do 1-2 interventions/day
3. Drift: intervention efficacy changes with seasons, stress events, medication changes

**RAG solves all three:**
1. Cold start → fall back to population-level evidence (similar users by demographics)
2. Sparsity → borrow signal from similar users (kNN interpolation)
3. Drift → re-run retrieval on every query, always uses latest data

---

## The 128-Dimensional Context Vector

Every user's current context is encoded as a 128-dim float vector.
This is what gets stored in IRIS and queried by Vector Search.

### Why 128 dimensions?

- Enough to capture the multi-factorial nature of PCOS cortisol patterns
- Not so many that similarity search becomes noisy
- Evenly divisible into semantic groups for interpretability

### Dimension Groups

```
[0:14]   Cortisol curve shape (14 readings, normalized)
         → captures diurnal pattern, CAR magnitude, flattening
         WHY: Two users can have the same mean but very different patterns.
              One might spike in morning, one in evening. This matters for timing.

[14:16]  Current deviation (from personal mean; from population mean)
         → "how far above baseline am I right now, relatively?"
         WHY: Absolute values don't generalize. Relative deviations do.

[16:20]  Time + day (sin/cos encoding)
         → circular encoding preserves the fact that 23:00 is close to 01:00
         WHY: Interventions work differently at different times.
              Morning walks have different cortisol effects than evening walks.

[20:22]  Menstrual cycle phase (sin/cos, 28-day)
         → luteal phase has different HPA reactivity than follicular
         WHY: PCOS disrupts the menstrual cycle, but cycle phase still predicts
              cortisol reactivity. Luteal phase = higher baseline, less elastic.

[22:24]  Sleep (duration z-score, quality 0-1)
         WHY: Sleep and cortisol are bidirectionally coupled.
              Poor sleep → higher morning cortisol.
              The kNN match should find users who slept similarly.

[24:26]  Activity level (steps z-score, active minutes)
         WHY: A sedentary day predicts elevated cortisol and better intervention
              response to walking (relative to an already-active user).

[26:28]  HRV (morning, 7-day trend)
         WHY: HRV is an indirect cortisol proxy. Low HRV + elevated cortisol
              = high-stress state. Similar HRV profiles → similar intervention needs.

[28:38]  Calendar density (10 hourly slots, 9AM-7PM)
         WHY: The nudge is useless if it lands during a meeting. This encodes
              the structure of the user's day for contextual matching.

[38:58]  Activity preferences (20 activities, enjoyment 0-1)
         WHY: The most efficacious intervention is useless if the user hates it.
              Preference-weighted similarity finds users who BOTH have similar
              physiology AND similar preferences.

[58:78]  Intervention history (last 20, activity type encoded)
         WHY: Recency and variety matter. If user has done walking 20 times,
              a novelty bonus for trying breathwork might be worthwhile.

[78:98]  Intervention outcomes (last 20, delta normalized)
         WHY: This is the gold data. A user whose cortisol consistently drops
              18% after walking is different from one who gets 5%. We want to
              match to the high-responders first.

[98:108] Phenotype flags (BMI, insulin resistance, medications)
         WHY: Classic PCOS responds differently to exercise than lean PCOS.
              Metformin users have different insulin dynamics.
              This ensures phenotype-appropriate matches.

[108:128] Reserved
```

---

## kNN Retrieval Logic

### SQL (IRIS Vector Search)
```sql
SELECT TOP 10 PatientId,
    VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS similarity
FROM CoraUserVector
WHERE PatientId != ?
ORDER BY similarity DESC
```

Both query vector and stored vectors are L2-normalized before storage,
so dot product = cosine similarity. No additional normalization needed at query time.

### Similarity Score Interpretation
- > 0.95: Nearly identical context (same phenotype, same time of day, same sleep pattern)
- 0.85–0.95: Very similar (same phenotype, different time, similar preferences)
- 0.70–0.85: Moderately similar (different phenotype but similar cortisol pattern + preferences)
- < 0.70: Weak match — fall back to evidence-based defaults

### Intervention Aggregation
For each retrieved similar user (with weight = similarity score):
```python
for activity in all_activities:
    weighted_delta[activity] = weighted_average(
        [outcome.delta for outcome in user.interventions if outcome.activity == activity],
        weights=[similarity_score]
    )
```

The preference filter then drops any activity with preference_score < 0.3
(the user has explicitly not selected it).

---

## LLM Role (Generation Step)

The LLM does NOT decide what intervention to recommend. That's the retrieval step.

The LLM receives:
- The selected activity (already decided)
- The rationale (already computed from kNN)
- The user's name, current value, personal history for this activity
- Calendar slot, weather
- Strict tone guidelines

The LLM outputs:
- A headline (1 sentence)
- A message (2-3 sentences)
- Start time
- Duration

This is safer than letting the LLM choose: the clinical logic stays in deterministic code.
The LLM only writes the sentence the user reads.

**Model:** GPT-4o-mini (cheap, fast, sufficient for copywriting)
**Temperature:** 0.4 (some variation so nudges don't feel repetitive, not too creative)
**Output format:** JSON (enforced via response_format parameter)

---

## Cold Start Protocol

**Day 1–3 (0–6 readings):**
- Vector dimensions 0-13 (cortisol curve) are padded with population mean
- kNN returns demographic matches (age bracket, phenotype if known)
- Defaults weighted toward evidence-based baseline recommendations

**Day 4–7 (7–20 readings):**
- Personal baseline established (30-day rolling mean starts to stabilize)
- Personal intervention history starts accumulating
- kNN finds phenotype + preference matches with moderate confidence

**Week 2+ (21+ readings):**
- Full personalization active
- Personal outcome history dominates the ranking
- kNN finds physiology + preference + outcome matches at high confidence

**Shown to user:** During week 1, nudge cards show "Building your profile" instead of
the confidence score. After week 2, confidence percentage is shown.

---

## Evaluation (How We Know It Works)

**Metric 1: Cortisol reduction rate**
- Target: >40% of accepted nudges → cortisol reduction >10%
- Measured: pre/post Procedure resources in IRIS
- Baseline (no personalization): ~20% of generic recommendations produce >10% reduction

**Metric 2: Personalization lift**
- Run A/B on synthetic data: kNN recommendations vs random activity selection
- kNN should outperform random by ≥5 percentage points on expected delta
- This is demonstrable even on synthetic data

**Metric 3: Adherence**
- Target: >40% of nudges accepted
- Measured: CarePlan created → Procedure logged ratio
- Industry benchmark for wellness apps: 15-20%

**Metric 4: User preference alignment**
- % of delivered nudges matching user's top-3 preferences
- Target: >85% (filter works correctly)

---

## What Could Go Wrong

| Issue | Likelihood | Mitigation |
|---|---|---|
| kNN finds wrong matches in week 1 | Medium | Evidence-based defaults take over when confidence < 0.6 |
| LLM generates alarming language | Low | System prompt explicitly forbids it; JSON format limits creativity |
| User accepts nudge but doesn't measure after | High | Post-intervention screen always appears 15 min after acceptance; "skip" is fine |
| Vector drift (user changes habits) | Low long-term | Vector recalculated on every new reading (background task) |
| All similar users have different preferences | Rare | Preference filter is applied AFTER retrieval, not before; uses activity type fallback |
