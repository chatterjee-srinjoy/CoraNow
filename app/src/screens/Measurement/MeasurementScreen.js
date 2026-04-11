import React, { useState, useRef, useContext } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Animated, SafeAreaView, Alert
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Platform } from 'react-native';

const Haptics = {
  async impactAsync() {
    if (Platform.OS !== 'web') {
      const mod = await import('expo-haptics');
      return mod.impactAsync(mod.ImpactFeedbackStyle.Light);
    }
  },
  async notificationAsync() {
    if (Platform.OS !== 'web') {
      const mod = await import('expo-haptics');
      return mod.notificationAsync(mod.NotificationFeedbackType.Success);
    }
  },
};
import { UserContext } from '../../context/UserContext';
import SensorSimulator from '../../sensors/SensorSimulator';
import { postReading, getNudge } from '../../services/fhir';
import dayjs from 'dayjs';

// States
const STATE = {
  IDLE: 'IDLE',
  CHECKING: 'CHECKING',
  SCANNING: 'SCANNING',
  COMPLETE: 'COMPLETE',
  ERROR: 'ERROR',
};

export default function MeasurementScreen({ navigation }) {
  const { user, latestReading, addReading, setActiveNudge } = useContext(UserContext);
  const [state, setState] = useState(STATE.IDLE);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const scanProgress = useRef(new Animated.Value(0)).current;
  const progressInterval = useRef(null);

  async function handleMeasure() {
    setState(STATE.CHECKING);
    await Haptics.impactAsync();

    // Step 1: Run impedance baseline check (simulated)
    await new Promise(r => setTimeout(r, 800));
    const baselineCheck = SensorSimulator.runBaselineCheck();
    if (!baselineCheck.passed) {
      setState(STATE.ERROR);
      setErrorMsg(baselineCheck.reason);
      return;
    }

    // Step 2: Scanning animation (simulate 3-min in 3s for demo)
    setState(STATE.SCANNING);
    startPulse();
    animateScanProgress();
    await new Promise(r => setTimeout(r, 3000));

    // Step 3: Get simulated reading
    const reading = SensorSimulator.simulate({
      userId: user?.id,
      baselineMean: user?.baselineMean ?? 12.5,
      timeOfDay: dayjs().hour(),
      isPostIntervention: !!latestReading?.activeInterventionId,
      preCortisol: latestReading?.activeInterventionId ? latestReading.value : null,
    });

    stopPulse();
    await Haptics.notificationAsync();

    // Step 4: Store as FHIR Observation
    const stored = await postReading({
      userId: user?.id ?? 'demo-patient-001',
      value: reading.value,
      timestamp: reading.timestamp,
      quality: reading.quality,
    });

    await addReading({
      type: 'cortisol',
      value: reading.value,
      timestamp: reading.timestamp,
      quality: reading.quality,
      fhirId: stored?.id,
    });

    setResult(reading);
    setState(STATE.COMPLETE);

    const personalMean = user?.baselineMean ?? 12.5;
    if (reading.value > personalMean * 1.1) {
      try {
        const nudge = await getNudge({
          userId: user?.id ?? 'demo-patient-001',
          reading: { value: reading.value, timestamp: reading.timestamp },
          calendarFreeSlots: [
            { start: '10:00', end: '11:00', durationMinutes: 60, label: 'Free 10:00-11:00 AM' },
            { start: '15:00', end: '16:00', durationMinutes: 60, label: 'Free 3:00-4:00 PM' },
          ],
          currentWeather: { condition: 'sunny', temp_f: 68 },
        });
        setActiveNudge(nudge);
        setTimeout(() => navigation.navigate('Nudge'), 2000);
      } catch (e) {
        console.warn('Nudge fetch failed:', e);
      }
    }
  }

  function startPulse() {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 700, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 700, useNativeDriver: true }),
      ])
    ).start();
  }

  function stopPulse() {
    pulseAnim.stopAnimation();
    pulseAnim.setValue(1);
  }

  function animateScanProgress() {
    Animated.timing(scanProgress, {
      toValue: 1, duration: 3000, useNativeDriver: false,
    }).start();
  }

  function handleTakeAnother() {
    setResult(null);
    setState(STATE.IDLE);
    scanProgress.setValue(0);
  }

  function handleViewNudge() {
    navigation.navigate('Nudge');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <Text style={styles.title}>Measure Cortisol</Text>
        <Text style={styles.subtitle}>Salivary cortisol · USB-C biosensor</Text>

        {/* Main sensor visual */}
        <View style={styles.sensorArea}>
          {state === STATE.IDLE && <IdleState onMeasure={handleMeasure} />}
          {state === STATE.CHECKING && <CheckingState />}
          {state === STATE.SCANNING && (
            <ScanningState pulseAnim={pulseAnim} scanProgress={scanProgress} />
          )}
          {state === STATE.COMPLETE && result && (
            <CompleteState
              result={result}
              personalMean={user?.baselineMean ?? 12.5}
              latestReading={latestReading}
              hasNudge={!!setActiveNudge}
              onTakeAnother={handleTakeAnother}
              onViewNudge={handleViewNudge}
            />
          )}
          {state === STATE.ERROR && (
            <ErrorState
              message={errorMsg}
              onRetry={() => { setState(STATE.IDLE); setErrorMsg(''); }}
            />
          )}
        </View>

        {/* Instructions */}
        {state === STATE.IDLE && (
          <View style={styles.instructions}>
            <Text style={styles.instructionTitle}>Before measuring:</Text>
            {[
              'No food or drink for 30 minutes',
              'Apply saliva sample to the test strip',
              'Insert strip into the Cora sensor',
              'Plug the USB-C connector into your phone',
            ].map((step, i) => (
              <View key={i} style={styles.instructionRow}>
                <Text style={styles.instructionNumber}>{i + 1}</Text>
                <Text style={styles.instructionText}>{step}</Text>
              </View>
            ))}
            <View style={styles.simulationNote}>
              <Text style={styles.simulationNoteText}>
                🔬 Hardware simulated for demo — AI coaching fully functional
              </Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

// Sub-components

function IdleState({ onMeasure }) {
  return (
    <View style={styles.idleContainer}>
      <View style={styles.sensorGraphic}>
        <View style={styles.sensorOuter}>
          <View style={styles.sensorInner}>
            <Text style={styles.sensorIcon}>⚗</Text>
          </View>
        </View>
      </View>
      <TouchableOpacity style={styles.measureBtn} onPress={onMeasure} activeOpacity={0.85}>
        <LinearGradient
          colors={['#C4956A', '#8B6B4A']}
          style={styles.measureBtnGradient}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        >
          <Text style={styles.measureBtnText}>Start Measurement</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

function CheckingState() {
  return (
    <View style={styles.statusContainer}>
      <Text style={styles.statusIcon}>🔍</Text>
      <Text style={styles.statusTitle}>Checking strip integrity...</Text>
      <Text style={styles.statusSub}>Running impedance baseline check</Text>
    </View>
  );
}

function ScanningState({ pulseAnim, scanProgress }) {
  const progressWidth = scanProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.statusContainer}>
      <Animated.View style={[styles.pulseRing, { transform: [{ scale: pulseAnim }] }]}>
        <View style={styles.pulseCore}>
          <Text style={styles.statusIcon}>⚗</Text>
        </View>
      </Animated.View>
      <Text style={styles.statusTitle}>Reading your cortisol...</Text>
      <Text style={styles.statusSub}>Electrochemical impedance spectroscopy</Text>
      <View style={styles.progressBar}>
        <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
      </View>
    </View>
  );
}

function CompleteState({ result, personalMean, latestReading, hasNudge, onTakeAnother, onViewNudge }) {
  const isElevated = result.value > personalMean * 1.15;
  const isHigh = result.value > personalMean * 1.3;
  const statusColor = isHigh ? '#E24B4A' : isElevated ? '#C4956A' : '#1D9E75';
  const statusText = isHigh ? 'Elevated' : isElevated ? 'Slightly above your range' : 'Within your range';

  // If this is a post-intervention reading, show delta
  const preValue = latestReading?.activeInterventionId ? latestReading.preValue : null;
  const delta = preValue ? ((result.value - preValue) / preValue * 100).toFixed(1) : null;

  return (
    <View style={styles.resultContainer}>
      <View style={[styles.resultCircle, { borderColor: statusColor }]}>
        <Text style={[styles.resultValue, { color: statusColor }]}>{result.value.toFixed(1)}</Text>
        <Text style={styles.resultUnit}>ng/mL</Text>
      </View>
      <Text style={[styles.resultStatus, { color: statusColor }]}>{statusText}</Text>

      {delta && (
        <View style={[styles.deltaCard, { backgroundColor: parseFloat(delta) < 0 ? '#E1F5EE' : '#FCEBEB' }]}>
          <Text style={[styles.deltaValue, { color: parseFloat(delta) < 0 ? '#1D9E75' : '#E24B4A' }]}>
            {delta}%
          </Text>
          <Text style={styles.deltaLabel}>
            {parseFloat(delta) < 0 ? `↓ dropped from ${preValue?.toFixed(1)}` : `↑ from ${preValue?.toFixed(1)}`} ng/mL
          </Text>
        </View>
      )}

      <Text style={styles.resultTime}>
        Measured at {new Date(result.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        {' · '}Quality: {result.quality}
      </Text>

      <View style={styles.resultActions}>
        {isElevated && hasNudge && (
          <TouchableOpacity style={styles.nudgeBtn} onPress={onViewNudge} activeOpacity={0.85}>
            <Text style={styles.nudgeBtnText}>See Cora's Suggestion →</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={styles.againBtn} onPress={onTakeAnother} activeOpacity={0.85}>
          <Text style={styles.againBtnText}>Measure Again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <View style={styles.statusContainer}>
      <Text style={styles.statusIcon}>⚠️</Text>
      <Text style={[styles.statusTitle, { color: '#E24B4A' }]}>Strip check failed</Text>
      <Text style={styles.statusSub}>{message}</Text>
      <TouchableOpacity style={styles.againBtn} onPress={onRetry}>
        <Text style={styles.againBtnText}>Try with new strip</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  container: { flex: 1, paddingHorizontal: 24, paddingTop: 16 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: '#888780', marginTop: 4, marginBottom: 24 },
  sensorArea: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 320 },
  idleContainer: { alignItems: 'center', width: '100%' },
  sensorGraphic: { marginBottom: 40 },
  sensorOuter: {
    width: 140, height: 140, borderRadius: 70,
    backgroundColor: '#F3F1EC', borderWidth: 2, borderColor: '#E0DED6',
    justifyContent: 'center', alignItems: 'center',
  },
  sensorInner: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#FFF5EB', borderWidth: 2, borderColor: '#C4956A',
    justifyContent: 'center', alignItems: 'center',
  },
  sensorIcon: { fontSize: 40 },
  measureBtn: { borderRadius: 16, overflow: 'hidden', width: '100%' },
  measureBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  measureBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  statusContainer: { alignItems: 'center' },
  statusIcon: { fontSize: 48, marginBottom: 16 },
  statusTitle: { fontSize: 20, fontWeight: '600', color: '#2C2C2A', textAlign: 'center' },
  statusSub: { fontSize: 13, color: '#888780', marginTop: 6, textAlign: 'center' },
  pulseRing: {
    width: 140, height: 140, borderRadius: 70,
    backgroundColor: '#FFF5EB', borderWidth: 3, borderColor: '#C4956A',
    justifyContent: 'center', alignItems: 'center', marginBottom: 24,
  },
  pulseCore: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
  },
  progressBar: {
    width: 200, height: 4, backgroundColor: '#E0DED6',
    borderRadius: 2, overflow: 'hidden', marginTop: 20,
  },
  progressFill: { height: 4, backgroundColor: '#C4956A', borderRadius: 2 },
  resultContainer: { alignItems: 'center', width: '100%' },
  resultCircle: {
    width: 160, height: 160, borderRadius: 80, borderWidth: 4,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: '#fff', marginBottom: 16,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 16, elevation: 4,
  },
  resultValue: { fontSize: 48, fontWeight: '800' },
  resultUnit: { fontSize: 14, color: '#888780', fontWeight: '400' },
  resultStatus: { fontSize: 16, fontWeight: '600', marginBottom: 8 },
  deltaCard: {
    borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12,
    alignItems: 'center', marginBottom: 8,
  },
  deltaValue: { fontSize: 32, fontWeight: '800' },
  deltaLabel: { fontSize: 13, color: '#5F5E5A', marginTop: 2 },
  resultTime: { fontSize: 12, color: '#888780', marginBottom: 24 },
  resultActions: { width: '100%', gap: 10 },
  nudgeBtn: {
    backgroundColor: '#8B6B4A', borderRadius: 14,
    paddingVertical: 16, alignItems: 'center',
  },
  nudgeBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  againBtn: {
    backgroundColor: '#F3F1EC', borderRadius: 14,
    paddingVertical: 14, alignItems: 'center',
  },
  againBtnText: { color: '#2C2C2A', fontSize: 15, fontWeight: '500' },
  instructions: { paddingBottom: 32 },
  instructionTitle: { fontSize: 13, fontWeight: '600', color: '#888780', marginBottom: 10 },
  instructionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  instructionNumber: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: '#F3F1EC',
    textAlign: 'center', lineHeight: 24, fontSize: 12, fontWeight: '600',
    color: '#8B6B4A', marginRight: 12,
  },
  instructionText: { fontSize: 14, color: '#5F5E5A', flex: 1 },
  simulationNote: {
    backgroundColor: '#EEEDFE', borderRadius: 10, padding: 12, marginTop: 12,
  },
  simulationNoteText: { fontSize: 12, color: '#3C3489', textAlign: 'center' },
});
