/**
 * fhir.js — FHIR R4 client for InterSystems IRIS for Health
 *
 * All health data is stored as standard FHIR resources. This client handles:
 * - Writing cortisol readings as Observation resources (LOINC 2143-6)
 * - Reading patient history and baseline
 * - Creating CarePlan resources for AI nudges
 * - Logging completed interventions as Procedure resources
 * - Generating DiagnosticReport summaries
 *
 * IRIS FHIR endpoint: http://localhost:52773/fhir/r4
 */

import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const FHIR_BASE = process.env.EXPO_PUBLIC_FHIR_BASE ?? 'http://localhost:52773/fhir/r4';
const API_BASE = process.env.EXPO_PUBLIC_API_BASE ?? 'http://localhost:8000/api';

const fhirClient = axios.create({
  baseURL: FHIR_BASE,
  headers: {
    'Content-Type': 'application/fhir+json',
    'Accept': 'application/fhir+json',
  },
  timeout: 8000,
});

const apiClient = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
});

// ─── AUTH ────────────────────────────────────────────────────────────────────

fhirClient.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('cora_fhir_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  else {
    // Basic auth for IRIS dev server
    config.auth = { username: '_SYSTEM', password: 'SYS' };
  }
  return config;
});

// ─── PATIENT ─────────────────────────────────────────────────────────────────

/**
 * Create a FHIR Patient resource during onboarding.
 */
export async function createPatient(userData) {
  const resource = buildPatientResource(userData);
  const response = await apiClient.post('/onboarding', { patient: resource });
  return response.data;
}

/**
 * Get patient data including preferences and baseline.
 */
export async function getPatient(userId) {
  const response = await fhirClient.get(`/Patient/${userId}`);
  return response.data;
}

// ─── CORTISOL READINGS ───────────────────────────────────────────────────────

/**
 * Store a cortisol reading as a FHIR Observation.
 * LOINC 2143-6: Cortisol [Mass/volume] in Saliva (oral fluid)
 */
export async function postReading({ userId, value, timestamp, quality }) {
  const observation = {
    resourceType: 'Observation',
    status: 'final',
    code: {
      coding: [{
        system: 'http://loinc.org',
        code: '2143-6',
        display: 'Cortisol [Mass/volume] in Saliva (oral fluid)',
      }],
    },
    subject: { reference: `Patient/${userId}` },
    effectiveDateTime: timestamp,
    valueQuantity: {
      value: value,
      unit: 'ng/mL',
      system: 'http://unitsofmeasure.org',
      code: 'ng/mL',
    },
    device: { display: 'Cora USB-C Cortisol Biosensor' },
    extension: [{
      url: 'http://cora.health/fhir/StructureDefinition/quality-flag',
      valueString: quality,
    }],
  };

  try {
    const response = await apiClient.post('/readings', { userId, value, timestamp, quality });
    return response.data;
  } catch (e) {
    try {
      const response = await fhirClient.post('/Observation', observation);
      return response.data;
    } catch {
      console.warn('Both API and FHIR POST failed for reading');
      return { id: `local-${Date.now()}` };
    }
  }
}

/**
 * Fetch last N cortisol readings for a user.
 */
export async function getReadings(userId, count = 50) {
  try {
    const response = await apiClient.get(`/readings/${userId}`);
    return response.data;
  } catch (e) {
    try {
      const response = await fhirClient.get('/Observation', {
        params: {
          subject: `Patient/${userId}`,
          code: '2143-6',
          _sort: '-date',
          _count: count,
        },
      });
      return parseObservationBundle(response.data);
    } catch {
      return { readings: [], count: 0 };
    }
  }
}

// ─── AI NUDGE ────────────────────────────────────────────────────────────────

/**
 * Request a personalized nudge from the AI engine.
 * This triggers the full RAG pipeline:
 * 1. Build context vector
 * 2. IRIS Vector Search (kNN)
 * 3. Retrieve best interventions from similar users
 * 4. LLM generation of natural language nudge
 * 5. Store as FHIR CarePlan
 */
export async function getNudge({ userId, reading, calendarFreeSlots, currentWeather }) {
  const response = await apiClient.post('/nudge', {
    userId,
    reading,
    calendarFreeSlots,
    currentWeather,
  });
  return response.data.nudge;
}

// ─── INTERVENTIONS ───────────────────────────────────────────────────────────

/**
 * Log a completed intervention as a FHIR Procedure.
 * Includes pre/post cortisol delta — this is the outcome data that trains the system.
 */
export async function logIntervention({
  userId, activity, preCortisol, postCortisol,
  deltaPct, startTime, endTime, carePlanId,
}) {
  const procedure = {
    resourceType: 'Procedure',
    status: 'completed',
    subject: { reference: `Patient/${userId}` },
    performedPeriod: { start: startTime, end: endTime },
    code: {
      coding: [{ system: 'http://snomed.info/sct', display: activity }],
      text: activity,
    },
    basedOn: carePlanId ? [{ reference: `CarePlan/${carePlanId}` }] : [],
    extension: [
      { url: 'http://cora.health/fhir/StructureDefinition/pre-cortisol', valueDecimal: preCortisol },
      { url: 'http://cora.health/fhir/StructureDefinition/post-cortisol', valueDecimal: postCortisol },
      { url: 'http://cora.health/fhir/StructureDefinition/cortisol-delta-pct', valueDecimal: deltaPct },
    ],
  };

  try {
    const response = await apiClient.post('/interventions', {
      userId, activity, preCortisol, postCortisol, deltaPct, startTime, endTime,
    });
    return response.data;
  } catch (e) {
    try {
      const response = await fhirClient.post('/Procedure', procedure);
      return response.data;
    } catch {
      console.warn('Both API and FHIR POST failed for intervention');
      return { id: `local-${Date.now()}` };
    }
  }
}

// ─── REPORTS ────────────────────────────────────────────────────────────────

/**
 * Get the weekly cortisol analysis as a FHIR DiagnosticReport.
 */
export async function getWeeklyReport(userId) {
  const response = await apiClient.get(`/report/${userId}`);
  return response.data;
}

// ─── HELPERS ────────────────────────────────────────────────────────────────

function buildPatientResource(userData) {
  return {
    resourceType: 'Patient',
    id: userData.id,
    name: [{ given: [userData.firstName], family: userData.lastName }],
    birthDate: userData.birthDate,
    extension: [
      {
        url: 'http://cora.health/fhir/StructureDefinition/pcos-preferences',
        extension: [
          { url: 'favoriteActivities', valueString: JSON.stringify(userData.favoriteActivities) },
          { url: 'chronotype', valueString: userData.chronotype },
          { url: 'environmentPreference', valueString: userData.environment },
          { url: 'spotifyConnected', valueBoolean: userData.spotifyConnected ?? false },
          { url: 'calendarConnected', valueBoolean: userData.calendarConnected ?? false },
        ],
      },
    ],
    condition: [{
      code: {
        coding: [{
          system: 'http://hl7.org/fhir/sid/icd-10',
          code: 'E28.2',
          display: 'Polycystic ovarian syndrome',
        }],
      },
    }],
  };
}

function parseObservationBundle(bundle) {
  if (!bundle.entry) return [];
  return bundle.entry.map(e => ({
    id: e.resource.id,
    value: e.resource.valueQuantity?.value,
    unit: e.resource.valueQuantity?.unit,
    timestamp: e.resource.effectiveDateTime,
    quality: e.resource.extension?.find(
      ex => ex.url.includes('quality-flag')
    )?.valueString ?? 'GOOD',
  }));
}
