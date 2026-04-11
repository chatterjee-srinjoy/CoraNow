import React, { useState, useContext } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  SafeAreaView, ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserContext } from '../../context/UserContext';

const ACTIVITIES = [
  { key: 'walk', label: 'Walking' },
  { key: 'breathwork', label: 'Breathwork' },
  { key: 'music', label: 'Music' },
  { key: 'stretching', label: 'Stretching' },
  { key: 'journal', label: 'Journaling' },
  { key: 'coldwater', label: 'Cold water' },
];

const CHRONOTYPES = [
  { key: 'morning', label: 'Morning person' },
  { key: 'night', label: 'Night owl' },
  { key: 'between', label: 'Somewhere in between' },
];

const SLEEP_OPTIONS = [
  { key: 'poor', label: 'Poor' },
  { key: 'okay', label: 'Okay' },
  { key: 'great', label: 'Great' },
];

const STRESS_OPTIONS = [
  { key: 'Low', label: 'Low' },
  { key: 'Moderate', label: 'Moderate' },
  { key: 'High', label: 'High' },
];

export default function PreferenceSurveyScreen() {
  const { completeSurvey } = useContext(UserContext);
  const [activities, setActivities] = useState([]);
  const [chronotype, setChronotype] = useState(null);
  const [sleep, setSleep] = useState(null);
  const [stress, setStress] = useState(null);

  function toggleActivity(key) {
    setActivities(prev =>
      prev.includes(key) ? prev.filter(a => a !== key) : [...prev, key]
    );
  }

  const canSubmit = activities.length > 0 && chronotype && sleep && stress;

  async function handleSubmit() {
    const prefs = {
      activities,
      chronotype,
      sleepQuality: sleep,
      stressLevel: stress,
    };
    await AsyncStorage.setItem('coraUserPreferences', JSON.stringify(prefs));
    completeSurvey();
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>A few quick questions</Text>
        <Text style={styles.subtitle}>
          This helps Cora personalize your cortisol management plan.
        </Text>

        <Text style={styles.sectionTitle}>What activities help you unwind?</Text>
        <Text style={styles.sectionHint}>Select all that apply</Text>
        <View style={styles.chipRow}>
          {ACTIVITIES.map(a => (
            <TouchableOpacity
              key={a.key}
              style={[styles.chip, activities.includes(a.key) && styles.chipSelected]}
              onPress={() => toggleActivity(a.key)}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.chipText,
                activities.includes(a.key) && styles.chipTextSelected,
              ]}>
                {a.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>When do you feel most energized?</Text>
        {CHRONOTYPES.map(c => (
          <TouchableOpacity
            key={c.key}
            style={[styles.option, chronotype === c.key && styles.optionSelected]}
            onPress={() => setChronotype(c.key)}
            activeOpacity={0.7}
          >
            <View style={[styles.radio, chronotype === c.key && styles.radioSelected]}>
              {chronotype === c.key && <View style={styles.radioDot} />}
            </View>
            <Text style={[
              styles.optionText,
              chronotype === c.key && styles.optionTextSelected,
            ]}>
              {c.label}
            </Text>
          </TouchableOpacity>
        ))}

        <Text style={styles.sectionTitle}>How did you sleep last night?</Text>
        <View style={styles.pillRow}>
          {SLEEP_OPTIONS.map(s => (
            <TouchableOpacity
              key={s.key}
              style={[styles.pill, sleep === s.key && styles.pillSelected]}
              onPress={() => setSleep(s.key)}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.pillText,
                sleep === s.key && styles.pillTextSelected,
              ]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Typical stress level this week?</Text>
        <View style={styles.pillRow}>
          {STRESS_OPTIONS.map(s => (
            <TouchableOpacity
              key={s.key}
              style={[styles.pill, stress === s.key && styles.pillSelected]}
              onPress={() => setStress(s.key)}
              activeOpacity={0.7}
            >
              <Text style={[
                styles.pillText,
                stress === s.key && styles.pillTextSelected,
              ]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ height: 32 }} />

        <TouchableOpacity
          onPress={handleSubmit}
          activeOpacity={0.85}
          disabled={!canSubmit}
          style={{ opacity: canSubmit ? 1 : 0.5 }}
        >
          <LinearGradient
            colors={['#C4956A', '#8B6B4A']}
            style={styles.submitBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Text style={styles.submitBtnText}>Continue</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ height: 48 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FAFAF8' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 24 },

  title: {
    fontSize: 28, fontWeight: '700', color: '#2C2C2A',
    letterSpacing: -0.5, paddingTop: 48, marginBottom: 8,
  },
  subtitle: {
    fontSize: 15, color: '#888780', lineHeight: 22, marginBottom: 32,
  },

  sectionTitle: {
    fontSize: 17, fontWeight: '600', color: '#2C2C2A',
    marginTop: 28, marginBottom: 6,
  },
  sectionHint: {
    fontSize: 13, color: '#888780', marginBottom: 12,
  },

  chipRow: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4,
  },
  chip: {
    borderWidth: 1.5, borderColor: '#E0DED6', borderRadius: 20,
    paddingHorizontal: 18, paddingVertical: 10, backgroundColor: '#fff',
  },
  chipSelected: {
    borderColor: '#8B6B4A', backgroundColor: '#FFF5EB',
  },
  chipText: { fontSize: 15, color: '#5F5E5A', fontWeight: '500' },
  chipTextSelected: { color: '#8B6B4A', fontWeight: '600' },

  option: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16,
    backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1.5, borderColor: '#E0DED6',
    marginTop: 8,
  },
  optionSelected: {
    borderColor: '#8B6B4A', backgroundColor: '#FFF5EB',
  },
  radio: {
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: '#D0CEC6',
    marginRight: 12, justifyContent: 'center', alignItems: 'center',
  },
  radioSelected: { borderColor: '#8B6B4A' },
  radioDot: {
    width: 10, height: 10, borderRadius: 5, backgroundColor: '#8B6B4A',
  },
  optionText: { fontSize: 15, color: '#5F5E5A', fontWeight: '500' },
  optionTextSelected: { color: '#2C2C2A', fontWeight: '600' },

  pillRow: {
    flexDirection: 'row', gap: 10, marginTop: 8,
  },
  pill: {
    flex: 1, alignItems: 'center',
    paddingVertical: 14, borderRadius: 12,
    borderWidth: 1.5, borderColor: '#E0DED6', backgroundColor: '#fff',
  },
  pillSelected: {
    borderColor: '#8B6B4A', backgroundColor: '#FFF5EB',
  },
  pillText: { fontSize: 15, color: '#5F5E5A', fontWeight: '500' },
  pillTextSelected: { color: '#8B6B4A', fontWeight: '600' },

  submitBtn: {
    borderRadius: 16, paddingVertical: 18, alignItems: 'center',
  },
  submitBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
