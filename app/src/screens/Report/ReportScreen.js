import React, { useContext, useEffect, useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView, ActivityIndicator
} from 'react-native';
import { UserContext } from '../../context/UserContext';
import { getWeeklyReport } from '../../services/fhir';
import dayjs from 'dayjs';

export default function ReportScreen() {
  const { user, readings } = useContext(UserContext);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadReport();
  }, []);

  async function loadReport() {
    setLoading(true);
    try {
      const data = await getWeeklyReport(user?.id ?? 'demo-patient-001');
      setReport(data);
    } catch (e) {
      // Build local report from cached readings
      setReport(buildLocalReport(readings));
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#C4956A" />
          <Text style={styles.loadingText}>Generating your report from IRIS...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!report) return null;

  const avg = report.summary?.avgCortisol;
  const trend = computeTrend(report.readings ?? []);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Weekly Report</Text>
          <Text style={styles.subtitle}>
            {dayjs().subtract(7, 'day').format('MMM D')} – {dayjs().format('MMM D, YYYY')}
          </Text>
        </View>

        {/* Trend headline */}
        <View style={[styles.trendCard, { borderColor: trend.improving ? '#1D9E75' : '#C4956A' }]}>
          <Text style={styles.trendIcon}>{trend.improving ? 'v' : '--'}</Text>
          <View style={styles.trendText}>
            <Text style={styles.trendTitle}>{trend.headline}</Text>
            <Text style={styles.trendDetail}>{trend.detail}</Text>
          </View>
        </View>

        {/* Summary stats */}
        <View style={styles.statsGrid}>
          <StatCard
            value={avg?.toFixed(1) ?? '--'}
            unit="ng/mL avg"
            label="Weekly average"
            note="cortisol"
            color="#8B6B4A"
          />
          <StatCard
            value={`${report.summary?.readingsCount ?? 0}`}
            unit=""
            label="Measurements"
            note="this week"
            color="#C4956A"
          />
          <StatCard
            value={`${report.summary?.interventionsCount ?? 0}`}
            unit=""
            label="Habits completed"
            note="this week"
            color="#1D9E75"
          />
          <StatCard
            value={trend.weeklyChange ?? '--'}
            unit="%"
            label="vs last week"
            note="average cortisol"
            color={trend.improving ? '#1D9E75' : '#E24B4A'}
          />
        </View>

        {/* Cortisol sparkline (simplified as range bars) */}
        <View style={styles.chartCard}>
          <Text style={styles.sectionLabel}>DAILY CORTISOL RANGE</Text>
          <CortissolSparkline readings={report.readings ?? []} />
        </View>

        {/* Top interventions */}
        {report.topInterventions?.length > 0 && (
          <View style={styles.chartCard}>
            <Text style={styles.sectionLabel}>WHAT WORKED BEST</Text>
            {report.topInterventions.slice(0, 3).map((iv, i) => (
              <InterventionRow key={i} rank={i + 1} intervention={iv} />
            ))}
          </View>
        )}

        {/* Clinical insight */}
        <View style={styles.insightCard}>
          <Text style={styles.insightLabel}>CORA'S INSIGHT</Text>
          <Text style={styles.insightText}>
            {avg && avg < 13
              ? "Your cortisol is staying in a healthy range this week. Consistency is reshaping your HPA axis baseline. Keep your morning habit streak going."
              : avg && avg < 16
              ? "You're making progress. Your cortisol is responding to interventions. Focus on morning readings — that's when your pattern shows the most room to improve."
              : "Your cortisol is elevated this week. Consider adding a second daily intervention. Women with your profile respond best to morning walks before the first meeting of the day."
            }
          </Text>
        </View>

        {/* FHIR export */}
        <View style={styles.exportCard}>
          <Text style={styles.exportTitle}>Share with your doctor</Text>
          <Text style={styles.exportSubtitle}>
            All data is stored as FHIR R4 in InterSystems IRIS. Your clinician can access it directly via the FHIR endpoint, or you can export a PDF report.
          </Text>
          <View style={styles.exportButtons}>
            <TouchableOpacity style={styles.exportBtn}>
              <Text style={styles.exportBtnText}>Export PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.exportBtn, styles.exportBtnSecondary]}>
              <Text style={styles.exportBtnSecondaryText}>Copy FHIR Link</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function StatCard({ value, unit, label, note, color }) {
  return (
    <View style={[styles.statCard, { borderTopColor: color, borderTopWidth: 3 }]}>
      <View style={styles.statValueRow}>
        <Text style={[styles.statValue, { color }]}>{value}</Text>
        {unit ? <Text style={styles.statUnit}>{unit}</Text> : null}
      </View>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statNote}>{note}</Text>
    </View>
  );
}

