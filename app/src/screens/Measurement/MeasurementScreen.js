import React, { useState, useRef, useContext } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Animated, SafeAreaView, Platform
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';
import SensorSimulator from '../../sensors/SensorSimulator';
import { postReading, getNudge } from '../../services/fhir';
import MeasurementState from '../../components/MeasurementState';
import { COLORS, TYPOGRAPHY, SPACING, RADII, SHADOWS } from '../../theme/theme';
import dayjs from 'dayjs';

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

  async function handleMeasure() {
    setState(STATE.CHECKING);
    await Haptics.impactAsync();

    await new Promise(r => setTimeout(r, 800));
    const baselineCheck = SensorSimulator.runBaselineCheck();
    if (!baselineCheck.passed) {
      setState(STATE.ERROR);
      setErrorMsg(baselineCheck.reason);
      return;
    }

    setState(STATE.SCANNING);
  }

  async function handleScanComplete() {
    const reading = SensorSimulator.simulate({
      userId: user?.id,
      baselineMean: user?.baselineMean ?? 12.5,
      timeOfDay: dayjs().hour(),
      isPostIntervention: !!latestReading?.activeInterventionId,
      preCortisol: latestReading?.activeInterventionId ? latestReading.value : null,
    });

    await Haptics.notificationAsync();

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

  function handleTakeAnother() {
    setResult(null);
    setState(STATE.IDLE);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <Text style={styles.title}>Measure Cortisol</Text>
        <Text style={styles.subtitle}>Salivary cortisol · USB-C biosensor</Text>

        <View style={styles.sensorArea}>
          {state === STATE.IDLE && <IdleState onMeasure={handleMeasure} />}

          {state === STATE.CHECKING && <CheckingState />}

          {state === STATE.SCANNING && (
            <MeasurementState
              durationMs={3000}
              onComplete={handleScanComplete}
              isActive={true}
            />
          )}

          {state === STATE.COMPLETE && result && (
            <CompleteState
              result={result}
              personalMean={user?.baselineMean ?? 12.5}
              latestReading={latestReading}
              onTakeAnother={handleTakeAnother}
              onViewNudge={() => navigation.navigate('Nudge')}
            />
          )}

          {state === STATE.ERROR && (
            <ErrorState
              message={errorMsg}
              onRetry={() => { setState(STATE.IDLE); setErrorMsg(''); }}
            />
          )}
        </View>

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
                <View style={styles.instructionBadge}>
                  <Text style={styles.instructionNumber}>{i + 1}</Text>
                </View>
                <Text style={styles.instructionText}>{step}</Text>
              </View>
            ))}
            <View style={styles.simNote}>
              <Text style={styles.simNoteText}>
                🔬 Hardware simulated for demo — AI coaching fully functional
              </Text>
            </View>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function IdleState({ onMeasure }) {
  return (
    <View style={styles.idleContainer}>
      <View style={styles.sensorOuter}>
        <View style={styles.sensorInner}>
          <Text style={{ fontSize: 40 }}>⚗</Text>
        </View>
      </View>
      <TouchableOpacity style={styles.measureBtn} onPress={onMeasure} activeOpacity={0.85}>
        <LinearGradient
          colors={[COLORS.plum, '#4A3A4C']}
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
      <View style={styles.checkingOrb}>
        <Text style={{ fontSize: 32 }}>🔬</Text>
      </View>
      <Text style={styles.statusTitle}>Checking strip integrity...</Text>
      <Text style={styles.statusSub}>Running impedance baseline check</Text>
    </View>
  );
}

