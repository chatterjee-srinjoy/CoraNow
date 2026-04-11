import React, { useContext } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, Dimensions
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';

const { width } = Dimensions.get('window');

export default function WelcomeScreen({ navigation }) {
  const { completeOnboarding } = useContext(UserContext);

  function handleGetStarted() {
    navigation.navigate('Step1');
  }

  async function handleSkipToDemo() {
    await completeOnboarding(
      {
        id: 'demo-patient-001',
        firstName: 'Priya',
        lastName: 'Demo',
        age: 28,
        diagnosis: 'PCOS',
        baselineMean: 13.8,
        favoriteActivities: ['walk', 'breathwork'],
        chronotype: 'morning',
        spotifyConnected: false,
        calendarConnected: false,
      },
      {
        activities: ['walk', 'breathwork'],
        chronotype: 'morning',
        sleepQuality: 'okay',
        stressLevel: 'Moderate',
      }
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.heroArea}>
          <View style={styles.logoContainer}>
            <Text style={styles.logoText}>C</Text>
          </View>
          <Text style={styles.title}>Cora</Text>
          <Text style={styles.tagline}>
            Understand your stress.{'\n'}Change your biology.
          </Text>
          <Text style={styles.description}>
            Cora measures your cortisol, finds what worked for women like you,
            and proves it worked — in real time.
          </Text>
        </View>

        <View style={styles.features}>
          {[
            { label: 'Measure', text: 'Measure cortisol with a biosensor' },
            { label: 'Understand', text: 'AI-personalized interventions' },
            { label: 'Prove', text: 'See the proof in your biology' },
          ].map((f, i) => (
            <View key={i} style={styles.featureRow}>
              <View style={styles.featureBadge}>
                <Text style={styles.featureBadgeText}>{i + 1}</Text>
              </View>
              <Text style={styles.featureText}>{f.text}</Text>
            </View>
          ))}
        </View>

        <View style={styles.ctas}>
          <TouchableOpacity onPress={handleGetStarted} activeOpacity={0.85}>
            <LinearGradient
              colors={['#C4956A', '#8B6B4A']}
              style={styles.primaryBtn}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            >
              <Text style={styles.primaryBtnText}>Get Started</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity style={styles.demoBtn} onPress={handleSkipToDemo}>
            <Text style={styles.demoBtnText}>Skip to Demo</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  container: { flex: 1, paddingHorizontal: 28, justifyContent: 'space-between', paddingBottom: 32 },
  heroArea: { alignItems: 'center', paddingTop: 60 },
  logoContainer: {
    width: 80, height: 80, borderRadius: 24,
    backgroundColor: '#FFF5EB', justifyContent: 'center', alignItems: 'center',
    marginBottom: 20, borderWidth: 2, borderColor: '#C4956A',
  },
  logoText: { fontSize: 36, fontWeight: '800', color: '#8B6B4A' },
  title: { fontSize: 44, fontWeight: '800', color: '#2C2C2A', letterSpacing: -1 },
  tagline: {
    fontSize: 20, fontWeight: '600', color: '#8B6B4A',
    textAlign: 'center', marginTop: 8, lineHeight: 28,
  },
  description: {
    fontSize: 15, color: '#888780', textAlign: 'center',
    marginTop: 16, lineHeight: 24, maxWidth: 300,
  },
  features: { gap: 14, paddingHorizontal: 8 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  featureBadge: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: '#FFF5EB', justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: '#E0DED6',
  },
  featureBadgeText: { fontSize: 13, fontWeight: '700', color: '#8B6B4A' },
  featureText: { fontSize: 16, color: '#2C2C2A', fontWeight: '500' },
  ctas: { gap: 12 },
  primaryBtn: { borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  demoBtn: { paddingVertical: 14, alignItems: 'center' },
  demoBtnText: { color: '#8B6B4A', fontSize: 15, fontWeight: '600' },
});
