import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const CHRONOTYPES = [
  { id: 'morning', label: 'Early bird', icon: '🌅', desc: 'Best energy before noon' },
  { id: 'midday', label: 'Midday peak', icon: '☀️', desc: 'Hit your stride by 11 AM' },
  { id: 'evening', label: 'Night owl', icon: '🌙', desc: 'Most productive later in the day' },
];

const ENVIRONMENTS = [
  { id: 'outdoor', label: 'Outdoors', icon: '🌳' },
  { id: 'indoor', label: 'Indoor / at home', icon: '🏠' },
  { id: 'both', label: 'No preference', icon: '✨' },
];

export default function Step3_SchedulePreferences({ navigation, route }) {
  const [chronotype, setChronotype] = useState(null);
  const [environment, setEnvironment] = useState(null);
  const prevData = route?.params?.data ?? {};

  function handleNext() {
    navigation.navigate('Step4', {
      data: { ...prevData, chronotype, environment }
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progress}>
          {[1,2,3,4,5].map(i => (
            <View key={i} style={[styles.dot, i <= 3 ? styles.dotActive : styles.dotInactive]} />
          ))}
        </View>

        <Text style={styles.stepLabel}>STEP 3 OF 5</Text>
        <Text style={styles.title}>When do you feel best?</Text>
        <Text style={styles.subtitle}>
          Cora times interventions to match your natural rhythm.
        </Text>

        <Text style={styles.sectionTitle}>Your chronotype</Text>
        {CHRONOTYPES.map(opt => (
          <TouchableOpacity
            key={opt.id}
            style={[styles.optionCard, chronotype === opt.id && styles.optionSelected]}
            onPress={() => setChronotype(opt.id)}
            activeOpacity={0.75}
          >
            <Text style={styles.optionIcon}>{opt.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={[styles.optionLabel, chronotype === opt.id && styles.optionLabelSelected]}>
                {opt.label}
              </Text>
              <Text style={styles.optionDesc}>{opt.desc}</Text>
            </View>
          </TouchableOpacity>
        ))}

        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Preferred environment</Text>
        <View style={styles.chipRow}>
          {ENVIRONMENTS.map(opt => (
            <TouchableOpacity
              key={opt.id}
              style={[styles.envCard, environment === opt.id && styles.optionSelected]}
              onPress={() => setEnvironment(opt.id)}
            >
              <Text style={styles.envIcon}>{opt.icon}</Text>
              <Text style={[styles.envLabel, environment === opt.id && styles.optionLabelSelected]}>
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.nextBtn, !chronotype && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={!chronotype}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={chronotype ? ['#C4956A', '#8B6B4A'] : ['#E0DED6', '#E0DED6']}
            style={styles.nextBtnGradient}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            <Text style={[styles.nextBtnText, !chronotype && { color: '#888780' }]}>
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
  optionIcon: { fontSize: 28 },
  optionLabel: { fontSize: 15, fontWeight: '600', color: '#2C2C2A' },
  optionLabelSelected: { color: '#8B6B4A' },
  optionDesc: { fontSize: 12, color: '#888780', marginTop: 2 },
  chipRow: { flexDirection: 'row', gap: 10 },
  envCard: {
    flex: 1, alignItems: 'center', padding: 16, borderRadius: 14,
    backgroundColor: '#fff', borderWidth: 2, borderColor: '#E0DED6',
  },
  envIcon: { fontSize: 28, marginBottom: 6 },
  envLabel: { fontSize: 13, fontWeight: '500', color: '#5F5E5A' },
  nextBtn: { borderRadius: 16, overflow: 'hidden', marginTop: 32 },
  nextBtnDisabled: {},
  nextBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  nextBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
