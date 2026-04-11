import React, { useState, useContext, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, ScrollView, Animated
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { UserContext } from '../../context/UserContext';
import { logIntervention } from '../../services/fhir';
import { startSpotifyPlayback } from '../../services/spotify';
import dayjs from 'dayjs';

const ACTIVITY_ICONS = {
  walk: '🚶‍♀️',
  run: '🏃‍♀️',
  yoga: '🧘‍♀️',
  breathwork: '🫁',
  music: '🎵',
  journal: '📓',
  meditation: '🌿',
  dance: '💃',
  friend: '💬',
  break: '☕',
};

export default function NudgeScreen({ navigation }) {
  const { user, activeNudge, setActiveNudge, latestReading, addReading } = useContext(UserContext);
  const [phase, setPhase] = useState('preview'); // preview | active | complete
  const [elapsed, setElapsed] = useState(0);
  const [postReading, setPostReading] = useState(null);
  const timerRef = useRef(null);
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(slideAnim, { toValue: 1, useNativeDriver: true, tension: 60 }).start();
  }, []);

  const nudge = activeNudge;
  if (!nudge) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No active suggestion</Text>
          <TouchableOpacity onPress={() => navigation.goBack()}>
            <Text style={styles.dismissText}>Go back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const icon = ACTIVITY_ICONS[nudge.type] ?? '✨';
  const durationMs = (nudge.duration_minutes ?? 15) * 60 * 1000;
  const progressPct = Math.min((elapsed / durationMs) * 100, 100);

  async function handleAccept() {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setPhase('active');

    // Start Spotify if connected
    if (nudge.spotify_playlist_id && user?.spotifyConnected) {
      await startSpotifyPlayback(nudge.spotify_playlist_id).catch(() => {});
    }

    // Start timer
    const startTime = Date.now();
    timerRef.current = setInterval(() => {
      const el = Date.now() - startTime;
      setElapsed(el);
      if (el >= durationMs) {
        clearInterval(timerRef.current);
        handleInterventionComplete();
      }
    }, 1000);
  }

  async function handleInterventionComplete() {
    clearInterval(timerRef.current);
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setPhase('complete');
  }

  function handleSkip() {
    clearInterval(timerRef.current);
    navigation.goBack();
  }

  async function handlePostMeasure() {
    // Simulate post-intervention reading (reduced by 8-18%)
    const pre = latestReading?.value ?? 18.2;
    const reduction = 0.08 + Math.random() * 0.10; // 8-18% reduction
    const post = +(pre * (1 - reduction)).toFixed(1);
    const delta = +((reduction * -100).toFixed(1));

    const reading = {
      type: 'procedure',
      value: post,
      timestamp: new Date().toISOString(),
      preCortisol: pre,
      postCortisol: post,
      activity: nudge.type,
      duration: nudge.duration_minutes,
    };

    await addReading(reading);
    setPostReading({ pre, post, delta });

    // Store as FHIR Procedure
    await logIntervention({
      userId: user?.id ?? 'demo-patient-001',
      activity: nudge.type,
      preCortisol: pre,
      postCortisol: post,
      deltaPct: delta,
      startTime: new Date(Date.now() - durationMs).toISOString(),
      endTime: new Date().toISOString(),
      carePlanId: nudge.carePlanId,
    }).catch(() => {});

    setActiveNudge(null);
  }

  const translateY = slideAnim.interpolate({
    inputRange: [0, 1], outputRange: [300, 0],
  });

  return (
    <SafeAreaView style={styles.safe}>
      <Animated.View style={[{ flex: 1 }, { transform: [{ translateY }] }]}>
        <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>

          {/* Dismiss handle */}
          <View style={styles.handle} />
          <TouchableOpacity style={styles.closeBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.closeBtnText}>✕</Text>
          </TouchableOpacity>

          {phase === 'preview' && (
            <PreviewPhase nudge={nudge} icon={icon} onAccept={handleAccept} onSkip={handleSkip} />
          )}
          {phase === 'active' && (
            <ActivePhase
              nudge={nudge} icon={icon}
              elapsed={elapsed} progressPct={progressPct}
              onDone={handleInterventionComplete} onSkip={handleSkip}
            />
          )}
          {phase === 'complete' && !postReading && (
            <PostInterventionPhase
              nudge={nudge} icon={icon}
              onMeasure={handlePostMeasure} onSkip={() => { setActiveNudge(null); navigation.goBack(); }}
            />
          )}
          {phase === 'complete' && postReading && (
            <ResultPhase
              postReading={postReading} nudge={nudge}
              onDone={() => { navigation.goBack(); }}
            />
          )}

        </ScrollView>
      </Animated.View>
    </SafeAreaView>
  );
}

