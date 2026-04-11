import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const UserContext = createContext(null);

export function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
  const [hasCompletedSurvey, setHasCompletedSurvey] = useState(false);
  const [readings, setReadings] = useState([]);
  const [latestReading, setLatestReading] = useState(null);
  const [activeNudge, setActiveNudge] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadStoredUser();
  }, []);

  async function loadStoredUser() {
    try {
      const storedUser = await AsyncStorage.getItem('cora_user');
      const onboarded = await AsyncStorage.getItem('cora_onboarded');
      const storedReadings = await AsyncStorage.getItem('cora_readings');
      const surveyPrefs = await AsyncStorage.getItem('coraUserPreferences');

      if (storedUser) setUser(JSON.parse(storedUser));
      if (onboarded === 'true') setHasCompletedOnboarding(true);
      if (storedReadings) {
        const parsed = JSON.parse(storedReadings);
        setReadings(parsed);
        if (parsed.length > 0) setLatestReading(parsed[0]);
      }
      if (surveyPrefs) setHasCompletedSurvey(true);
    } catch (e) {
      console.error('Failed to load stored user:', e);
    } finally {
      setIsLoading(false);
    }
  }

  function completeSurvey() {
    setHasCompletedSurvey(true);
  }

  async function completeOnboarding(userData, preferences) {
    setUser(userData);
    setHasCompletedOnboarding(true);
    await AsyncStorage.setItem('cora_user', JSON.stringify(userData));
    await AsyncStorage.setItem('cora_onboarded', 'true');

    if (preferences) {
      await AsyncStorage.setItem('coraUserPreferences', JSON.stringify(preferences));
      setHasCompletedSurvey(true);
    }

    const storedReadings = await AsyncStorage.getItem('cora_readings');
    if (!storedReadings || JSON.parse(storedReadings).length < 3) {
      await seedDemoData(userData);
    }
  }

  async function seedDemoData(userData) {
    const baseline = userData.baselineMean ?? 13.8;
    const now = new Date();
    const seeded = [];
    const circadian = { 8: 1.35, 12: 1.0, 17: 0.78 };
    const hours = [8, 12, 17];

    for (let day = 7; day >= 1; day--) {
      const date = new Date(now);
      date.setDate(date.getDate() - day);
      for (const hour of hours) {
        date.setHours(hour, Math.floor(Math.random() * 40), 0, 0);
        const mult = circadian[hour] ?? 1.0;
        const noise = (Math.random() - 0.5) * baseline * 0.16;
        const value = Math.max(2, +(baseline * mult + noise).toFixed(1));
        seeded.push({
          type: 'cortisol',
          value,
          timestamp: date.toISOString(),
          quality: 'GOOD',
        });
      }

      if (Math.random() > 0.3) {
        const activities = userData.favoriteActivities ?? ['walk', 'breathwork'];
        const activity = activities[Math.floor(Math.random() * activities.length)];
        const pre = +(baseline * 1.2 + (Math.random() - 0.5) * 3).toFixed(1);
        const reduction = 0.08 + Math.random() * 0.10;
        const post = +(pre * (1 - reduction)).toFixed(1);
        date.setHours(14, Math.floor(Math.random() * 30), 0, 0);
        seeded.push({
          type: 'procedure',
          value: post,
          timestamp: date.toISOString(),
          preCortisol: pre,
          postCortisol: post,
          activity,
          duration: { walk: 15, breathwork: 8, music: 10, yoga: 20, run: 20 }[activity] ?? 15,
        });
      }
    }

    // Add today's reading at 18.2 ng/mL for demo
    seeded.push({
      type: 'cortisol',
      value: 18.2,
      timestamp: new Date().toISOString(),
      quality: 'GOOD',
    });

    seeded.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    setReadings(seeded);
    if (seeded.length > 0) setLatestReading(seeded[0]);
    await AsyncStorage.setItem('cora_readings', JSON.stringify(seeded));
  }

  async function addReading(reading) {
    const updated = [reading, ...readings].slice(0, 200);
    setReadings(updated);
    setLatestReading(reading);
    await AsyncStorage.setItem('cora_readings', JSON.stringify(updated));
  }

  async function resetForDemo() {
    await AsyncStorage.clear();
    setUser(null);
    setHasCompletedOnboarding(false);
    setHasCompletedSurvey(false);
    setReadings([]);
    setLatestReading(null);
    setActiveNudge(null);
  }

  return (
    <UserContext.Provider value={{
      user,
      hasCompletedOnboarding,
      hasCompletedSurvey,
      readings,
      latestReading,
      activeNudge,
      setActiveNudge,
      isLoading,
      completeOnboarding,
      completeSurvey,
      addReading,
      resetForDemo,
    }}>
      {children}
    </UserContext.Provider>
  );
}
