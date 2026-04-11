import React, { useState, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, Animated, Dimensions
} from 'react-native';
import { COLORS, TYPOGRAPHY, SPACING, RADII } from '../../theme/theme';

const { width: SCREEN_W } = Dimensions.get('window');
const CIRCLE_SIZE = SCREEN_W * 0.52;

const BREATHE_IN_MS = 4000;
const HOLD_MS = 7000;
const BREATHE_OUT_MS = 8000;
const TOTAL_CYCLES = 3;

export default function BreathingExerciseScreen({ navigation, route }) {
  const [phase, setPhase] = useState('ready');
  const [breathPhase, setBreathPhase] = useState('in');
  const [cycle, setCycle] = useState(1);
  const scaleAnim = useRef(new Animated.Value(0.35)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const holdTimer = useRef(null);

  function startExercise() {
    setPhase('breathing');
    Animated.timing(fadeAnim, {
      toValue: 1, duration: 600, useNativeDriver: true,
    }).start();
    runCycle(1);
  }

  function runCycle(cycleNum) {
    setCycle(cycleNum);
    setBreathPhase('in');

    Animated.timing(scaleAnim, {
      toValue: 1, duration: BREATHE_IN_MS, useNativeDriver: true,
    }).start(() => {
      setBreathPhase('hold');
      holdTimer.current = setTimeout(() => {
        setBreathPhase('out');
        Animated.timing(scaleAnim, {
          toValue: 0.35, duration: BREATHE_OUT_MS, useNativeDriver: true,
        }).start(() => {
          if (cycleNum < TOTAL_CYCLES) {
            runCycle(cycleNum + 1);
          } else {
            setPhase('complete');
          }
        });
      }, HOLD_MS);
    });
  }

  function handleMeasure() {
    const preCortisol = route?.params?.preCortisol ?? 18.2;
    navigation.navigate('MainTabs', {
      screen: 'Measure',
      params: { fromBreathing: true, preCortisol },
    });
  }

  const phaseLabel =
    breathPhase === 'in' ? 'Breathe in' :
    breathPhase === 'hold' ? 'Hold' :
    'Breathe out';

  const phaseSeconds =
    breathPhase === 'in' ? 4 :
    breathPhase === 'hold' ? 7 : 8;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {phase === 'ready' && (
          <View style={styles.centeredContent}>
            <Text style={styles.readyTitle}>4-7-8 Breathing</Text>
            <Text style={styles.readyBody}>
              A calming technique to lower cortisol.{'\n\n'}
              Breathe in for 4 seconds.{'\n'}
              Hold for 7 seconds.{'\n'}
              Breathe out for 8 seconds.{'\n\n'}
              Three cycles total.
            </Text>
            <TouchableOpacity
              style={styles.startBtn}
              onPress={startExercise}
              activeOpacity={0.85}
            >
              <Text style={styles.startBtnText}>Begin</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.skipArea}
            >
              <Text style={styles.skipText}>Not now</Text>
            </TouchableOpacity>
          </View>
        )}

        {phase === 'breathing' && (
          <Animated.View style={[styles.centeredContent, { opacity: fadeAnim }]}>
            <Text style={styles.cycleText}>Cycle {cycle} of {TOTAL_CYCLES}</Text>
            <View style={styles.circleContainer}>
              <Animated.View
                style={[
                  styles.outerCircle,
                  { transform: [{ scale: scaleAnim }] },
                ]}
              >
                <View style={styles.innerCircle}>
                  <Text style={styles.secondsText}>{phaseSeconds}s</Text>
                </View>
              </Animated.View>
            </View>
            <Text style={styles.phaseText}>{phaseLabel}</Text>
          </Animated.View>
        )}

        {phase === 'complete' && (
          <View style={styles.centeredContent}>
            <Text style={styles.doneTitle}>Well done.</Text>
            <Text style={styles.doneBody}>
              Take your post-intervention reading to close the loop.
            </Text>
            <TouchableOpacity
              style={styles.measureBtn}
              onPress={handleMeasure}
              activeOpacity={0.85}
            >
              <Text style={styles.measureBtnText}>Measure Now</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#1A1A20' },
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  centeredContent: {
    alignItems: 'center', paddingHorizontal: 32, width: '100%',
  },

  readyTitle: {
    fontSize: 28, fontWeight: '700', color: '#E9E4F0',
    letterSpacing: -0.5, marginBottom: 20, textAlign: 'center',
  },
  readyBody: {
    fontSize: 16, color: '#A8A8B3', lineHeight: 26,
    textAlign: 'center', marginBottom: 40,
  },
  startBtn: {
    backgroundColor: COLORS.plum, borderRadius: RADII.pill,
    paddingVertical: 18, paddingHorizontal: 64, alignItems: 'center',
  },
  startBtnText: {
    color: '#F7F7FA', fontSize: 17, fontWeight: '700',
  },
  skipArea: { marginTop: 20, paddingVertical: 8 },
  skipText: { color: '#666', fontSize: 15 },

  cycleText: {
    fontSize: 13, fontWeight: '600', color: '#A8A8B3',
    letterSpacing: 2, textTransform: 'uppercase', marginBottom: 40,
  },
  circleContainer: {
    width: CIRCLE_SIZE, height: CIRCLE_SIZE,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 48,
  },
  outerCircle: {
    width: CIRCLE_SIZE, height: CIRCLE_SIZE,
    borderRadius: CIRCLE_SIZE / 2,
    backgroundColor: 'rgba(107, 79, 109, 0.25)',
    borderWidth: 2, borderColor: 'rgba(107, 79, 109, 0.5)',
    justifyContent: 'center', alignItems: 'center',
  },
  innerCircle: {
    width: CIRCLE_SIZE * 0.45, height: CIRCLE_SIZE * 0.45,
    borderRadius: (CIRCLE_SIZE * 0.45) / 2,
    backgroundColor: 'rgba(107, 79, 109, 0.4)',
    justifyContent: 'center', alignItems: 'center',
  },
  secondsText: {
    fontSize: 22, fontWeight: '300', color: '#D8A7B1',
  },
  phaseText: {
    fontSize: 24, fontWeight: '300', color: '#E9E4F0',
    letterSpacing: 1,
  },

  doneTitle: {
    fontSize: 32, fontWeight: '700', color: '#E9E4F0',
    marginBottom: 16, textAlign: 'center',
  },
  doneBody: {
    fontSize: 16, color: '#A8A8B3', lineHeight: 24,
    textAlign: 'center', marginBottom: 40, maxWidth: 280,
  },
  measureBtn: {
    backgroundColor: COLORS.plum, borderRadius: RADII.pill,
    paddingVertical: 18, paddingHorizontal: 48, alignItems: 'center',
  },
  measureBtnText: {
    color: '#F7F7FA', fontSize: 17, fontWeight: '700',
  },
});
