import React, { useContext } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Svg, Path } from 'react-native-svg';

import { UserContext } from '../context/UserContext';

import WelcomeScreen from '../screens/Onboarding/WelcomeScreen';
import Step1_ClinicalContext from '../screens/Onboarding/Step1_ClinicalContext';
import Step2_ActivityPreferences from '../screens/Onboarding/Step2_ActivityPreferences';
import Step3_SchedulePreferences from '../screens/Onboarding/Step3_SchedulePreferences';
import Step4_IntegrationSetup from '../screens/Onboarding/Step4_IntegrationSetup';
import Step5_FirstMeasurement from '../screens/Onboarding/Step5_FirstMeasurement';
import PreferenceSurveyScreen from '../screens/Survey/PreferenceSurveyScreen';

import DashboardScreen from '../screens/Dashboard/DashboardScreen';
import MeasurementScreen from '../screens/Measurement/MeasurementScreen';
import HistoryScreen from '../screens/History/HistoryScreen';
import ReportScreen from '../screens/Report/ReportScreen';
import NudgeScreen from '../screens/Nudge/NudgeScreen';
import BreathingExerciseScreen from '../screens/Breathing/BreathingExerciseScreen';

import { COLORS } from '../theme/theme';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarStyle: {
          backgroundColor: COLORS.background,
          borderTopColor: COLORS.cardBorder,
          borderTopWidth: 1,
          paddingBottom: 8,
          paddingTop: 8,
          height: 70,
        },
        tabBarActiveTintColor: COLORS.plum,
        tabBarInactiveTintColor: COLORS.coolGray,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        headerShown: false,
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{ title: 'Home', tabBarIcon: ({ color }) => <HomeIcon color={color} /> }}
      />
      <Tab.Screen
        name="Measure"
        component={MeasurementScreen}
        options={{ title: 'Measure', tabBarIcon: ({ color }) => <MeasureIcon color={color} /> }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{ title: 'History', tabBarIcon: ({ color }) => <HistoryIcon color={color} /> }}
      />
      <Tab.Screen
        name="Report"
        component={ReportScreen}
        options={{ title: 'Report', tabBarIcon: ({ color }) => <ReportIcon color={color} /> }}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { hasCompletedOnboarding, hasCompletedSurvey } = useContext(UserContext);

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!hasCompletedOnboarding ? (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="Step1" component={Step1_ClinicalContext} />
            <Stack.Screen name="Step2" component={Step2_ActivityPreferences} />
            <Stack.Screen name="Step3" component={Step3_SchedulePreferences} />
            <Stack.Screen name="Step4" component={Step4_IntegrationSetup} />
            <Stack.Screen name="Step5" component={Step5_FirstMeasurement} />
          </>
        ) : !hasCompletedSurvey ? (
          <Stack.Screen name="Survey" component={PreferenceSurveyScreen} />
        ) : (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen
              name="Nudge"
              component={NudgeScreen}
              options={{
                presentation: 'modal',
                animation: 'slide_from_bottom',
              }}
            />
            <Stack.Screen
              name="BreathingExercise"
              component={BreathingExerciseScreen}
              options={{
                animation: 'fade',
              }}
            />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const HomeIcon = ({ color }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M3 9L12 2L21 9V20C21 20.5523 20.5523 21 20 21H15V15H9V21H4C3.44772 21 3 20.5523 3 20V9Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
  </Svg>
);

const MeasureIcon = ({ color }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M12 2C12 2 6 8 6 13C6 16.3137 8.68629 19 12 19C15.3137 19 18 16.3137 18 13C18 8 12 2 12 2Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Path d="M12 19V22" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    <Path d="M9 22H15" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    <Path d="M12 13L9 10" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

const HistoryIcon = ({ color }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M3 3V9H9" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M3.05 13A9 9 0 1 0 5 7.3L3 9" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M12 7V12L15 15" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

const ReportIcon = ({ color }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d="M14 2H6C5.44772 2 5 2.44772 5 3V21C5 21.5523 5.44772 22 6 22H18C18.5523 22 19 21.5523 19 21V7L14 2Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Path d="M14 2V7H19" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Path d="M9 12H15M9 16H13" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);
