/**
 * spotify.js — Spotify Web API integration
 *
 * Used to auto-start curated playlists when user accepts a nudge.
 * Scopes required: user-modify-playback-state, user-read-playback-state
 *
 * Cora curated playlists (create these in Spotify):
 * - Cora Walk: upbeat 100-120 BPM, motivating
 * - Cora Breathe: ambient, 60 BPM, syncs with 4-7-8 breathing
 * - Cora Calm: lo-fi, gentle, cortisol reducing (per PLOS ONE 2013)
 * - Cora Focus: concentration music, low distraction
 * - Cora Wind Down: evening relaxation, 50-70 BPM
 */

import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';

WebBrowser.maybeCompleteAuthSession();

const CLIENT_ID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID ?? '';
const REDIRECT_URI = AuthSession.makeRedirectUri({ scheme: 'cora' });
const SCOPES = [
  'user-modify-playback-state',
  'user-read-playback-state',
  'playlist-read-private',
].join(' ');

// Cora curated playlist IDs (replace with actual Spotify playlist IDs)
export const CORA_PLAYLISTS = {
  walk: '37i9dQZF1DX3rxVfibe1L0',      // Replace with actual Cora Walk playlist
  run: '37i9dQZF1DX2RxBh64BHjQ',
  breathwork: '37i9dQZF1DWZqd5JICZI0u',   // Cora Breathe — slow ambient
  yoga: '37i9dQZF1DWZqd5JICZI0u',
  music: '37i9dQZF1DX4sWSpwq3LiO',       // Cora Calm
  meditation: '37i9dQZF1DWZqd5JICZI0u',
  dance: '37i9dQZF1DX0BF4ezvoh3',
  default: '37i9dQZF1DX4sWSpwq3LiO',     // Cora Calm as fallback
};

// ─── AUTH ────────────────────────────────────────────────────────────────────

export async function connectSpotify() {
  const discovery = {
    authorizationEndpoint: 'https://accounts.spotify.com/authorize',
    tokenEndpoint: 'https://accounts.spotify.com/api/token',
  };

  const request = new AuthSession.AuthRequest({
    clientId: CLIENT_ID,
    scopes: SCOPES.split(' '),
    redirectUri: REDIRECT_URI,
    responseType: AuthSession.ResponseType.Token,
    usePKCE: false,
  });

  const result = await request.promptAsync(discovery);

  if (result.type === 'success') {
    const { access_token, expires_in } = result.params;
    await AsyncStorage.setItem('cora_spotify_token', access_token);
    await AsyncStorage.setItem('cora_spotify_expiry', String(Date.now() + expires_in * 1000));
    return { success: true, token: access_token };
  }

  return { success: false, error: result.type };
}

async function getSpotifyToken() {
  const token = await AsyncStorage.getItem('cora_spotify_token');
  const expiry = await AsyncStorage.getItem('cora_spotify_expiry');
  if (!token || !expiry) return null;
  if (Date.now() > parseInt(expiry)) return null; // expired — would refresh in production
  return token;
}

// ─── PLAYBACK ────────────────────────────────────────────────────────────────

/**
 * Start playing a Cora playlist on the user's active Spotify device.
 * Falls back gracefully if no device is active.
 */
export async function startSpotifyPlayback(playlistId) {
  const token = await getSpotifyToken();
  if (!token) return { success: false, reason: 'not_connected' };

  try {
    await axios.put(
      'https://api.spotify.com/v1/me/player/play',
      { context_uri: `spotify:playlist:${playlistId}` },
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return { success: true };
  } catch (e) {
    if (e.response?.status === 404) {
      // No active device — open Spotify app
      return { success: false, reason: 'no_device', openApp: true };
    }
    return { success: false, reason: e.message };
  }
}

/**
 * Get the playlist ID for a given intervention type.
 * Falls back to default (Cora Calm) if no specific playlist.
 */
export function getPlaylistForActivity(activityType) {
  return CORA_PLAYLISTS[activityType] ?? CORA_PLAYLISTS.default;
}

/**
 * Check if Spotify is connected.
 */
export async function isSpotifyConnected() {
  const token = await getSpotifyToken();
  return !!token;
}
