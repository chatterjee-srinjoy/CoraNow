# Cora — 3-Minute Demo Script
## InterSystems Harvard HSIL Hackathon 2026

---

## Setup Before Demo (5 min before presenting)

1. `cd backend && uvicorn main:app --port 8000` — backend running
2. `cd app && npx expo start` — app on phone or simulator
3. IRIS running with 20 synthetic patients seeded (`python data/generate_synthetic.py`)
4. Phone: Calendar has a "free 10:00-11:00 AM" block today
5. Phone: Spotify connected, Cora Walk playlist loaded
6. **Reset demo user** so onboarding runs fresh: tap Settings → "Reset for Demo" in app
7. Pre-stage demo user: complete onboarding up to dashboard (skip if you want to show onboarding live)
8. Pre-set the simulated reading to 18.2 ng/mL (edit `SensorSimulator.js` line ~60 to pin value for demo reliability)

---

## The 3-Minute Script

### [0:00 – 0:25] The Hook

**Say:**
> "One hundred and sixteen million women live with PCOS. Their doctors tell them to 'manage stress.' No one gives them a tool to actually do it.
>
> The problem isn't willpower. It's measurement. You can't manage what you can't see.
>
> This is Cora. It makes cortisol visible — and then closes the loop."

**Show:** The Cora welcome screen, then the Dashboard with a week of cortisol data.

---

### [0:25 – 0:55] The Measurement

**Say:**
> "Sarah has PCOS. It's 9:45 AM. She feels off — anxious, foggy. With Cora, she doesn't have to guess why.
>
> She taps Measure. The USB-C biosensor analyzes her saliva. Electrochemical impedance spectroscopy. Under 3 minutes — we're showing it in 3 seconds for the demo.
>
> 18.2 nanograms per milliliter. Her personal baseline for this time of day is 14.5. She's 26% above her usual."

**Show:**
- Tap "Measure Now" tab
- Watch the scanning animation (pulse ring, progress bar)
- Reading appears: **18.2 ng/mL** — "↑ Above your usual"
- Status badge turns amber

**Do NOT say "dangerously high." Say "above her usual."**

---

### [0:55 – 1:30] The AI Nudge

**Say:**
> "Now watch what happens. This is not a generic push notification.
>
> Cora checks her Google Calendar — she's free until 11 AM. Checks the weather — sunny, 68 degrees. Checks her preferences from onboarding — she loves walking and music.
>
> Then it does something no other app does. It queries InterSystems IRIS for Health — not just Sarah's data, but a vector space of PCOS women with her specific cortisol pattern, sleep quality, and activity history. It finds 8 women whose context is most similar to hers right now. Among them, walking at this time of day produced an average 13.2% cortisol reduction.
>
> So Cora sends this."

**Show:** The Nudge modal slides up from the bottom.

**Read the nudge aloud:**
> *"You're free until 11 AM. A 15-min walk dropped your cortisol 14% last Tuesday. Today is sunny and 68°F. Your Cora Walk playlist is ready."*

**Point to:**
- The personalization rationale card: "Among 8 users with your cortisol pattern... 13.2% mean reduction"
- The confidence score: 84%
- The Spotify badge: "🎵 Cora playlist ready"
- The calendar slot: "Free 10:00 – 11:00 AM"

---

### [1:30 – 2:00] The Loop Closes

**Say:**
> "Sarah taps Start. Spotify automatically launches the Cora Walk playlist. Apple Health starts tracking her steps.
>
> Fifteen minutes later, Cora prompts her to measure again."

**Show:**
- Tap "Start walk" — Spotify badge activates
- Fast-forward the timer (or skip to complete)
- Tap "Measure cortisol now"
- Second reading: **15.5 ng/mL**

**Show the result screen dramatically:**

> "Before: 18.2. After: 15.5. That's a 14.8% reduction. Back in her range.
>
> She didn't just feel better. She *saw* it. In her own biochemical data."

**Pause for effect.**

---

### [2:00 – 2:30] The Data Layer

**Say:**
> "Everything you just saw is stored as FHIR R4 resources in InterSystems IRIS for Health.
>
> The reading is an Observation with LOINC code 2143-6. The nudge is a CarePlan. The completed walk is a Procedure with the pre and post cortisol delta attached. All queryable via standard FHIR endpoints.
>
> When Sarah walks into her endocrinologist's office, she doesn't say 'I've been trying.' She shows 12 weeks of cortisol curves, intervention outcomes, and trend data — all FHIR-compliant and clinically readable. That changes the entire quality of the conversation."

**Show:**
- Switch to the Report tab: weekly cortisol trend chart, downward slope over 4 weeks
- Top interventions ranked: "Walk: avg -13.2%" at the top
- FHIR export button (can tap to show PDF preview)

---

### [2:30 – 3:00] The Close

**Say:**
> "Cora is the first product that combines real cortisol biosensing with PCOS-specific AI coaching in a closed feedback loop. Not a generic wellness app. Not a lab test that takes 3 days. A 3-minute measurement that tells you what to do right now, proves that it worked, and gets smarter every time.
>
> The hardware is on a 12-month roadmap. The intelligence layer — the FHIR backend, the vector search personalization, the coaching engine — is live right now.
>
> Measure. Understand. Act. Repeat."