function CompleteState({ result, personalMean, latestReading, onTakeAnother, onViewNudge }) {
  const isElevated = result.value > personalMean * 1.15;
  const isHigh = result.value > personalMean * 1.3;
  const statusColor = isHigh ? COLORS.elevated : isElevated ? COLORS.warning : COLORS.success;
  const statusText = isHigh ? 'Elevated' : isElevated ? 'Slightly above baseline' : 'Within your range';

  const preValue = latestReading?.activeInterventionId ? latestReading.preValue : null;
  const delta = preValue ? ((result.value - preValue) / preValue * 100).toFixed(1) : null;

  return (
    <View style={styles.resultContainer}>
      <View style={[styles.resultCircle, { borderColor: statusColor }]}>
        <Text style={[styles.resultValue, { color: statusColor }]}>{result.value.toFixed(1)}</Text>
        <Text style={styles.resultUnit}>ng/mL</Text>
      </View>
      <View style={[styles.statusChip, { backgroundColor: isElevated ? '#FDE8EA' : '#E5F6EF' }]}>
        <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
        <Text style={[styles.statusChipText, { color: statusColor }]}>{statusText}</Text>
      </View>

      {delta && (
        <View style={[styles.deltaCard, { backgroundColor: parseFloat(delta) < 0 ? '#E5F6EF' : '#FDE8EA' }]}>
          <Text style={[styles.deltaValue, { color: parseFloat(delta) < 0 ? COLORS.success : COLORS.elevated }]}>
            {delta}%
          </Text>
          <Text style={styles.deltaLabel}>
            {parseFloat(delta) < 0 ? `↓ from ${preValue?.toFixed(1)}` : `↑ from ${preValue?.toFixed(1)}`} ng/mL
          </Text>
        </View>
      )}

      <Text style={styles.resultTime}>
        {new Date(result.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        {' · '}Quality: {result.quality}
      </Text>

      <View style={styles.resultActions}>
        {isElevated && (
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
      <Text style={{ fontSize: 48, marginBottom: 16 }}>⚠️</Text>
      <Text style={[styles.statusTitle, { color: COLORS.elevated }]}>Strip check failed</Text>
      <Text style={styles.statusSub}>{message}</Text>
      <TouchableOpacity style={styles.againBtn} onPress={onRetry}>
        <Text style={styles.againBtnText}>Try with new strip</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: SPACING.xxl, paddingTop: SPACING.lg },
  title: { ...TYPOGRAPHY.h1 },
  subtitle: { ...TYPOGRAPHY.bodySmall, marginTop: 4, marginBottom: SPACING.xxl },
  sensorArea: { flex: 1, justifyContent: 'center', alignItems: 'center', minHeight: 320 },

  idleContainer: { alignItems: 'center', width: '100%' },
  sensorOuter: {
    width: 140, height: 140, borderRadius: 70,
    backgroundColor: COLORS.lavenderMist, borderWidth: 2, borderColor: COLORS.cardBorder,
    justifyContent: 'center', alignItems: 'center', marginBottom: 40,
    ...SHADOWS.card,
  },
  sensorInner: {
    width: 100, height: 100, borderRadius: 50,
    backgroundColor: COLORS.cardBg, borderWidth: 2, borderColor: COLORS.dustyRose,
    justifyContent: 'center', alignItems: 'center',
  },
  measureBtn: { borderRadius: RADII.pill, overflow: 'hidden', width: '100%' },
  measureBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  measureBtnText: { color: COLORS.textOnDark, fontSize: 17, fontWeight: '700' },

  statusContainer: { alignItems: 'center' },
  checkingOrb: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: COLORS.lavenderMist, borderWidth: 1.5, borderColor: COLORS.dustyRose,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20,
  },
  statusTitle: { ...TYPOGRAPHY.h3, textAlign: 'center' },
  statusSub: { ...TYPOGRAPHY.bodySmall, marginTop: 6, textAlign: 'center' },

  resultContainer: { alignItems: 'center', width: '100%' },
  resultCircle: {
    width: 160, height: 160, borderRadius: 80, borderWidth: 4,
    justifyContent: 'center', alignItems: 'center',
    backgroundColor: COLORS.cardBg, marginBottom: 16,
    ...SHADOWS.cardLifted,
  },
  resultValue: { fontSize: 48, fontWeight: '200', letterSpacing: -2 },
  resultUnit: { fontSize: 14, color: COLORS.coolGray },
  statusChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: RADII.pill, marginBottom: 8,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusChipText: { fontSize: 13, fontWeight: '600' },
  deltaCard: {
    borderRadius: RADII.md, paddingHorizontal: 20, paddingVertical: 12,
    alignItems: 'center', marginBottom: 8,
  },
  deltaValue: { fontSize: 32, fontWeight: '200', letterSpacing: -1 },
  deltaLabel: { ...TYPOGRAPHY.caption, marginTop: 2 },
  resultTime: { ...TYPOGRAPHY.caption, marginBottom: SPACING.xxl },
  resultActions: { width: '100%', gap: 10 },
  nudgeBtn: {
    backgroundColor: COLORS.plum, borderRadius: RADII.pill,
    paddingVertical: 16, alignItems: 'center',
  },
  nudgeBtnText: { color: COLORS.textOnDark, fontSize: 16, fontWeight: '600' },
  againBtn: {
    backgroundColor: COLORS.lavenderMist, borderRadius: RADII.pill,
    paddingVertical: 14, alignItems: 'center',
  },
  againBtnText: { color: COLORS.graphite, fontSize: 15, fontWeight: '500' },

  instructions: { paddingBottom: 32 },
  instructionTitle: { ...TYPOGRAPHY.label, marginBottom: SPACING.md },
  instructionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  instructionBadge: {
    width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.lavenderMist,
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  instructionNumber: { fontSize: 12, fontWeight: '600', color: COLORS.plum },
  instructionText: { ...TYPOGRAPHY.body, flex: 1, color: COLORS.graphite },
  simNote: {
    backgroundColor: COLORS.lavenderMist, borderRadius: RADII.sm, padding: 12, marginTop: 12,
  },
  simNoteText: { fontSize: 12, color: COLORS.plum, textAlign: 'center' },
});
