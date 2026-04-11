import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const UserContext = createContext(null);

export function UserProvider({ children }) {
  const [user, setUser] = useState(null);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);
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

      if (storedUser) setUser(JSON.parse(storedUser));
      if (onboarded === 'true') setHasCompletedOnboarding(true);
      if (storedReadings) setReadings(JSON.parse(storedReadings));
    } catch (e) {
      console.error('Failed to load stored user:', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function completeOnboarding(userData) {
    setUser(userData);
    setHasCompletedOnboarding(true);
    await AsyncStorage.setItem('cora_user', JSON.stringify(userData));
    await AsyncStorage.setItem('cora_onboarded', 'true');
  }

  async function addReading(reading) {
    const updated = [reading, ...readings].slice(0, 200); // keep last 200
    setReadings(updated);
    setLatestReading(reading);
    await AsyncStorage.setItem('cora_readings', JSON.stringify(updated));
  }

  // For demo: reset everything
  async function resetForDemo() {
    await AsyncStorage.clear();
    setUser(null);
    setHasCompletedOnboarding(false);
    setReadings([]);
    setLatestReading(null);
    setActiveNudge(null);
  }

  return (
    <UserContext.Provider value={{
      user,
      hasCompletedOnboarding,
      readings,
      latestReading,
      activeNudge,
      setActiveNudge,
      isLoading,
      completeOnboarding,
      addReading,
      resetForDemo,
    }}>
      {children}
    </UserContext.Provider>
  );
}
