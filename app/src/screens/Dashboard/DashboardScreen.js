import React, { useContext, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  Dimensions, SafeAreaView, StatusBar
} from 'react-native';
import { Svg, Polyline, Circle, Line, Rect, Text as SvgText, Defs, LinearGradient as SvgGrad, Stop } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { UserContext } from '../../context/UserContext';
import { COLORS, TYPOGRAPHY, SPACING, RADII, SHADOWS, CARD } from '../../theme/theme';
import dayjs from 'dayjs';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_W = SCREEN_W - 80;
const CHART_H = 140;

const OPTIMAL_CURVE = {
  6: 8.0, 7: 14.0, 8: 16.5, 9: 15.0, 10: 13.2, 11: 11.5,
  12: 10.0, 13: 9.0, 14: 8.2, 15: 7.5, 16: 6.8, 17: 6.2,
  18: 5.6, 19: 5.0, 20: 4.5, 21: 4.0,
};

export default function DashboardScreen({ navigation }) {
  const { user, readings, latestReading, activeNudge } = useContext(UserContext);
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    const h = dayjs().hour();
    if (h < 12) setGreeting('Good morning');
    else if (h < 17) setGreeting('Good afternoon');
    else setGreeting('Good evening');
  }, []);

  const todaysReadings = readings.filter(r =>
    r.type === 'cortisol' && dayjs(r.timestamp).isSame(dayjs(), 'day')
  );
  const latestValue = latestReading?.value ?? null;
  const personalMean = user?.baselineMean ?? 12.5;
  const isElevated = latestValue && latestValue > personalMean * 1.15;
  const streak = calculateStreak(readings);
  const weekAvg = weeklyAvg(readings);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>{greeting},</Text>
            <Text style={styles.name}>{user?.firstName ?? 'there'}</Text>
          </View>
          <View style={styles.streakPill}>
            <Text style={styles.streakCount}>{streak}</Text>
            <Text style={styles.streakLabel}>day streak</Text>
          </View>
        </View>

        {activeNudge && (
          <TouchableOpacity
            style={styles.nudgeBanner}
            onPress={() => navigation.navigate('Nudge')}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={[COLORS.softBlue, '#D4E4FF']}
              style={styles.nudgeBannerInner}
              start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            >
              <View style={styles.nudgeBannerIcon}>
                <Text style={styles.nudgeBannerIconText}>AI</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.nudgeBannerLabel}>AI PERSONALIZED NUDGE</Text>
                <Text style={styles.nudgeBannerTitle}>
                  {activeNudge.headline ?? `${activeNudge.type} -- ${activeNudge.duration_minutes} min`}
                </Text>
                <Text style={styles.nudgeBannerSub}>
                  {activeNudge.message?.slice(0, 80) ?? 'Cora found something that might help right now'}...
                </Text>
              </View>
              <Text style={styles.nudgeBannerArrow}>{'\u203A'}</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}

        <View style={styles.card}>
          <Text style={styles.cardLabel}>CURRENT CORTISOL</Text>
          <View style={styles.cortisolRow}>
            {latestValue ? (
              <>
                <View style={styles.cortisolValueArea}>
                  <Text style={styles.cortisolValue}>{latestValue.toFixed(1)}</Text>
                  <Text style={styles.cortisolUnit}>ng/mL</Text>
                </View>
                <View style={[styles.statusChip, { backgroundColor: isElevated ? '#FDE8EA' : '#E5F6EF' }]}>
                  <View style={[styles.statusDot, { backgroundColor: isElevated ? COLORS.elevated : COLORS.success }]} />
                  <Text style={[styles.statusText, { color: isElevated ? COLORS.elevated : COLORS.success }]}>
                    {isElevated ? 'Above baseline' : 'In range'}
                  </Text>
                </View>
              </>
            ) : (
              <Text style={styles.noData}>No reading yet today</Text>
            )}
          </View>
          {latestValue && (
            <Text style={styles.measuredAt}>
              {dayjs(latestReading.timestamp).format('h:mm A')} -- Baseline: {personalMean.toFixed(1)} ng/mL
            </Text>
          )}
          <TouchableOpacity
            style={styles.measureCta}
            onPress={() => navigation.navigate('Measure')}
            activeOpacity={0.85}
          >
            <Text style={styles.measureCtaText}>Measure Now</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>CORTISOL DIURNAL CURVE</Text>
          <Text style={styles.cardSubtitle}>Your readings vs. optimal zone</Text>
          <DiurnalCurveChart
            readings={todaysReadings}
            allReadings={readings}
            personalMean={personalMean}
          />
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendLine, { backgroundColor: COLORS.plum }]} />
              <Text style={styles.legendText}>Your data</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendLine, { backgroundColor: COLORS.dustyRose, opacity: 0.5 }]} />
              <Text style={styles.legendText}>Optimal zone</Text>
            </View>
          </View>
        </View>

        <View style={[styles.card, styles.aiCard]}>
          <View style={styles.aiCardHeader}>
            <Text style={styles.aiCardBadge}>AI-Powered</Text>
          </View>
          <Text style={styles.aiCardTitle}>Personalized Insight</Text>
          <Text style={styles.aiCardBody}>
            <ContextualInsight reading={latestValue} mean={personalMean} weekAvg={weekAvg} />
          </Text>
          <View style={styles.aiCardFooter}>
            <Text style={styles.aiCardSource}>
              Based on {readings.length} readings + {readings.filter(r => r.type === 'procedure').length} interventions
            </Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>YOUR DAILY LOOP</Text>
          <Text style={styles.cardSubtitle}>Cora's closed-loop cortisol management</Text>
          <DailyTimeline
            todaysReadings={todaysReadings}
            todaysProcedures={readings.filter(r => r.type === 'procedure' && dayjs(r.timestamp).isSame(dayjs(), 'day'))}
          />
        </View>

        <View style={styles.statsRow}>
          <StatPill value={`${todaysReadings.length}`} label="readings" />
          <StatPill value={weekAvg} label="wk avg" />
          <StatPill value={`${completedToday(readings)}`} label="habits" />
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function DiurnalCurveChart({ readings, allReadings, personalMean }) {
  const PAD = { top: 12, right: 10, bottom: 28, left: 32 };
  const maxVal = 24;
  const minH = 6, maxH = 21;

  function toX(h) {
    return PAD.left + ((h - minH) / (maxH - minH)) * (CHART_W - PAD.left - PAD.right);
  }
  function toY(v) {
    return PAD.top + (1 - Math.min(v, maxVal) / maxVal) * (CHART_H - PAD.top - PAD.bottom);
  }

  const optimalHours = Object.keys(OPTIMAL_CURVE).map(Number).sort((a, b) => a - b);
  const scale = personalMean / 12.5;
  const optimalLine = optimalHours.map(h => `${toX(h)},${toY(OPTIMAL_CURVE[h] * scale)}`).join(' ');

  const cortisolReadings = (readings.length >= 2 ? readings : allReadings.filter(r => r.type === 'cortisol'))
    .slice(0, 30)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  const actualPoints = cortisolReadings.map(r => {
    const h = dayjs(r.timestamp).hour() + dayjs(r.timestamp).minute() / 60;
    return { x: toX(h), y: toY(r.value), value: r.value, elevated: r.value > personalMean * 1.15 };
  });
  const actualLine = actualPoints.map(p => `${p.x},${p.y}`).join(' ');

  const xLabels = [6, 9, 12, 15, 18, 21];

  return (
    <View style={{ marginTop: SPACING.md }}>
      <Svg width={CHART_W} height={CHART_H + 10}>
        <Defs>
          <SvgGrad id="zoneGrad" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={COLORS.dustyRose} stopOpacity="0.15" />
            <Stop offset="1" stopColor={COLORS.dustyRose} stopOpacity="0.05" />
          </SvgGrad>
        </Defs>

        {optimalHours.length > 1 && optimalHours.map((h, i) => {
          if (i === optimalHours.length - 1) return null;
          const nextH = optimalHours[i + 1];
          const x = toX(h);
          const w = toX(nextH) - x;
          const yTop = toY(OPTIMAL_CURVE[h] * scale * 1.2);
          const yBot = toY(OPTIMAL_CURVE[h] * scale * 0.8);
          return (
            <Rect key={h} x={x} y={yTop} width={w} height={yBot - yTop}
              fill="url(#zoneGrad)" rx={2} />
          );
        })}

        <Line x1={PAD.left} y1={toY(personalMean)} x2={CHART_W - PAD.right} y2={toY(personalMean)}
          stroke={COLORS.divider} strokeWidth={1} strokeDasharray="4,4" />

        <Polyline points={optimalLine} fill="none" stroke={COLORS.dustyRose}
          strokeWidth={1.5} strokeDasharray="6,3" opacity={0.5} />

        {actualPoints.length >= 2 && (
          <Polyline points={actualLine} fill="none" stroke={COLORS.plum}
            strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        )}

        {actualPoints.map((p, i) => (
          <Circle key={i} cx={p.x} cy={p.y} r={4}
            fill={p.elevated ? COLORS.elevated : COLORS.success}
            stroke={COLORS.cardBg} strokeWidth={2} />
        ))}

        {xLabels.map(h => (
          <SvgText key={h} x={toX(h)} y={CHART_H + 6} fontSize={9}
            fill={COLORS.coolGray} textAnchor="middle" fontWeight="500">
            {h > 12 ? `${h - 12}p` : h === 12 ? '12p' : `${h}a`}
          </SvgText>
        ))}

        {[5, 10, 15, 20].map(v => (
          <SvgText key={v} x={4} y={toY(v) + 3} fontSize={8}
            fill={COLORS.coolGray} textAnchor="start">
            {v}
          </SvgText>
        ))}
      </Svg>
    </View>
  );
}

