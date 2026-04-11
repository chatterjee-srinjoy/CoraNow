/**
 * calendar.js — Google Calendar API integration
 *
 * Used to find free time slots so nudges are only delivered when
 * the user is actually available. This is a key differentiator —
 * generic wellness apps don't know when you're in a meeting.
 *
 * OAuth scopes: https://www.googleapis.com/auth/calendar.readonly
 * We only read — never write to user's calendar.
 */

import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import dayjs from 'dayjs';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';
const REDIRECT_URI = AuthSession.makeRedirectUri({ scheme: 'cora' });

// ─── AUTH ────────────────────────────────────────────────────────────────────

export async function connectGoogleCalendar() {
  const discovery = AuthSession.useAutoDiscovery('https://accounts.google.com');

  const request = new AuthSession.AuthRequest({
    clientId: GOOGLE_CLIENT_ID,
    scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    redirectUri: REDIRECT_URI,
    responseType: AuthSession.ResponseType.Code,
    usePKCE: true,
  });

  const result = await request.promptAsync(discovery);

  if (result.type === 'success') {
    // Exchange code for token via our backend (keeps client_secret server-side)
    const tokenResponse = await axios.post(
      `${process.env.EXPO_PUBLIC_API_BASE}/auth/google/calendar`,
      { code: result.params.code, code_verifier: request.codeVerifier }
    );
    await AsyncStorage.setItem('cora_gcal_token', tokenResponse.data.access_token);
    await AsyncStorage.setItem('cora_gcal_refresh', tokenResponse.data.refresh_token);
    return { success: true };
  }

  return { success: false, error: result.type };
}

// ─── FREE SLOT DETECTION ─────────────────────────────────────────────────────

/**
 * Find free time slots in the user's calendar for the next N hours.
 * Returns slots of at least minDuration minutes.
 *
 * @param {number} lookAheadHours - How many hours ahead to check (default 4)
 * @param {number} minDuration - Minimum free slot duration in minutes (default 10)
 * @returns {Array<{start: string, end: string, durationMinutes: number}>}
 */
export async function getFreeSlots(lookAheadHours = 4, minDuration = 10) {
  const token = await AsyncStorage.getItem('cora_gcal_token');
  if (!token) return getDefaultFreeSlots();

  const now = dayjs();
  const timeMax = now.add(lookAheadHours, 'hour');

  try {
    const response = await axios.get(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events',
      {
        params: {
          timeMin: now.toISOString(),
          timeMax: timeMax.toISOString(),
          singleEvents: true,
          orderBy: 'startTime',
        },
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    const events = response.data.items ?? [];
    return computeFreeSlots(events, now, timeMax, minDuration);
  } catch (e) {
    if (e.response?.status === 401) {
      await refreshGoogleToken();
      return getFreeSlots(lookAheadHours, minDuration);
    }
    return getDefaultFreeSlots();
  }
}

function computeFreeSlots(events, start, end, minDurationMins) {
  const busyPeriods = events
    .filter(e => e.start?.dateTime) // exclude all-day events
    .map(e => ({
      start: dayjs(e.start.dateTime),
      end: dayjs(e.end.dateTime),
    }))
    .sort((a, b) => a.start - b.start);

  const freeSlots = [];
  let cursor = start;

  for (const busy of busyPeriods) {
    if (cursor.isBefore(busy.start)) {
      const durationMins = busy.start.diff(cursor, 'minute');
      if (durationMins >= minDurationMins) {
        freeSlots.push({
          start: cursor.format('HH:mm'),
          end: busy.start.format('HH:mm'),
          durationMinutes: durationMins,
          label: `Free ${cursor.format('h:mm A')} – ${busy.start.format('h:mm A')}`,
        });
      }
    }
    cursor = busy.end.isAfter(cursor) ? busy.end : cursor;
  }

  // Check final slot after last event
  if (cursor.isBefore(end)) {
    const durationMins = end.diff(cursor, 'minute');
    if (durationMins >= minDurationMins) {
      freeSlots.push({
        start: cursor.format('HH:mm'),
        end: end.format('HH:mm'),
        durationMinutes: durationMins,
        label: `Free until ${end.format('h:mm A')}`,
      });
    }
  }

  return freeSlots;
}

/**
 * Fallback when calendar not connected: return common free-time windows.
 * Based on knowledge that most office workers are free at lunch and afternoon.
 */
function getDefaultFreeSlots() {
  const now = dayjs();
  const hour = now.hour();

  const defaults = [];
  if (hour < 10) defaults.push({ start: '10:00', end: '11:00', durationMinutes: 60, label: 'Free 10:00–11:00 AM' });
  if (hour < 12) defaults.push({ start: '12:00', end: '13:00', durationMinutes: 60, label: 'Free 12:00–1:00 PM' });
  if (hour < 15) defaults.push({ start: '15:00', end: '16:00', durationMinutes: 60, label: 'Free 3:00–4:00 PM' });

  return defaults;
}

async function refreshGoogleToken() {
  try {
    const refresh = await AsyncStorage.getItem('cora_gcal_refresh');
    if (!refresh) return;
    const response = await axios.post(
      `${process.env.EXPO_PUBLIC_API_BASE}/auth/google/refresh`,
      { refresh_token: refresh }
    );
    await AsyncStorage.setItem('cora_gcal_token', response.data.access_token);
  } catch (e) {
    await AsyncStorage.removeItem('cora_gcal_token');
  }
}

export async function isCalendarConnected() {
  const token = await AsyncStorage.getItem('cora_gcal_token');
  return !!token;
}
