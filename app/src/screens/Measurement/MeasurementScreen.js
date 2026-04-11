import React, { useState, useRef, useContext, useEffect } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  Animated, SafeAreaView, Platform, ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';
import SensorSimulator from '../../sensors/SensorSimulator';
import { postReading } from '../../services/fhir';
import { generateNudge } from '../../services/nudgeEngine';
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

export default function MeasurementScreen({ navigation, route }) {
  const { user, latestReading, addReading, setActiveNudge } = useContext(UserContext);
  const [state, setState] = useState(STATE.IDLE);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [localNudge, setLocalNudge] = useState(null);
  const [isPostIntervention, setIsPostIntervention] = useState(false);
  const [preCortisolValue, setPreCortisolValue] = useState(null);

  useEffect(() => {
    if (route?.params?.fromBreathing) {
      setIsPostIntervention(true);
      setPreCortisolValue(route.params.preCortisol ?? 18.2);
      setState(STATE.IDLE);
      setResult(null);
      setLocalNudge(null);
      navigation.setParams({ fromBreathing: undefined, preCortisol: undefined });
    }
  }, [route?.params?.fromBreathing]);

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
      isPostIntervention: isPostIntervention,
      preCortisol: isPostIntervention ? preCortisolValue : null,
    });

    if (isPostIntervention && preCortisolValue) {
      const reduction = 0.08 + Math.random() * 0.10;
      reading.value = +(preCortisolValue * (1 - reduction)).toFixed(1);
      setIsPostIntervention(false);
      setPreCortisolValue(null);
    } else if (user?.id === 'demo-patient-001') {
      reading.value = 18.2;
    }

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
        const nudge = await generateNudge(reading.value);
        setLocalNudge(nudge);
      } catch (e) {
        console.warn('Nudge generation failed:', e);
      }
    }
  }

  function handleTakeAnother() {
    setResult(null);
    setLocalNudge(null);
    setState(STATE.IDLE);
  }

  async function handleAcceptNudge() {
    if (!localNudge) return;
    navigation.navigate('BreathingExercise', {
      preCortisol: result?.value ?? 18.2,
      nudgeType: localNudge.type,
    });
  }

  async function handleAlternateNudge() {
    if (!localNudge || !result) return;
    try {
      const alt = await generateNudge(result.value, localNudge.type);
      setLocalNudge(alt);
    } catch (e) {
      console.warn('Alternate nudge failed:', e);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Measure Cortisol</Text>
        <Text style={styles.subtitle}>Salivary cortisol -- USB-C biosensor</Text>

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
              localNudge={localNudge}
              onTakeAnother={handleTakeAnother}
              onAcceptNudge={handleAcceptNudge}
              onAlternateNudge={handleAlternateNudge}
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
                Hardware simulated for demo -- AI coaching fully functional
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function IdleState({ onMeasure }) {
  return (
    <View style={styles.idleContainer}>
      <View style={styles.sensorOuter}>
        <View style={styles.sensorInner}>
          <Text style={styles.sensorIcon}>C</Text>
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
        <Text style={styles.checkingText}>...</Text>
      </View>
      <Text style={styles.statusTitle}>Checking strip integrity</Text>
      <Text style={styles.statusSub}>Running impedance baseline check</Text>
    </View>
  );
}

function CompleteState({ result, personalMean, latestReading, localNudge, onTakeAnother, onAcceptNudge, onAlternateNudge }) {
  const isElevated = result.value > personalMean * 1.15;
  const isHigh = result.value > personalMean * 1.3;
  const statusColor = isHigh ? COLORS.elevated : isElevated ? COLORS.warning : COLORS.success;
  const statusText = isHigh ? 'Elevated' : isElevated ? 'Slightly above baseline' : 'Within your range';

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

      <Text style={styles.resultTime}>
        {new Date(result.timestamp).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
        {' -- '}Quality: {result.quality}
      </Text>

      {localNudge && (
        <View style={styles.nudgeCard}>
          <Text style={styles.nudgeLabel}>RECOMMENDED FOR YOU</Text>
          <Text style={styles.nudgeName}>{localNudge.name}</Text>
          <Text style={styles.nudgeDuration}>{localNudge.duration} minutes</Text>
          <Text style={styles.nudgeRationale}>{localNudge.rationale}</Text>
          <View style={styles.nudgeMetaRow}>
            <View style={styles.nudgeMetaItem}>
              <Text style={styles.nudgeMetaValue}>{Math.round(localNudge.confidence * 100)}%</Text>
              <Text style={styles.nudgeMetaLabel}>confidence</Text>
            </View>
            <View style={styles.nudgeMetaDivider} />
            <View style={styles.nudgeMetaItem}>
              <Text style={styles.nudgeMetaValue}>{localNudge.similarUsers}</Text>
              <Text style={styles.nudgeMetaLabel}>similar users</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.acceptBtn} onPress={onAcceptNudge} activeOpacity={0.85}>
            <LinearGradient
              colors={[COLORS.plum, '#4A3A4C']}
              style={styles.acceptBtnGradient}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            >
              <Text style={styles.acceptBtnText}>Accept</Text>
            </LinearGradient>
          </TouchableOpacity>
          <TouchableOpacity style={styles.altBtn} onPress={onAlternateNudge}>
            <Text style={styles.altBtnText}>Show me something else</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.resultActions}>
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
      <View style={styles.errorBadge}>
        <Text style={styles.errorBadgeText}>!</Text>
      </View>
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
  scrollContainer: { flex: 1 },
  scrollContent: { paddingHorizontal: SPACING.xxl, paddingTop: SPACING.lg, paddingBottom: 40 },
  title: { ...TYPOGRAPHY.h1 },
  subtitle: { ...TYPOGRAPHY.bodySmall, marginTop: 4, marginBottom: SPACING.xxl },
  sensorArea: { justifyContent: 'center', alignItems: 'center', minHeight: 320 },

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
  sensorIcon: {
    fontSize: 36, fontWeight: '700', color: COLORS.plum,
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
  checkingText: { fontSize: 24, color: COLORS.plum, fontWeight: '700' },
  statusTitle: { ...TYPOGRAPHY.h3, textAlign: 'center' },
  statusSub: { ...TYPOGRAPHY.bodySmall, marginTop: 6, textAlign: 'center' },

  errorBadge: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: '#FDE8EA', borderWidth: 2, borderColor: COLORS.elevated,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  errorBadgeText: { fontSize: 24, fontWeight: '700', color: COLORS.elevated },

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
  resultTime: { ...TYPOGRAPHY.caption, marginBottom: SPACING.lg },
  resultActions: { width: '100%', gap: 10, marginTop: SPACING.sm },

  nudgeCard: {
    width: '100%',
    backgroundColor: '#F0F4FF',
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: '#DDE6FF',
    padding: SPACING.xxl,
    marginBottom: SPACING.lg,
    ...SHADOWS.card,
  },
  nudgeLabel: {
    fontSize: 10, fontWeight: '700', letterSpacing: 1.5,
    color: COLORS.info, marginBottom: SPACING.sm,
  },
  nudgeName: {
    fontSize: 20, fontWeight: '700', color: COLORS.graphite,
    marginBottom: 2,
  },
  nudgeDuration: {
    fontSize: 14, color: COLORS.coolGray, marginBottom: SPACING.md,
  },
  nudgeRationale: {
    fontSize: 14, color: '#3A4A6B', lineHeight: 22, marginBottom: SPACING.lg,
  },
  nudgeMetaRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#E4EBFF', borderRadius: RADII.md,
    paddingVertical: SPACING.md, paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  nudgeMetaItem: { flex: 1, alignItems: 'center' },
  nudgeMetaValue: { fontSize: 20, fontWeight: '700', color: COLORS.plum },
  nudgeMetaLabel: { fontSize: 11, color: COLORS.info, marginTop: 2 },
  nudgeMetaDivider: { width: 1, height: 28, backgroundColor: '#C4D4FF' },
  acceptBtn: { borderRadius: RADII.pill, overflow: 'hidden', marginBottom: 8 },
  acceptBtnGradient: { paddingVertical: 16, alignItems: 'center' },
  acceptBtnText: { color: COLORS.textOnDark, fontSize: 16, fontWeight: '600' },
  altBtn: { paddingVertical: 12, alignItems: 'center' },
  altBtnText: { color: COLORS.info, fontSize: 14, fontWeight: '500' },

  againBtn: {
    backgroundColor: COLORS.lavenderMist, borderRadius: RADII.pill,
    paddingVertical: 14, alignItems: 'center', width: '100%',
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
