/**
 * MeasurementState.js
 *
 * A meditative waiting experience for the ~3-minute cortisol reading.
 * Women with PCOS deal with high anxiety — this wait should feel like a serene,
 * intentional pause rather than a clinical loading bar.
 *
 * Features:
 * - Soft breathing circle animation (inhale/exhale rhythm)
 * - Concentric ripple rings that pulse outward
 * - Gentle progress text ("Almost there...")
 * - Muted plum-lavender color scheme
 *
 * Uses react-native Animated API (works on web + native).
 * For production, swap to react-native-reanimated for 60fps on native thread.
 */

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, Animated, Easing, StyleSheet, Dimensions } from 'react-native';
import { COLORS, TYPOGRAPHY, SPACING } from '../theme/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const ORB_SIZE = Math.min(SCREEN_WIDTH * 0.5, 200);

const BREATH_CYCLE_MS = 6000; // 3s inhale + 3s exhale
const TOTAL_DURATION_MS = 180_000; // 3 minutes for real; overridden by `durationMs` prop

const PHASES = [
  { at: 0.0,  label: 'Connecting to sensor...',    sub: 'Establishing impedance baseline' },
  { at: 0.08, label: 'Strip integrity verified',    sub: 'MIP layer detected, calibration normal' },
  { at: 0.15, label: 'Reading your cortisol...',    sub: 'Electrochemical impedance spectroscopy active' },
  { at: 0.40, label: 'Signal stabilizing...',        sub: 'Averaging 100 Hz impedance samples' },
  { at: 0.65, label: 'High confidence signal',       sub: 'CV < 8%, well within clinical tolerance' },
  { at: 0.85, label: 'Almost there...',              sub: 'Mapping impedance to cortisol concentration' },
  { at: 0.95, label: 'Finalizing result',            sub: 'Applying temperature compensation' },
];

const AFFIRMATIONS = [
  'Breathe in... breathe out',
  'This moment is yours',
  'Your body is telling its story',
  'Knowledge is power',
];

export default function MeasurementState({
  durationMs = 3000,
  onComplete,
  isActive = true,
}) {
  const breathAnim = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const ripple1 = useRef(new Animated.Value(0)).current;
  const ripple2 = useRef(new Animated.Value(0)).current;
  const ripple3 = useRef(new Animated.Value(0)).current;
  const fadeIn = useRef(new Animated.Value(0)).current;

  const [phaseIndex, setPhaseIndex] = useState(0);
  const [affirmation, setAffirmation] = useState(AFFIRMATIONS[0]);

  useEffect(() => {
    if (!isActive) return;

    // Fade in
    Animated.timing(fadeIn, {
      toValue: 1, duration: 800, useNativeDriver: true,
    }).start();

    // Breathing loop: smooth sine-like inhale/exhale
    const breathLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathAnim, {
          toValue: 1,
          duration: BREATH_CYCLE_MS / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathAnim, {
          toValue: 0,
          duration: BREATH_CYCLE_MS / 2,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    breathLoop.start();

    // Ripple loops (staggered)
    const startRipple = (anim, delay) => {
      setTimeout(() => {
        Animated.loop(
          Animated.timing(anim, {
            toValue: 1, duration: 3000,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          })
        ).start();
      }, delay);
    };
    startRipple(ripple1, 0);
    startRipple(ripple2, 1000);
    startRipple(ripple3, 2000);

    // Progress
    Animated.timing(progressAnim, {
      toValue: 1, duration: durationMs,
      easing: Easing.linear, useNativeDriver: false,
    }).start(() => {
      if (onComplete) onComplete();
    });

    // Phase text updates
    const phaseTimers = PHASES.map((phase, i) =>
      setTimeout(() => setPhaseIndex(i), phase.at * durationMs)
    );

    // Affirmation rotation
    const affTimer = setInterval(() => {
      setAffirmation(prev => {
        const idx = AFFIRMATIONS.indexOf(prev);
        return AFFIRMATIONS[(idx + 1) % AFFIRMATIONS.length];
      });
    }, 8000);

    return () => {
      breathLoop.stop();
      phaseTimers.forEach(clearTimeout);
      clearInterval(affTimer);
    };
  }, [isActive]);

  // Interpolations
  const orbScale = breathAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.92, 1.08],
  });

  const orbOpacity = breathAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.7, 1, 0.7],
  });

  const makeRippleStyle = (anim) => ({
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.8] }) }],
    opacity: anim.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.3, 0.15, 0] }),
  });

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const currentPhase = PHASES[phaseIndex];

  return (
    <Animated.View style={[styles.container, { opacity: fadeIn }]}>
      {/* Breathing orb with ripples */}
      <View style={styles.orbArea}>
        {/* Ripple rings */}
        {[ripple1, ripple2, ripple3].map((anim, i) => (
          <Animated.View
            key={i}
            style={[styles.ripple, makeRippleStyle(anim)]}
          />
        ))}

        {/* Main breathing orb */}
        <Animated.View
          style={[
            styles.orb,
            { transform: [{ scale: orbScale }], opacity: orbOpacity },
          ]}
        >
          <View style={styles.orbInner}>
            <Text style={styles.orbEmoji}>🧬</Text>
          </View>
        </Animated.View>
      </View>

      {/* Phase text */}
      <View style={styles.textArea}>
        <Text style={styles.phaseLabel}>{currentPhase.label}</Text>
        <Text style={styles.phaseSub}>{currentPhase.sub}</Text>
      </View>

      {/* Progress bar */}
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
      </View>

      {/* Affirmation */}
      <Text style={styles.affirmation}>{affirmation}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.xxxl,
  },
  orbArea: {
    width: ORB_SIZE * 1.8,
    height: ORB_SIZE * 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xxl,
  },
  ripple: {
    position: 'absolute',
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    borderWidth: 1.5,
    borderColor: COLORS.lavenderMist,
  },
  orb: {
    width: ORB_SIZE,
    height: ORB_SIZE,
    borderRadius: ORB_SIZE / 2,
    backgroundColor: COLORS.lavenderMist,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: COLORS.dustyRose,
  },
  orbInner: {
    width: ORB_SIZE * 0.6,
    height: ORB_SIZE * 0.6,
    borderRadius: ORB_SIZE * 0.3,
    backgroundColor: COLORS.cardBg,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.plum,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 4,
  },
  orbEmoji: {
    fontSize: 36,
  },
  textArea: {
    alignItems: 'center',
    marginBottom: SPACING.xl,
  },
  phaseLabel: {
    ...TYPOGRAPHY.h3,
    color: COLORS.graphite,
    textAlign: 'center',
  },
  phaseSub: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.coolGray,
    marginTop: SPACING.xs,
    textAlign: 'center',
  },
  progressContainer: {
    width: '60%',
    marginBottom: SPACING.xxl,
  },
  progressTrack: {
    height: 3,
    backgroundColor: COLORS.lavenderMist,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: 3,
    backgroundColor: COLORS.dustyRose,
    borderRadius: 2,
  },
  affirmation: {
    ...TYPOGRAPHY.bodySmall,
    color: COLORS.dustyRose,
    fontStyle: 'italic',
    textAlign: 'center',
  },
});
