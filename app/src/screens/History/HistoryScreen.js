import React, { useContext } from 'react';
import {
  View, Text, FlatList, StyleSheet, SafeAreaView
} from 'react-native';
import { UserContext } from '../../context/UserContext';
import dayjs from 'dayjs';

export default function HistoryScreen() {
  const { readings, user } = useContext(UserContext);
  const personalMean = user?.baselineMean ?? 12.5;

  function renderReading({ item }) {
    const isElevated = item.value > personalMean * 1.15;
    const isProcedure = item.type === 'procedure';
    const statusColor = isProcedure ? '#7F77DD' : isElevated ? '#E24B4A' : '#1D9E75';

    return (
      <View style={styles.card}>
        <View style={[styles.indicator, { backgroundColor: statusColor }]} />
        <View style={styles.cardContent}>
          <View style={styles.cardTop}>
            <Text style={styles.value}>
              {item.value?.toFixed(1)} <Text style={styles.unit}>ng/mL</Text>
            </Text>
            {isProcedure && item.preCortisol && (
              <View style={[styles.deltaBadge, { backgroundColor: '#E1F5EE' }]}>
                <Text style={styles.deltaText}>
                  {((item.postCortisol - item.preCortisol) / item.preCortisol * 100).toFixed(0)}%
                </Text>
              </View>
            )}
            {!isProcedure && (
              <View style={[styles.qualityBadge, { backgroundColor: isElevated ? '#FCEBEB' : '#E1F5EE' }]}>
                <Text style={[styles.qualityText, { color: statusColor }]}>
                  {isElevated ? 'Elevated' : 'In range'}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.cardBottom}>
            <Text style={styles.timestamp}>
              {dayjs(item.timestamp).format('MMM D · h:mm A')}
            </Text>
            {isProcedure && (
              <Text style={styles.activity}>
                After {item.activity} · {item.duration ?? 15} min
              </Text>
            )}
          </View>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>History</Text>
        <Text style={styles.subtitle}>{readings.length} readings</Text>
      </View>
      {readings.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyIcon}>--</Text>
          <Text style={styles.emptyText}>No readings yet</Text>
          <Text style={styles.emptySubtext}>Take your first measurement to start tracking</Text>
        </View>
      ) : (
        <FlatList
          data={readings}
          keyExtractor={(item, i) => item.fhirId ?? `reading-${i}`}
          renderItem={renderReading}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  header: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 12 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5 },
  subtitle: { fontSize: 13, color: '#888780', marginTop: 4 },
  list: { paddingHorizontal: 20, paddingBottom: 32 },
  card: {
    flexDirection: 'row', backgroundColor: '#fff', borderRadius: 14,
    marginBottom: 8, overflow: 'hidden',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  indicator: { width: 4 },
  cardContent: { flex: 1, padding: 14 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  value: { fontSize: 18, fontWeight: '700', color: '#2C2C2A' },
  unit: { fontSize: 13, fontWeight: '400', color: '#888780' },
  qualityBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  qualityText: { fontSize: 11, fontWeight: '600' },
  deltaBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  deltaText: { fontSize: 11, fontWeight: '700', color: '#1D9E75' },
  cardBottom: { marginTop: 6 },
  timestamp: { fontSize: 12, color: '#888780' },
  activity: { fontSize: 12, color: '#7F77DD', fontWeight: '500', marginTop: 2 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingBottom: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { fontSize: 18, fontWeight: '600', color: '#2C2C2A' },
  emptySubtext: { fontSize: 14, color: '#888780', marginTop: 6 },
});
