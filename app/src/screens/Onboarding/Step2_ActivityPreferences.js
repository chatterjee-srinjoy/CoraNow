import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, ScrollView,
  StyleSheet, SafeAreaView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const ACTIVITIES = [
  { id: 'walk', label: 'Walking outdoors', icon: '🚶‍♀️', desc: '15-30 min, shown to reduce cortisol 10-15%' },
  { id: 'run', label: 'Running / jogging', icon: '🏃‍♀️', desc: 'Moderate intensity, 20-30 min' },
  { id: 'yoga', label: 'Yoga / stretching', icon: '🧘‍♀️', desc: 'Gentle movement and breath' },
  { id: 'breathwork', label: 'Guided breathwork', icon: '🫁', desc: '4-7-8 breathing, vagus nerve activation' },
  { id: 'music', label: 'Listening to music', icon: '🎵', desc: 'Calming playlists, proven cortisol effect' },
  { id: 'journal', label: 'Journaling', icon: '📓', desc: '5-10 min free writing' },
  { id: 'meditation', label: 'Meditation', icon: '🌿', desc: 'Mindfulness or body scan' },
  { id: 'dance', label: 'Dancing', icon: '💃', desc: 'Joyful movement' },
  { id: 'friend', label: 'Call or text a friend', icon: '💬', desc: 'Social connection lowers cortisol' },
  { id: 'break', label: 'Screen break + tea', icon: '☕', desc: 'Step away, rest your eyes' },
];

export default function Step2_ActivityPreferences({ navigation, route }) {
  const [selected, setSelected] = useState(new Set());
  const prevData = route?.params?.data ?? {};

  function toggleActivity(id) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  }

  function handleNext() {
    navigation.navigate('Step3', {
      data: { ...prevData, favoriteActivities: Array.from(selected) }
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.progress}>
          {[1,2,3,4,5].map(i => (
            <View key={i} style={[styles.dot, i <= 2 ? styles.dotActive : styles.dotInactive]} />
          ))}
        </View>

        <Text style={styles.stepLabel}>STEP 2 OF 5</Text>
        <Text style={styles.title}>What activities do you enjoy?</Text>
        <Text style={styles.subtitle}>
          Cora only suggests things you actually like. Select everything that resonates — even a little.
        </Text>

        <View style={styles.grid}>
          {ACTIVITIES.map(activity => {
            const isSelected = selected.has(activity.id);
            return (
              <TouchableOpacity
                key={activity.id}
                style={[styles.activityCard, isSelected && styles.activityCardSelected]}
                onPress={() => toggleActivity(activity.id)}
                activeOpacity={0.75}
              >
                <Text style={styles.activityCardIcon}>{activity.icon}</Text>
                <Text style={[styles.activityCardLabel, isSelected && styles.activityCardLabelSelected]}>
                  {activity.label}
                </Text>
                <Text style={styles.activityCardDesc}>{activity.desc}</Text>
                {isSelected && <View style={styles.checkBadge}><Text style={styles.checkText}>✓</Text></View>}
              </TouchableOpacity>
            );
          })}
        </View>

        {selected.size > 0 && (
          <Text style={styles.selectionCount}>
            {selected.size} selected — Cora will only suggest these
          </Text>
        )}

        <TouchableOpacity
          style={[styles.nextBtn, selected.size === 0 && styles.nextBtnDisabled]}
          onPress={handleNext}
          disabled={selected.size === 0}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={selected.size > 0 ? ['#C4956A', '#8B6B4A'] : ['#E0DED6', '#E0DED6']}
            style={styles.nextBtnGradient}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
          >
            <Text style={[styles.nextBtnText, selected.size === 0 && { color: '#888780' }]}>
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
  grid: { gap: 10 },
  activityCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 16,
    borderWidth: 2, borderColor: '#E0DED6',
    shadowColor: '#2C2C2A', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04, shadowRadius: 6, elevation: 2,
  },
  activityCardSelected: { borderColor: '#C4956A', backgroundColor: '#FFF5EB' },
  activityCardIcon: { fontSize: 28, marginBottom: 6 },
  activityCardLabel: { fontSize: 15, fontWeight: '600', color: '#2C2C2A', marginBottom: 4 },
  activityCardLabelSelected: { color: '#8B6B4A' },
  activityCardDesc: { fontSize: 12, color: '#888780', lineHeight: 18 },
  checkBadge: {
    position: 'absolute', top: 12, right: 12,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#C4956A', justifyContent: 'center', alignItems: 'center',
  },
  checkText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  selectionCount: { fontSize: 13, color: '#8B6B4A', textAlign: 'center', marginTop: 16, marginBottom: 8 },
  nextBtn: { borderRadius: 16, overflow: 'hidden', marginTop: 16 },
  nextBtnDisabled: {},
  nextBtnGradient: { paddingVertical: 18, alignItems: 'center' },
  nextBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
