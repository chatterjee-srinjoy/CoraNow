import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const DIAGNOSIS_OPTIONS = [
  { id: 'pcos', label: 'PCOS / PCOD', icon: '🩺' },
  { id: 'suspected', label: 'Suspected but undiagnosed', icon: '🔍' },
  { id: 'other_hormonal', label: 'Other hormonal condition', icon: '⚕️' },
  { id: 'stress', label: 'High stress / cortisol concerns', icon: '😰' },
];

const DURATION_OPTIONS = [
  { id: 'recent', label: 'Less than 6 months' },
  { id: 'moderate', label: '6 months – 2 years' },
  { id: 'long', label: '2+ years' },
];

export default function Step1_ClinicalContext({ navigation }) {
  const [diagnosis, setDiagnosis] = useState(null);
  const [duration, setDuration] = useState(null);

  function handleNext() {
    navigation.navigate('Step2', {
      data: { diagnosis, diagnosisDuration: duration }
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progress}>
          {[1,2,3,4,5].map(i => (
            <View key={i} style={[styles.dot, i <= 1 ? styles.dotActive : styles.dotInactive]} />
          ))}
        </View>

        <Text style={styles.stepLabel}>STEP 1 OF 5</Text>
        <Text style={styles.title}>Tell us about you</Text>
        <Text style={styles.subtitle}>
          This helps Cora personalize your cortisol insights and recommendations.
        </Text>

        <Text style={styles.sectionTitle}>What brought you here?</Text>
        {DIAGNOSIS_OPTIONS.map(opt => (
          <TouchableOpacity
            key={opt.id}
            style={[styles.optionCard, diagnosis === opt.id && styles.optionSelected]}
            onPress={() => setDiagnosis(opt.id)}
            activeOpacity={0.75}
          >
            <Text style={styles.optionIcon}>{opt.icon}</Text>
            <Text style={[styles.optionLabel, diagnosis === opt.id && styles.optionLabelSelected]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}

        {diagnosis && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 24 }]}>How long ago?</Text>
            <View style={styles.chipRow}>
              {DURATION_OPTIONS.map(opt => (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.chip, duration === opt.id && styles.chipSelected]}
                  onPress={() => setDuration(opt.id)}
                >
                  <Text style={[styles.chipText, duration === opt.id && styles.chipTextSelected]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <TouchableOpacity
          style={[styles.nextBtn, !diagnosis && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!diagnosis}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={diagnosis ? ['#C4956A', '#8B6B4A'] : ['#E0DED6', '#E0DED6']}
            style={styles.nextBtnGradient}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            <Text style={[styles.nextBtnText, !diagnosis && { color: '#888780' }]}>
              Continue →
            </Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 32 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1, paddingHorizontal: 24 },
  progress: { flexDirection: 'row', gap: 6, paddingTop: 20, paddingBottom: 8 },
  dot: { width: 24, height: 4, borderRadius: 2 },
  dotActive: { backgroundColor: '#C4956A' },
  dotInactive: { backgroundColor: '#E0DED6' },
  stepLabel: { fontSize: 11, color: '#888780', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8 },
  title: { fontSize: 26, fontWeight: '700', color: '#2C2C2A', letterSpacing: -0.5, marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#5F5E5A', lineHeight: 22, marginBottom: 24 },
  sectionTitle: { fontSize: 15, fontWeight: '600', color: '#2C2C2A', marginBottom: 12 },
  optionCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 10,
    borderWidth: 2, borderColor: '#E0DED6',
  },
  optionSelected: { borderColor: '#C4956A', backgroundColor: '#FFF5EB' },
  optionIcon: { fontSize: 24 },
  optionLabel: { fontSize: 15, fontWeight: '500', color: '#2C2C2A' },
  optionLabelSelected: { color: '#8B6B4A' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 20,
    backgroundColor: '#F3F1EC', borderWidth: 1.5, borderColor: '#E0DED6',
  },
  chipSelected: { borderColor: '#C4956A', backgroundColor: '#FFF5EB' },
  chipText: { fontSize: 13, fontWeight: '500', color: '#5F5E5A' },
  chipTextSelected: { color: '#8B6B4A' },
  nextBtn: { borderRadius: 16, overflow: 'hidden', marginTop: 32 },
  nextBtnDisabled: {},
  nextBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  nextBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
