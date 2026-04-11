import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const INTEGRATIONS = [
  {
    id: 'calendar', label: 'Google Calendar', icon: '📅',
    desc: 'So Cora only nudges when you\'re actually free',
    color: '#4285F4',
  },
  {
    id: 'spotify', label: 'Spotify', icon: '🎵',
    desc: 'Auto-play curated playlists during interventions',
    color: '#1DB954',
  },
  {
    id: 'health', label: 'Apple Health', icon: '❤️',
    desc: 'Steps, sleep, and HRV for smarter personalization',
    color: '#FF3B30',
  },
];

export default function Step4_IntegrationSetup({ navigation, route }) {
  const [connected, setConnected] = useState(new Set());
  const prevData = route?.params?.data ?? {};

  function toggleIntegration(id) {
    const next = new Set(connected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setConnected(next);
  }

  function handleNext() {
    navigation.navigate('Step5', {
      data: {
        ...prevData,
        spotifyConnected: connected.has('spotify'),
        calendarConnected: connected.has('calendar'),
        healthConnected: connected.has('health'),
      }
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progress}>
          {[1,2,3,4,5].map(i => (
            <View key={i} style={[styles.dot, i <= 4 ? styles.dotActive : styles.dotInactive]} />
          ))}
        </View>

        <Text style={styles.stepLabel}>STEP 4 OF 5</Text>
        <Text style={styles.title}>Connect your tools</Text>
        <Text style={styles.subtitle}>
          Optional — these make Cora smarter, but you can skip for now.
        </Text>

        {INTEGRATIONS.map(item => {
          const isConnected = connected.has(item.id);
          return (
            <TouchableOpacity
              key={item.id}
              style={[styles.integrationCard, isConnected && styles.integrationConnected]}
              onPress={() => toggleIntegration(item.id)}
              activeOpacity={0.75}
            >
              <Text style={styles.integrationIcon}>{item.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.integrationLabel}>{item.label}</Text>
                <Text style={styles.integrationDesc}>{item.desc}</Text>
              </View>
              <View style={[styles.connectBadge, isConnected && { backgroundColor: '#1D9E75' }]}>
                <Text style={styles.connectBadgeText}>
                  {isConnected ? '✓' : 'Connect'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}

        <View style={styles.privacyNote}>
          <Text style={styles.privacyText}>
            🔒 Cora only reads data — never writes. All health data is stored as FHIR R4 in your personal IRIS instance.
          </Text>
        </View>

        <TouchableOpacity onPress={handleNext} activeOpacity={0.85}>
          <LinearGradient
            colors={['#C4956A', '#8B6B4A']}
            style={styles.nextBtnGradient}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            <Text style={styles.nextBtnText}>
              {connected.size > 0 ? 'Continue →' : 'Skip for now →'}
            </Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1, paddingHorizontal: 24 },
  progress: { flexDirection: 'row', gap: 6, paddingTop: 20, paddingBottom: 8 },
  dot: { width: 24, height: 4, borderRadius: 2 },
  dotActive: { backgroundColor: '#C4956A' },
  dotInactive: { backgroundColor: '#E0DED6' },
  stepLabel: { fontSize: 11, color: '#888780', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5, marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#5F5E5A', lineHeight: 22, marginBottom: 24 },
  integrationCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#fff', borderRadius: 16, padding: 18, marginBottom: 12,
    borderWidth: 2, borderColor: '#E0DED6',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  integrationConnected: { borderColor: '#1D9E75', backgroundColor: '#F0FFF8' },
  integrationIcon: { fontSize: 28 },
  integrationLabel: { fontSize: 15, fontWeight: '600', color: '#2C2C2A' },
  integrationDesc: { fontSize: 12, color: '#888780', marginTop: 3, lineHeight: 18 },
  connectBadge: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
    backgroundColor: '#F3F1EC',
  },
  connectBadgeText: { fontSize: 12, fontWeight: '600', color: '#fff' },
  privacyNote: {
    backgroundColor: '#EEEDFE', borderRadius: 12, padding: 14, marginTop: 8, marginBottom: 24,
  },
  privacyText: { fontSize: 12, color: '#3C3489', lineHeight: 18 },
  nextBtnGradient: { borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  nextBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