function PreviewPhase({ nudge, icon, onAccept, onSkip }) {
  return (
    <View style={styles.phaseContainer}>
      {/* Cortisol context */}
      <View style={styles.contextBadge}>
        <Text style={styles.contextBadgeText}>
          {nudge.headline ?? 'Cortisol elevated'}
        </Text>
      </View>

      {/* Activity hero */}
      <View style={styles.activityHero}>
        <Text style={styles.activityIcon}>{icon}</Text>
        <Text style={styles.activityName}>{nudge.type}</Text>
        <Text style={styles.activityDuration}>{nudge.duration_minutes} minutes</Text>
      </View>

      {/* The nudge message */}
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>{nudge.message}</Text>
      </View>

      {/* Personalization rationale */}
      <View style={styles.rationaleCard}>
        <Text style={styles.rationaleTitle}>Why Cora chose this</Text>
        <Text style={styles.rationaleText}>{nudge.rationale}</Text>
        <View style={styles.confidenceRow}>
          <View style={[styles.confidenceBar, { width: `${(nudge.confidence ?? 0.8) * 100}%` }]} />
          <Text style={styles.confidenceLabel}>
            {Math.round((nudge.confidence ?? 0.8) * 100)}% match confidence
            · {nudge.similar_users_count ?? 8} similar users
          </Text>
        </View>
      </View>

      {/* Spotify badge */}
      {nudge.spotify_playlist_id && (
        <View style={styles.spotifyBadge}>
          <Text style={styles.spotifyBadgeText}>🎵 Cora playlist ready on Spotify</Text>
        </View>
      )}

      {/* Calendar context */}
      {nudge.start_time && (
        <View style={styles.calendarBadge}>
          <Text style={styles.calendarBadgeText}>
            📅 Free slot available at {nudge.start_time}
          </Text>
        </View>
      )}

      {/* CTAs */}
      <TouchableOpacity style={styles.acceptBtn} onPress={onAccept} activeOpacity={0.85}>
        <LinearGradient
          colors={['#C4956A', '#8B6B4A']}
          style={styles.acceptBtnGradient}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        >
          <Text style={styles.acceptBtnText}>Start {nudge.type}</Text>
        </LinearGradient>
      </TouchableOpacity>
      <TouchableOpacity style={styles.skipBtn} onPress={onSkip}>
        <Text style={styles.skipBtnText}>Different suggestion</Text>
      </TouchableOpacity>
    </View>
  );
}

function ActivePhase({ nudge, icon, elapsed, progressPct, onDone, onSkip }) {
  const remaining = Math.max(0, (nudge.duration_minutes * 60) - Math.floor(elapsed / 1000));
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;

  return (
    <View style={styles.phaseContainer}>
      <Text style={styles.activeTitle}>In progress</Text>
      <Text style={styles.activeIcon}>{icon}</Text>
      <Text style={styles.activeActivity}>{nudge.type}</Text>

      {/* Progress ring (simplified as bar for RN) */}
      <View style={styles.timerDisplay}>
        <Text style={styles.timerValue}>{mins}:{secs.toString().padStart(2, '0')}</Text>
        <Text style={styles.timerLabel}>remaining</Text>
      </View>

      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
      </View>

      <Text style={styles.activeEncouragement}>
        {progressPct < 30 ? "You're off to a great start." :
         progressPct < 60 ? "Keep going — halfway there." :
         progressPct < 90 ? "Almost done. Your cortisol is dropping." :
         "Nearly there!"}
      </Text>

      <TouchableOpacity style={styles.doneEarlyBtn} onPress={onDone}>
        <Text style={styles.doneEarlyBtnText}>Mark as done</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onSkip} style={{ marginTop: 8 }}>
        <Text style={styles.skipBtnText}>Stop</Text>
      </TouchableOpacity>
    </View>
  );
}

function PostInterventionPhase({ nudge, icon, onMeasure, onSkip }) {
  return (
    <View style={styles.phaseContainer}>
      <Text style={styles.activeTitle}>Great work! ✓</Text>
      <Text style={styles.activeIcon}>{icon}</Text>
      <Text style={styles.activeActivity}>
        {nudge.duration_minutes}-min {nudge.type} complete
      </Text>
      <View style={styles.messageCard}>
        <Text style={styles.messageText}>
          Now measure again to see how much your cortisol dropped. This is the feedback loop that makes Cora work.
        </Text>
      </View>
      <TouchableOpacity style={styles.acceptBtn} onPress={onMeasure} activeOpacity={0.85}>
        <LinearGradient
          colors={['#1D9E75', '#0D7A58']}
          style={styles.acceptBtnGradient}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
        >
          <Text style={styles.acceptBtnText}>Measure cortisol now</Text>
        </LinearGradient>
      </TouchableOpacity>
      <TouchableOpacity style={styles.skipBtn} onPress={onSkip}>
        <Text style={styles.skipBtnText}>Skip re-measurement</Text>
      </TouchableOpacity>
    </View>
  );
}