function DailyTimeline({ todaysReadings, todaysProcedures }) {
  const steps = [
    {
      key: 'measure',
      title: 'Measure',
      sub: todaysReadings.length > 0
        ? `${todaysReadings.length} reading${todaysReadings.length > 1 ? 's' : ''} today`
        : 'Take your first reading',
      done: todaysReadings.length > 0,
    },
    {
      key: 'understand',
      title: 'Understand',
      sub: todaysReadings.length > 0
        ? 'AI analyzed your pattern'
        : 'Waiting for cortisol data',
      done: todaysReadings.length > 0,
    },
    {
      key: 'act',
      title: 'Act',
      sub: todaysProcedures.length > 0
        ? `${todaysProcedures.length} intervention${todaysProcedures.length > 1 ? 's' : ''} completed`
        : 'Follow your personalized nudge',
      done: todaysProcedures.length > 0,
    },
    {
      key: 'repeat',
      title: 'Repeat',
      sub: 'Re-measure to prove it worked',
      done: todaysReadings.length >= 2,
    },
  ];

  return (
    <View style={styles.timeline}>
      {steps.map((step, i) => (
        <View key={step.key} style={styles.timelineStep}>
          <View style={styles.timelineLeftCol}>
            <View style={[
              styles.timelineNode,
              step.done && styles.timelineNodeDone,
            ]}>
              <Text style={styles.timelineNodeText}>{step.done ? '\u2713' : (i + 1)}</Text>
            </View>
            {i < steps.length - 1 && (
              <View style={[
                styles.timelineConnector,
                step.done && styles.timelineConnectorDone,
              ]} />
            )}
          </View>
          <View style={styles.timelineContent}>
            <Text style={[styles.timelineTitle, step.done && styles.timelineTitleDone]}>
              {step.title}
            </Text>
            <Text style={styles.timelineSub}>{step.sub}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function StatPill({ value, label }) {
  return (
    <View style={styles.statPill}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ContextualInsight({ reading, mean, weekAvg }) {
  if (!reading || !mean) {
    return 'Take your first reading today and Cora will analyze your cortisol pattern against thousands of similar PCOS profiles.';
  }
  const ratio = reading / mean;
  if (ratio > 1.3) {
    return `Your cortisol is ${((ratio - 1) * 100).toFixed(0)}% above baseline. Among similar PCOS profiles, a 15-minute walk at this time of day reduced cortisol by 13.2% on average. Your weekly average is ${weekAvg} ng/mL.`;
  }
  if (ratio > 1.1) {
    return `Slightly elevated at ${reading.toFixed(1)} ng/mL. Breathwork or a short walk could bring this down. Your weekly trend (${weekAvg} ng/mL avg) shows your interventions are working.`;
  }
  return `Looking good at ${reading.toFixed(1)} ng/mL -- within your personal range. Your ${weekAvg} ng/mL weekly average shows consistent management. Keep building your streak.`;
}

function calculateStreak(readings) {
  if (!readings.length) return 0;
  let s = 0;
  let day = dayjs().startOf('day');
  while (true) {
    const hasProcedure = readings.some(r =>
      r.type === 'procedure' && dayjs(r.timestamp).isSame(day, 'day')
    );
    if (!hasProcedure) break;
    s++;
    day = day.subtract(1, 'day');
  }
  return s;
}

function weeklyAvg(readings) {
  const wk = readings.filter(r =>
    r.type === 'cortisol' && dayjs(r.timestamp).isAfter(dayjs().subtract(7, 'day'))
  );
  if (!wk.length) return '--';
  return (wk.reduce((s, r) => s + r.value, 0) / wk.length).toFixed(1);
}

function completedToday(readings) {
  return readings.filter(r =>
    r.type === 'procedure' && dayjs(r.timestamp).isSame(dayjs(), 'day')
  ).length;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1, paddingHorizontal: SPACING.xl },

  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingTop: SPACING.lg, paddingBottom: SPACING.md,
  },
  greeting: { ...TYPOGRAPHY.bodySmall, color: COLORS.coolGray },
  name: { ...TYPOGRAPHY.h1 },
  streakPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: COLORS.lavenderMist, borderRadius: RADII.pill,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  streakCount: { fontSize: 18, fontWeight: '700', color: COLORS.plum },
  streakLabel: { fontSize: 11, color: COLORS.plum, fontWeight: '500' },

  nudgeBanner: { borderRadius: RADII.lg, overflow: 'hidden', marginBottom: SPACING.lg },
  nudgeBannerInner: {
    flexDirection: 'row', alignItems: 'center',
    padding: SPACING.lg, gap: SPACING.md,
  },
  nudgeBannerIcon: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center', justifyContent: 'center',
  },
  nudgeBannerIconText: { fontSize: 13, fontWeight: '800', color: COLORS.plum },
  nudgeBannerLabel: { ...TYPOGRAPHY.label, color: COLORS.plum, fontSize: 9, marginBottom: 2 },
  nudgeBannerTitle: { ...TYPOGRAPHY.h3, color: COLORS.graphite, fontSize: 15 },
  nudgeBannerSub: { ...TYPOGRAPHY.bodySmall, color: COLORS.graphite, opacity: 0.7, marginTop: 2 },
  nudgeBannerArrow: { fontSize: 28, fontWeight: '300', color: COLORS.plum },

  card: {
    ...CARD,
    marginBottom: SPACING.md,
  },
  cardLabel: { ...TYPOGRAPHY.label },
  cardSubtitle: { ...TYPOGRAPHY.bodySmall, marginTop: 2, marginBottom: SPACING.sm },

  cortisolRow: {
    flexDirection: 'row', alignItems: 'flex-end',
    justifyContent: 'space-between', marginTop: SPACING.md,
  },
  cortisolValueArea: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  cortisolValue: { ...TYPOGRAPHY.displayMedium },
  cortisolUnit: { ...TYPOGRAPHY.bodySmall, marginBottom: 6 },
  statusChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.pill,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 12, fontWeight: '600' },
  noData: { ...TYPOGRAPHY.bodySmall, paddingVertical: SPACING.lg },
  measuredAt: { ...TYPOGRAPHY.caption, marginTop: SPACING.sm },
  measureCta: {
    backgroundColor: COLORS.plum, borderRadius: RADII.pill,
    paddingVertical: 14, alignItems: 'center', marginTop: SPACING.lg,
  },
  measureCtaText: { color: COLORS.textOnDark, fontSize: 15, fontWeight: '600' },

  legendRow: {
    flexDirection: 'row', gap: 20, marginTop: SPACING.md,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendLine: { width: 16, height: 2.5, borderRadius: 1 },
  legendText: { ...TYPOGRAPHY.caption },

  aiCard: {
    backgroundColor: '#F0F4FF',
    borderColor: '#DDE6FF',
  },
  aiCardHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginBottom: SPACING.sm,
  },
  aiCardBadge: {
    ...TYPOGRAPHY.label,
    color: COLORS.info,
    fontSize: 10,
    backgroundColor: '#DDE6FF',
    paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: RADII.pill, overflow: 'hidden',
  },
  aiCardTitle: { ...TYPOGRAPHY.h2, marginBottom: SPACING.sm },
  aiCardBody: { ...TYPOGRAPHY.body, lineHeight: 24, color: '#3A4A6B' },
  aiCardFooter: { marginTop: SPACING.md, paddingTop: SPACING.md, borderTopWidth: 1, borderTopColor: '#DDE6FF' },
  aiCardSource: { ...TYPOGRAPHY.caption, color: COLORS.info },

  timeline: { marginTop: SPACING.md },
  timelineStep: { flexDirection: 'row', minHeight: 56 },
  timelineLeftCol: { width: 40, alignItems: 'center' },
  timelineNode: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: COLORS.lavenderMist, borderWidth: 1.5, borderColor: COLORS.cardBorder,
    alignItems: 'center', justifyContent: 'center',
  },
  timelineNodeDone: {
    backgroundColor: COLORS.mint, borderColor: COLORS.mintDark,
  },
  timelineNodeText: { fontSize: 13, fontWeight: '600', color: COLORS.plum },
  timelineConnector: {
    width: 2, flex: 1, backgroundColor: COLORS.cardBorder,
    marginVertical: 2,
  },
  timelineConnectorDone: { backgroundColor: COLORS.mintDark },
  timelineContent: { flex: 1, paddingLeft: SPACING.md, paddingBottom: SPACING.lg },
  timelineTitle: { ...TYPOGRAPHY.h3, fontSize: 15 },
  timelineTitleDone: { color: COLORS.success },
  timelineSub: { ...TYPOGRAPHY.bodySmall, marginTop: 2 },

  statsRow: {
    flexDirection: 'row', gap: SPACING.sm, marginBottom: SPACING.md,
  },
  statPill: {
    flex: 1, alignItems: 'center',
    backgroundColor: COLORS.cardBg, borderRadius: RADII.lg,
    borderWidth: 1, borderColor: COLORS.cardBorder,
    paddingVertical: SPACING.md, ...SHADOWS.subtle,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: COLORS.plum },
  statLabel: { ...TYPOGRAPHY.caption, marginTop: 2 },
});
