import React, { useContext, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Dimensions, SafeAreaView, StatusBar
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';
import { COLORS } from '../../navigation/AppNavigator';
import CortisolRingGauge from '../../components/CortisolRingGauge';
import TodaysCurveChart from '../../components/TodaysCurveChart';
import dayjs from 'dayjs';

const { width } = Dimensions.get('window');

export default function DashboardScreen({ navigation }) {
  const { user, readings, latestReading, activeNudge } = useContext(UserContext);
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    const hour = dayjs().hour();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 17) setGreeting('Good afternoon');
    else setGreeting('Good evening');
  }, []);

  const todaysReadings = readings.filter(r =>
    dayjs(r.timestamp).isSame(dayjs(), 'day')
  );

  const latestValue = latestReading?.value ?? null;
  const personalMean = user?.baselineMean ?? 12.5; // fetched from IRIS
  const isElevated = latestValue && latestValue > personalMean * 1.15;

  // Streak: count consecutive days with at least one completed intervention
  const streak = calculateStreak(readings);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>

        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.name}>{user?.firstName ?? 'there'}</Text>
          </View>
          <View style={styles.streakBadge}>
            <Text style={styles.streakNumber}>{streak}</Text>
            <Text style={styles.streakLabel}>day streak</Text>
          </View>
        </View>

        {/* Active nudge banner (if one is pending) */}
        {activeNudge && (
          <TouchableOpacity
            style={styles.nudgeBanner}
            onPress={() => navigation.navigate('Nudge')}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#C4956A', '#8B6B4A']}
              style={styles.nudgeBannerGradient}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
            >
              <View>
                <Text style={styles.nudgeBannerTitle}>Cora has a suggestion for you</Text>
                <Text style={styles.nudgeBannerSub}>{activeNudge.headline}</Text>
              </View>
              <Text style={styles.nudgeBannerArrow}>→</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Cortisol ring gauge */}
        <View style={styles.gaugeCard}>
          <Text style={styles.cardLabel}>CURRENT CORTISOL</Text>
          <CortisolRingGauge
            value={latestValue}
            mean={personalMean}
            max={30}
          />
          {latestValue ? (
            <>
              <Text style={styles.gaugeValue}>{latestValue.toFixed(1)} <Text style={styles.gaugeUnit}>ng/mL</Text></Text>
              <Text style={[styles.gaugeStatus, { color: isElevated ? '#E24B4A' : '#1D9E75' }]}>
                {isElevated ? '↑ Above your usual' : '✓ Within your range'}
              </Text>
              <Text style={styles.gaugeTime}>
                Measured at {dayjs(latestReading.timestamp).format('h:mm A')}
              </Text>
            </>
          ) : (
            <Text style={styles.gaugeNoData}>No reading yet today</Text>
          )}

          <TouchableOpacity
            style={styles.measureButton}
            onPress={() => navigation.navigate('Measure')}
            activeOpacity={0.85}
          >
            <Text style={styles.measureButtonText}>Measure Now</Text>
          </TouchableOpacity>
        </View>

        {/* Today's curve */}
        {todaysReadings.length >= 2 && (
          <View style={styles.chartCard}>
            <Text style={styles.cardLabel}>TODAY'S CURVE</Text>
            <TodaysCurveChart readings={todaysReadings} personalMean={personalMean} />
          </View>
        )}

        {/* Last intervention outcome */}
        {readings.length > 0 && <LastInterventionCard readings={readings} />}

        {/* Quick stats */}
        <View style={styles.statsRow}>
          <StatBox
            value={`${todaysReadings.length}`}
            label="readings today"
            color={COLORS.terracotta}
          />
          <StatBox
            value={weeklyAvg(readings)}
            label="weekly avg ng/mL"
            color={COLORS.warmBrown}
          />
          <StatBox
            value={`${completedToday(readings)}`}
            label="habits done"
            color={COLORS.green}
          />
        </View>

        {/* Educational tip */}
        <ContextualTip reading={latestValue} mean={personalMean} />

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function LastInterventionCard({ readings }) {
  // Find most recent pre/post pair
  const procedures = readings.filter(r => r.type === 'procedure' && r.postCortisol);
  if (!procedures.length) return null;
  const last = procedures[0];
  const delta = ((last.postCortisol - last.preCortisol) / last.preCortisol * 100).toFixed(1);
  const improved = delta < 0;

  return (
    <View style={[styles.chartCard, { marginTop: 12 }]}>
      <Text style={styles.cardLabel}>LAST INTERVENTION</Text>
      <View style={styles.interventionRow}>
        <View style={styles.interventionActivity}>
          <Text style={styles.interventionActivityText}>{last.activity ?? 'Walk'}</Text>
          <Text style={styles.interventionDuration}>{last.duration ?? 15} min</Text>
        </View>
        <View style={styles.interventionResult}>
          <Text style={[styles.interventionDelta, { color: improved ? '#1D9E75' : '#E24B4A' }]}>
            {improved ? '' : '+'}{delta}%
          </Text>
          <Text style={styles.interventionValues}>
            {last.preCortisol?.toFixed(1)} → {last.postCortisol?.toFixed(1)} ng/mL
          </Text>
        </View>
      </View>
    </View>
  );
}

function StatBox({ value, label, color }) {
  return (
    <View style={[styles.statBox, { borderTopColor: color, borderTopWidth: 3 }]}>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ContextualTip({ reading, mean }) {
  const tips = [
    { threshold: 1.3, text: "Your cortisol is elevated. This is your HPA axis in overdrive — common in PCOS. A 15-min walk can lower it by up to 15%." },
    { threshold: 1.1, text: "Slightly above your baseline. Consider a short breathwork session before your next meeting." },
    { threshold: 0, text: "Your cortisol is within your range. Keep building on your streak — consistency is what reshapes your baseline over weeks." },
  ];
  const ratio = reading && mean ? reading / mean : 0;
  const tip = tips.find(t => ratio >= t.threshold) ?? tips[tips.length - 1];

  return (
    <View style={styles.tipCard}>
      <Text style={styles.tipIcon}>💡</Text>
      <Text style={styles.tipText}>{tip.text}</Text>
    </View>
  );
}

// Helpers
function calculateStreak(readings) {
  if (!readings.length) return 0;
  let streak = 0;
  let day = dayjs().startOf('day');
  while (true) {
    const dayReadings = readings.filter(r =>
      dayjs(r.timestamp).isSame(day, 'day') && r.type === 'procedure'
    );
    if (!dayReadings.length) break;
    streak++;
    day = day.subtract(1, 'day');
  }
  return streak;
}

function weeklyAvg(readings) {
  const week = readings.filter(r =>
    r.type === 'cortisol' &&
    dayjs(r.timestamp).isAfter(dayjs().subtract(7, 'day'))
  );
  if (!week.length) return '--';
  const avg = week.reduce((sum, r) => sum + r.value, 0) / week.length;
  return avg.toFixed(1);
}

function completedToday(readings) {
  return readings.filter(r =>
    r.type === 'procedure' && dayjs(r.timestamp).isSame(dayjs(), 'day')
  ).length;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1, paddingHorizontal: 20 },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingTop: 16, paddingBottom: 12,
  },
  greeting: { fontSize: 14, color: '#888780', fontWeight: '400' },
  name: { fontSize: 24, color: '#2C2C2A', fontWeight: '600', letterSpacing: -0.5 },
  streakBadge: {
    backgroundColor: '#FFF5EB', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center',
  },
  streakNumber: { fontSize: 20, fontWeight: '700', color: '#C4956A' },
  streakLabel: { fontSize: 10, color: '#8B6B4A', textTransform: 'uppercase', letterSpacing: 1 },
  nudgeBanner: { borderRadius: 14, marginBottom: 16, overflow: 'hidden' },
  nudgeBannerGradient: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', padding: 16,
  },
  nudgeBannerTitle: { color: '#fff', fontSize: 12, fontWeight: '600', opacity: 0.85 },
  nudgeBannerSub: { color: '#fff', fontSize: 15, fontWeight: '600', marginTop: 2 },
  nudgeBannerArrow: { color: '#fff', fontSize: 24, fontWeight: '300' },
  gaugeCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 24,
    alignItems: 'center', marginBottom: 12,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 12, elevation: 3,
  },
  cardLabel: {
    fontSize: 10, fontWeight: '600', letterSpacing: 2,
    color: '#888780', textTransform: 'uppercase', marginBottom: 12,
    alignSelf: 'flex-start',
  },
  gaugeValue: { fontSize: 36, fontWeight: '700', color: '#2C2C2A', marginTop: 8 },
  gaugeUnit: { fontSize: 16, fontWeight: '400', color: '#888780' },
  gaugeStatus: { fontSize: 14, fontWeight: '600', marginTop: 4 },
  gaugeTime: { fontSize: 12, color: '#888780', marginTop: 2 },
  gaugeNoData: { fontSize: 14, color: '#888780', marginTop: 8, textAlign: 'center' },
  measureButton: {
    backgroundColor: '#8B6B4A', borderRadius: 12,
    paddingHorizontal: 32, paddingVertical: 14, marginTop: 20,
  },
  measureButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  chartCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20,
    marginBottom: 12,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 12, elevation: 3,
  },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  statBox: {
    flex: 1, backgroundColor: '#fff', borderRadius: 14,
    padding: 14, alignItems: 'center',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
  },
  statValue: { fontSize: 22, fontWeight: '700' },
  statLabel: { fontSize: 10, color: '#888780', textAlign: 'center', marginTop: 2 },
  tipCard: {
    backgroundColor: '#FFF5EB', borderRadius: 14, padding: 16,
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
  },
  tipIcon: { fontSize: 18, marginTop: 2 },
  tipText: { flex: 1, fontSize: 13, color: '#5F5E5A', lineHeight: 20 },
  interventionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  interventionActivity: {},
  interventionActivityText: { fontSize: 18, fontWeight: '600', color: '#2C2C2A', textTransform: 'capitalize' },
  interventionDuration: { fontSize: 13, color: '#888780' },
  interventionResult: { alignItems: 'flex-end' },
  interventionDelta: { fontSize: 28, fontWeight: '700' },
  interventionValues: { fontSize: 12, color: '#888780' },
});