function InterventionRow({ rank, intervention }) {
  const delta = intervention.avgDeltaPct ?? 0;
  const improved = delta < 0;
  const RANK_COLORS = ['#C4956A', '#8B6B4A', '#E0DED6'];

  return (
    <View style={styles.interventionRow}>
      <View style={[styles.rankBadge, { backgroundColor: RANK_COLORS[rank - 1] ?? '#E0DED6' }]}>
        <Text style={styles.rankText}>#{rank}</Text>
      </View>
      <View style={styles.interventionInfo}>
        <Text style={styles.interventionActivity}>{intervention.activity}</Text>
        <Text style={styles.interventionCount}>{intervention.count} sessions</Text>
      </View>
      <Text style={[styles.interventionDelta, { color: improved ? '#1D9E75' : '#E24B4A' }]}>
        {improved ? '' : '+'}{delta.toFixed(1)}%
      </Text>
    </View>
  );
}

function CortissolSparkline({ readings }) {
  if (!readings.length) {
    return <Text style={{ color: '#888780', fontSize: 13, paddingVertical: 8 }}>No readings this week</Text>;
  }

  // Group by day, show avg as bar
  const byDay = {};
  readings.forEach(r => {
    const day = dayjs(r.timestamp).format('dd');
    if (!byDay[day]) byDay[day] = [];
    byDay[day].push(r.value);
  });

  const days = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  const maxVal = 25; // display max

  return (
    <View style={styles.sparklineContainer}>
      {days.map(day => {
        const dayReadings = byDay[day] ?? [];
        const avg = dayReadings.length ? dayReadings.reduce((s, v) => s + v, 0) / dayReadings.length : 0;
        const heightPct = avg / maxVal;

        return (
          <View key={day} style={styles.sparklineBar}>
            <Text style={styles.sparklineValue}>{avg ? avg.toFixed(0) : ''}</Text>
            <View style={styles.sparklineTrack}>
              <View style={[
                styles.sparklineFill,
                {
                  height: `${heightPct * 100}%`,
                  backgroundColor: avg > 15 ? '#E24B4A' : avg > 12 ? '#C4956A' : '#1D9E75',
                }
              ]} />
            </View>
            <Text style={styles.sparklineDay}>{day}</Text>
          </View>
        );
      })}
    </View>
  );
}

// Helpers
function computeTrend(readings) {
  if (readings.length < 4) {
    return { improving: false, headline: "Building your baseline", detail: "Keep measuring — 7+ readings unlock trend analysis", weeklyChange: null };
  }
  const half = Math.floor(readings.length / 2);
  const recent = readings.slice(0, half).map(r => r.value);
  const older = readings.slice(half).map(r => r.value);
  const recentAvg = recent.reduce((s, v) => s + v, 0) / recent.length;
  const olderAvg = older.reduce((s, v) => s + v, 0) / older.length;
  const pctChange = ((recentAvg - olderAvg) / olderAvg * 100).toFixed(1);
  const improving = parseFloat(pctChange) < 0;

  return {
    improving,
    headline: improving ? `Cortisol trending down ${Math.abs(pctChange)}%` : `Cortisol stable`,
    detail: improving
      ? "Your interventions are working. Average cortisol is lower than last week."
      : "Consistent is good. Keep your habit streak to drive further reduction.",
    weeklyChange: pctChange,
  };
}