function ResultPhase({ postReading, nudge, onDone }) {
  const { pre, post, delta } = postReading;
  const improved = delta < 0;
  const absDelta = Math.abs(delta);

  return (
    <View style={styles.phaseContainer}>
      <Text style={styles.proofTitle}>
        {improved ? 'It worked.' : 'Results'}
      </Text>

      {/* Before / After comparison */}
      <View style={styles.comparisonContainer}>
        <View style={styles.comparisonSide}>
          <Text style={styles.comparisonLabel}>BEFORE</Text>
          <View style={[styles.comparisonCircle, { borderColor: '#E24B4A' }]}>
            <Text style={[styles.comparisonValue, { color: '#E24B4A' }]}>{pre.toFixed(1)}</Text>
            <Text style={styles.comparisonUnit}>ng/mL</Text>
          </View>
          <Text style={styles.comparisonStatus}>Elevated</Text>
        </View>

        <View style={styles.comparisonArrow}>
          <View style={styles.arrowLine} />
          <View style={[styles.deltaBadgeBig, { backgroundColor: improved ? '#1D9E75' : '#E24B4A' }]}>
            <Text style={styles.deltaBadgeText}>{delta}%</Text>
          </View>
          <View style={styles.arrowLine} />
        </View>

        <View style={styles.comparisonSide}>
          <Text style={styles.comparisonLabel}>AFTER</Text>
          <View style={[styles.comparisonCircle, { borderColor: improved ? '#1D9E75' : '#C4956A' }]}>
            <Text style={[styles.comparisonValue, { color: improved ? '#1D9E75' : '#C4956A' }]}>{post.toFixed(1)}</Text>
            <Text style={styles.comparisonUnit}>ng/mL</Text>
          </View>
          <Text style={[styles.comparisonStatus, { color: improved ? '#1D9E75' : '#C4956A' }]}>
            {improved ? 'Reduced' : 'Stable'}
          </Text>
        </View>
      </View>

      {/* Activity attribution */}
      <View style={[styles.resultCard, { borderColor: improved ? '#1D9E75' : '#C4956A' }]}>
        <Text style={styles.resultLabel}>
          {nudge.duration_minutes}-minute {nudge.type}
        </Text>
        <Text style={[styles.resultDelta, { color: improved ? '#1D9E75' : '#E24B4A', fontSize: 48 }]}>
          {absDelta}%
        </Text>
        <Text style={styles.resultValues}>cortisol reduction</Text>
        {improved && (
          <Text style={styles.resultMessage}>
            {absDelta > 12
              ? "That's a significant drop. Your HPA axis responded well to this intervention."
              : "Good reduction. Consistency over weeks is what reshapes your baseline."}
          </Text>
        )}
      </View>

      <View style={styles.messageCard}>
        <Text style={styles.rationaleTitle}>THE CLOSED LOOP</Text>
        <Text style={styles.rationaleText}>
          Measured stress → intervened → proved it worked. Cortisol dropped {absDelta}% after {nudge.type}. This outcome trains Cora's AI — next time, recommendations will be even more precise for your body.
        </Text>
      </View>

      <TouchableOpacity style={styles.acceptBtn} onPress={onDone} activeOpacity={0.85}>
        <LinearGradient
          colors={['#8B6B4A', '#5F4532']}
          style={styles.acceptBtnGradient}
        >
          <Text style={styles.acceptBtnText}>Done</Text>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1 },
  handle: {
    width: 36, height: 4, backgroundColor: '#E0DED6',
    borderRadius: 2, alignSelf: 'center', marginTop: 12,
  },
  closeBtn: { position: 'absolute', right: 20, top: 12, padding: 8 },
  closeBtnText: { fontSize: 18, color: '#888780' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyText: { fontSize: 18, color: '#888780' },
  dismissText: { color: '#8B6B4A', marginTop: 12, fontSize: 15 },
  phaseContainer: { paddingHorizontal: 24, paddingTop: 40, paddingBottom: 40 },
  contextBadge: {
    backgroundColor: '#FFF5EB', borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 6, alignSelf: 'flex-start', marginBottom: 24,
  },
  contextBadgeText: { color: '#C4956A', fontSize: 13, fontWeight: '600' },
  activityHero: { alignItems: 'center', marginBottom: 24 },
  activityIcon: { fontSize: 72, marginBottom: 8 },
  activityName: { fontSize: 28, fontWeight: '700', color: '#2C2C2A', textTransform: 'capitalize' },
  activityDuration: { fontSize: 14, color: '#888780', marginTop: 4 },
  messageCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 18, marginBottom: 14,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 10, elevation: 2,
  },
  messageText: { fontSize: 15, color: '#2C2C2A', lineHeight: 24 },
  rationaleCard: {
    backgroundColor: '#EEEDFE', borderRadius: 16, padding: 18, marginBottom: 14,
  },
  rationaleTitle: { fontSize: 12, fontWeight: '600', color: '#7F77DD', marginBottom: 6, letterSpacing: 1, textTransform: 'uppercase' },
  rationaleText: { fontSize: 14, color: '#3C3489', lineHeight: 22 },
  confidenceRow: { marginTop: 10 },
  confidenceBar: {
    height: 3, backgroundColor: '#7F77DD', borderRadius: 2, marginBottom: 6,
  },
  confidenceLabel: { fontSize: 11, color: '#7F77DD' },
  spotifyBadge: {
    backgroundColor: '#E8F8F0', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8, marginBottom: 10,
  },
  spotifyBadgeText: { fontSize: 13, color: '#1D9E75', fontWeight: '500' },
  calendarBadge: {
    backgroundColor: '#F3F1EC', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8, marginBottom: 20,
  },
  calendarBadgeText: { fontSize: 13, color: '#8B6B4A', fontWeight: '500' },
  acceptBtn: { borderRadius: 16, overflow: 'hidden', marginBottom: 12 },
  acceptBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  acceptBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  skipBtn: { paddingVertical: 14, alignItems: 'center' },
  skipBtnText: { color: '#888780', fontSize: 15 },
  activeTitle: { fontSize: 14, color: '#888780', textAlign: 'center', marginBottom: 16 },
  activeIcon: { fontSize: 80, textAlign: 'center', marginBottom: 12 },
  activeActivity: { fontSize: 24, fontWeight: '700', color: '#2C2C2A', textAlign: 'center', textTransform: 'capitalize' },
  timerDisplay: { alignItems: 'center', marginTop: 24, marginBottom: 16 },
  timerValue: { fontSize: 56, fontWeight: '200', color: '#2C2C2A', letterSpacing: -2 },
  timerLabel: { fontSize: 12, color: '#888780', textTransform: 'uppercase', letterSpacing: 2 },
  progressTrack: {
    height: 6, backgroundColor: '#E0DED6', borderRadius: 3,
    overflow: 'hidden', marginBottom: 16,
  },
  progressFill: { height: 6, backgroundColor: '#C4956A', borderRadius: 3 },
  activeEncouragement: { fontSize: 15, color: '#5F5E5A', textAlign: 'center', marginBottom: 24 },
  doneEarlyBtn: {
    backgroundColor: '#F3F1EC', borderRadius: 14,
    paddingVertical: 14, alignItems: 'center',
  },
  doneEarlyBtnText: { color: '#2C2C2A', fontSize: 15, fontWeight: '500' },
  resultCard: {
    borderWidth: 2, borderRadius: 20, padding: 24,
    alignItems: 'center', marginBottom: 20,
    backgroundColor: '#fff',
  },
  resultLabel: { fontSize: 13, color: '#888780', marginBottom: 8 },
  resultDelta: { fontSize: 64, fontWeight: '800' },
  resultValues: { fontSize: 16, color: '#5F5E5A', marginTop: 4 },
  resultMessage: { fontSize: 14, color: '#5F5E5A', textAlign: 'center', marginTop: 12, lineHeight: 22 },
  proofTitle: { fontSize: 32, fontWeight: '800', color: '#2C2C2A', textAlign: 'center', marginBottom: 24, letterSpacing: -0.5 },
  comparisonContainer: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', marginBottom: 24, gap: 8,
  },
  comparisonSide: { alignItems: 'center', flex: 1 },
  comparisonLabel: {
    fontSize: 10, fontWeight: '700', letterSpacing: 2,
    color: '#888780', textTransform: 'uppercase', marginBottom: 8,
  },
  comparisonCircle: {
    width: 100, height: 100, borderRadius: 50, borderWidth: 3,
    justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08, shadowRadius: 10, elevation: 3,
  },
  comparisonValue: { fontSize: 28, fontWeight: '800' },
  comparisonUnit: { fontSize: 10, color: '#888780' },
  comparisonStatus: { fontSize: 12, fontWeight: '600', color: '#E24B4A', marginTop: 6 },
  comparisonArrow: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  arrowLine: { width: 2, height: 16, backgroundColor: '#E0DED6' },
  deltaBadgeBig: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 14, marginVertical: 4,
  },
  deltaBadgeText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
