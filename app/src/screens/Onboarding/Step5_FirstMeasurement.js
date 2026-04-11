import React, { useState, useContext, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, Animated
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';
import SensorSimulator from '../../sensors/SensorSimulator';

export default function Step5_FirstMeasurement({ route }) {
  const { completeOnboarding, addReading } = useContext(UserContext);
  const [phase, setPhase] = useState('intro');
  const [result, setResult] = useState(null);
  const prevData = route?.params?.data ?? {};

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  async function handleMeasure() {
    setPhase('scanning');

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    ).start();
    Animated.timing(progressAnim, {
      toValue: 1, duration: 3000, useNativeDriver: false,
    }).start();

    await new Promise(r => setTimeout(r, 3000));
    pulseAnim.stopAnimation();

    const reading = SensorSimulator.simulate({
      userId: 'demo-patient-001',
      baselineMean: 13.8,
      timeOfDay: new Date().getHours(),
    });

    reading.value = 18.2;

    setResult(reading);
    setPhase('done');
  }

  async function handleFinish() {
    const userData = {
      id: 'demo-patient-001',
      firstName: 'Priya',
      lastName: 'Demo',
      age: 28,
      diagnosis: 'PCOS',
      baselineMean: result?.value ?? 13.8,
      favoriteActivities: prevData.favoriteActivities ?? ['walk', 'breathwork'],
      chronotype: prevData.chronotype ?? 'morning',
      environment: prevData.environment ?? 'outdoor',
      spotifyConnected: prevData.spotifyConnected ?? false,
      calendarConnected: prevData.calendarConnected ?? false,
    };

    if (result) {
      await addReading({
        type: 'cortisol',
        value: result.value,
        timestamp: result.timestamp,
        quality: result.quality,
      });
    }

    await completeOnboarding(userData);
  }

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1], outputRange: ['0%', '100%'],
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.progress}>
          {[1,2,3,4,5].map(i => (
            <View key={i} style={[styles.dot, styles.dotActive]} />
          ))}
        </View>

        <Text style={styles.stepLabel}>STEP 5 OF 5</Text>
        <Text style={styles.title}>Your first reading</Text>
        <Text style={styles.subtitle}>
          {phase === 'intro' && 'Let\'s establish your cortisol baseline. This takes about 3 seconds in demo mode.'}
          {phase === 'scanning' && 'Reading your cortisol...'}
          {phase === 'done' && 'Your baseline is set.'}
        </Text>

        <View style={styles.sensorArea}>
          {phase === 'intro' && (
            <View style={styles.sensorGraphic}>
              <View style={styles.sensorOuter}>
                <View style={styles.sensorInner}>
                  <Text style={styles.sensorIcon}>C</Text>
                </View>
              </View>
            </View>
          )}
          {phase === 'scanning' && (
            <Animated.View style={[styles.sensorOuter, styles.scanning, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.sensorInner}>
                <Text style={styles.scanningText}>...</Text>
              </View>
            </Animated.View>
          )}
          {phase === 'done' && result && (
            <View style={styles.resultCircle}>
              <Text style={styles.resultValue}>{result.value.toFixed(1)}</Text>
              <Text style={styles.resultUnit}>ng/mL</Text>
              <Text style={styles.resultQuality}>{result.quality}</Text>
            </View>
          )}
        </View>

        {phase === 'scanning' && (
          <View style={styles.progressBar}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>
        )}

        {phase === 'done' && (
          <View style={styles.baselineNote}>
            <Text style={styles.baselineNoteText}>
              This is your starting point. Cora will learn your personal pattern over the coming days.
            </Text>
          </View>
        )}

        <View style={{ flex: 1 }} />

        {phase === 'intro' && (
          <TouchableOpacity onPress={handleMeasure} activeOpacity={0.85}>
            <LinearGradient
              colors={['#C4956A', '#8B6B4A']}
              style={styles.btnGradient}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            >
              <Text style={styles.btnText}>Take First Reading</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
        {phase === 'done' && (
          <TouchableOpacity onPress={handleFinish} activeOpacity={0.85}>
            <LinearGradient
              colors={['#1D9E75', '#0D7A58']}
              style={styles.btnGradient}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            >
              <Text style={styles.btnText}>Start using Cora</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        <View style={styles.simNote}>
          <Text style={styles.simNoteText}>
            Hardware simulated for demo -- AI system fully functional
          </Text>
        </View>

        <View style={{ height: 16 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  container: { flex: 1, paddingHorizontal: 24 },
  progress: { flexDirection: 'row', gap: 6, paddingTop: 20, paddingBottom: 8 },
  dot: { width: 24, height: 4, borderRadius: 2 },
  dotActive: { backgroundColor: '#C4956A' },
  stepLabel: { fontSize: 11, color: '#888780', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5, marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#5F5E5A', lineHeight: 22, marginBottom: 24 },
  sensorArea: { alignItems: 'center', justifyContent: 'center', minHeight: 200, marginVertical: 20 },
  sensorGraphic: { alignItems: 'center' },
  sensorOuter: {
    width: 140, height: 140, borderRadius: 70,
    backgroundColor: '#F3F1EC', borderWidth: 2, borderColor: '#E0DED6',
    justifyContent: 'center', alignItems: 'center',
  },
  scanning: { borderColor: '#C4956A', backgroundColor: '#FFF5EB' },
  sensorInner: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
  },
  sensorIcon: { fontSize: 36, fontWeight: '700', color: '#8B6B4A' },
  scanningText: { fontSize: 28, fontWeight: '700', color: '#C4956A' },
  resultCircle: {
    width: 160, height: 160, borderRadius: 80, borderWidth: 4, borderColor: '#1D9E75',
    justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 16, elevation: 4,
  },
  resultValue: { fontSize: 42, fontWeight: '800', color: '#1D9E75' },
  resultUnit: { fontSize: 14, color: '#888780' },
  resultQuality: { fontSize: 11, color: '#1D9E75', fontWeight: '600', marginTop: 4 },
  progressBar: {
    width: '60%', height: 4, backgroundColor: '#E0DED6',
    borderRadius: 2, overflow: 'hidden', alignSelf: 'center',
  },
  progressFill: { height: 4, backgroundColor: '#C4956A', borderRadius: 2 },
  baselineNote: {
    backgroundColor: '#E1F5EE', borderRadius: 12, padding: 14, marginTop: 20,
  },
  baselineNoteText: { fontSize: 13, color: '#0D7A58', textAlign: 'center', lineHeight: 20 },
  btnGradient: { borderRadius: 16, paddingVertical: 18, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  simNote: {
    backgroundColor: '#EEEDFE', borderRadius: 10, padding: 12, marginTop: 16,
  },
  simNoteText: { fontSize: 12, color: '#3C3489', textAlign: 'center' },
});