function buildLocalReport(readings) {
  const cortisol = readings.filter(r => r.type === 'cortisol');
  const procedures = readings.filter(r => r.type === 'procedure');
  const values = cortisol.map(r => r.value);
  const avg = values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;

  const byActivity = {};
  procedures.forEach(p => {
    if (!byActivity[p.activity]) byActivity[p.activity] = [];
    if (p.preCortisol && p.postCortisol) {
      byActivity[p.activity].push((p.postCortisol - p.preCortisol) / p.preCortisol * 100);
    }
  });

  const topInterventions = Object.entries(byActivity).map(([act, deltas]) => ({
    activity: act,
    avgDeltaPct: deltas.reduce((s, v) => s + v, 0) / deltas.length,
    count: deltas.length,
  })).sort((a, b) => a.avgDeltaPct - b.avgDeltaPct);

  return {
    summary: { avgCortisol: avg, readingsCount: cortisol.length, interventionsCount: procedures.length },
    topInterventions,
    readings: cortisol.map(r => ({ value: r.value, timestamp: r.timestamp })),
  };
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1, paddingHorizontal: 20 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#888780', marginTop: 12, fontSize: 13 },
  header: { paddingTop: 20, paddingBottom: 16 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: '#888780', marginTop: 4 },
  trendCard: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 2, borderRadius: 16, padding: 16, marginBottom: 14,
    backgroundColor: '#fff',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 8, elevation: 2,
  },
  trendIcon: { fontSize: 32, marginRight: 14 },
  trendText: { flex: 1 },
  trendTitle: { fontSize: 16, fontWeight: '600', color: '#2C2C2A' },
  trendDetail: { fontSize: 13, color: '#5F5E5A', marginTop: 4 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  statCard: {
    width: '47%', backgroundColor: '#fff', borderRadius: 14, padding: 14,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  statValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  statValue: { fontSize: 24, fontWeight: '800' },
  statUnit: { fontSize: 11, color: '#888780' },
  statLabel: { fontSize: 12, fontWeight: '600', color: '#2C2C2A', marginTop: 4 },
  statNote: { fontSize: 11, color: '#888780' },
  chartCard: {
    backgroundColor: '#fff', borderRadius: 20, padding: 20, marginBottom: 14,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 10, elevation: 2,
  },
  sectionLabel: {
    fontSize: 10, fontWeight: '600', letterSpacing: 2,
    color: '#888780', textTransform: 'uppercase', marginBottom: 14,
  },
  sparklineContainer: { flexDirection: 'row', alignItems: 'flex-end', height: 100, gap: 4 },
  sparklineBar: { flex: 1, alignItems: 'center' },
  sparklineValue: { fontSize: 9, color: '#888780', marginBottom: 3 },
  sparklineTrack: { width: '100%', height: 70, backgroundColor: '#F3F1EC', borderRadius: 4, justifyContent: 'flex-end', overflow: 'hidden' },
  sparklineFill: { width: '100%', borderRadius: 4 },
  sparklineDay: { fontSize: 10, color: '#888780', marginTop: 4 },
  interventionRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  rankBadge: { width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  rankText: { fontSize: 11, fontWeight: '700', color: '#fff' },
  interventionInfo: { flex: 1 },
  interventionActivity: { fontSize: 15, fontWeight: '600', color: '#2C2C2A', textTransform: 'capitalize' },
  interventionCount: { fontSize: 12, color: '#888780' },
  interventionDelta: { fontSize: 18, fontWeight: '700' },
  insightCard: {
    backgroundColor: '#FFF5EB', borderRadius: 16, padding: 18, marginBottom: 14,
  },
  insightLabel: { fontSize: 10, fontWeight: '600', color: '#C4956A', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
  insightText: { fontSize: 14, color: '#5F5E5A', lineHeight: 22 },
  exportCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 20, marginBottom: 14,
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06, shadowRadius: 10, elevation: 2,
  },
  exportTitle: { fontSize: 15, fontWeight: '600', color: '#2C2C2A', marginBottom: 6 },
  exportSubtitle: { fontSize: 13, color: '#5F5E5A', lineHeight: 20, marginBottom: 14 },
  exportButtons: { flexDirection: 'row', gap: 10 },
  exportBtn: {
    flex: 1, backgroundColor: '#8B6B4A', borderRadius: 12,
    paddingVertical: 12, alignItems: 'center',
  },
  exportBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  exportBtnSecondary: { backgroundColor: '#F3F1EC' },
  exportBtnSecondaryText: { color: '#2C2C2A', fontSize: 14, fontWeight: '500' },
});