**Pause. Let the tagline land.**

---

## If You Get Nervous — The 60-Second Version

> "Women with PCOS have chronically elevated cortisol and zero tools to manage it. Cora is a cortisol biosensor plus AI coaching. You measure your cortisol, get a personalized intervention based on your calendar and preferences and data from similar PCOS women, complete the habit, then measure again to see it worked. All data is stored as FHIR in InterSystems IRIS. That's the loop."

Then show the nudge screen. It speaks for itself.

---

## Physical Setup

- Phone in landscape mode for chart screenshots — but portrait for the nudge demo
- If using simulator: Expo on a Mac with a clean iPhone 15 Pro simulator
- Keep terminal open but minimized — show it only if asked about the backend
- If IRIS query is asked: have the IRIS terminal ready to run:
  ```sql
  SELECT TOP 5 PatientId, VECTOR_DOT_PRODUCT(ContextVector, TO_VECTOR(?)) AS sim
  FROM CoraUserVector ORDER BY sim DESC
  ```

---

## Tough Judge Questions + Killer Answers

### Q1: "The hardware doesn't exist. How is this a real product?"

**Answer:**
> "The hardware sensing chemistry is mature — MIP cortisol sensors have been demonstrated in peer-reviewed literature with sub-ng/mL detection limits. CortiSense just won a CES Innovation Award for a similar approach. What hasn't existed until now is a purpose-built intelligence layer for PCOS women. That's what we built. The sensor is a 12-18 month manufacturing partnership problem. The AI, the FHIR backend, the personalization engine — those are the hard parts, and they're done."

**Don't apologize. Redirect to what is built.**

---

### Q2: "Your data is synthetic. How do you know the personalization actually works?"

**Answer:**
> "Great question — and an honest one. The synthetic data is generated from published RCT effect sizes — the walking delta comes from Frontiers in Endocrinology 2022, the breathwork from Frontiers in Psychology 2017. So the vector search is finding patterns that mirror real clinical evidence.
>
> The personalization lift over population baselines is testable even on synthetic data: we can show that kNN retrieval outperforms random recommendation by filtering for user preferences. The real validation comes in Phase 1 when we run a 60-person pilot — that's our next milestone.
>
> But consider: even a system that perfectly delivers published evidence-based recommendations on a personalized, timed, calendar-aware basis is already vastly better than 'just manage your stress.'"

---

### Q3: "Why IRIS? You could use Postgres + pgvector and skip the complexity."

**Answer:**
> "Three reasons. First, FHIR-native storage — IRIS doesn't just store FHIR, it *is* a FHIR server. When a clinician needs Sarah's data, they hit a standard FHIR endpoint with their EHR system. No translation layer, no custom API. That's day-one interoperability.
>
> Second, vector search in the same system as FHIR data means the kNN query can join against FHIR Observation data in one SQL call. No round-trips between a vector DB and a health data store.
>
> Third, InterSystems is a serious clinical data company trusted by major health systems. For a product handling sensitive women's health data, that trust and compliance infrastructure matters enormously."

---

### Q4: "What's your moat? Google could add this to Fitbit tomorrow."

**Answer:**
> "Our moat is threefold. One: PCOS-specific depth. The cortisol baseline calibration, the medication interaction flags, the menstrual cycle overlay, the phenotype-aware personalization — none of this exists in general wellness. Two: the feedback loop. The before/after cortisol measurement creates data no one else has — longitudinal salivary cortisol correlated with behavioral interventions in a PCOS population. That dataset is the moat. Three: clinical credibility. We're building with FHIR, targeting clinician data sharing, and designing for eventual FDA clearance. Google is not going to build an FDA-cleared PCOS cortisol system."

---

### Q5: "What's the unit economics? The hardware seems expensive."

**Answer:**
> "Hardware at $80-120 one-time is the same price point as a Dexcom starter kit. The real recurring revenue is consumables — test strips at $20-30/month, similar to CGM strips. Add the $9.99/month software subscription. At a $30 strip ARPU + $9.99 software, a retained user generates ~$50/month. Even at 5% of the addressable PCOS population in English-speaking markets, that's 500,000 users × $600/year = $300M ARR. The unit economics are CGM-like, which is a proven, reimbursable, venture-scale model."

---

## Three Killer One-Liners

1. **"Cora is what every PCOS doctor should have been giving their patients for the last decade — but couldn't, because the data didn't exist."**

2. **"We don't tell you to 'manage your stress.' We show you your cortisol, prove which habit lowers it for *your* body, and close the loop in 20 minutes."**

3. **"The question isn't whether PCOS women will pay for this. It's whether they'll stop — and given that we're the only product that actually shows them their cortisol dropping, I think they'll stay."**

---

## What Judges Should Feel

- **InterSystems judges:** Impressed by FHIR resource depth, correct LOINC coding, vector search integration, and the clinical interoperability angle
- **Harvard/medical judges:** Reassured by scientific foundation (citing real papers), honest about hardware status, clear clinical use case
- **Product judges:** Excited by the feedback loop — it's genuinely novel. Before/after cortisol proof is a retention mechanism no wellness app has
- **Business judges:** Clear addressable market, proven unit economics model (CGM analog), identifiable competitive moat
