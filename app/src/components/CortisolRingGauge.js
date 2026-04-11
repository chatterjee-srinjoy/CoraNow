/**
 * CortisolRingGauge.js
 *
 * Animated ring gauge showing current cortisol vs personal baseline.
 * Color-coded: green (in range), amber (slightly elevated), red (elevated).
 * The arc fills proportionally from 0 to max (30 ng/mL).
 *
 * Uses react-native-svg for the arc drawing.
 */

import React, { useEffect, useRef } from 'react';
import { View, Animated } from 'react-native';
import { Svg, Circle, G } from 'react-native-svg';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 160;
const RADIUS = 60;
const STROKE_WIDTH = 12;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const CENTER = SIZE / 2;

export default function CortisolRingGauge({ value, mean, max = 30 }) {
  const animProgress = useRef(new Animated.Value(0)).current;

  const fillPct = value ? Math.min(value / max, 1) : 0;
  const meanPct = mean ? Math.min(mean / max, 1) : 0;

  useEffect(() => {
    Animated.timing(animProgress, {
      toValue: fillPct,
      duration: 1000,
      useNativeDriver: false,
    }).start();
  }, [fillPct]);

  const strokeDashoffset = animProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [CIRCUMFERENCE, 0],
  });

  // Color based on deviation from mean
  let arcColor = '#1D9E75'; // green = in range
  if (value && mean) {
    const ratio = value / mean;
    if (ratio > 1.3) arcColor = '#E24B4A';       // red = very elevated
    else if (ratio > 1.1) arcColor = '#C4956A';   // amber = slightly elevated
  }

  // Mean marker position on the arc
  const meanAngle = meanPct * 360 - 90; // degrees, -90 so 0% = top
  const meanX = CENTER + RADIUS * Math.cos((meanAngle * Math.PI) / 180);
  const meanY = CENTER + RADIUS * Math.sin((meanAngle * Math.PI) / 180);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        {/* Background track */}
        <Circle
          cx={CENTER} cy={CENTER} r={RADIUS}
          stroke="#F3F1EC" strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeLinecap="round"
        />
        {/* Animated fill arc */}
        <AnimatedCircle
          cx={CENTER} cy={CENTER} r={RADIUS}
          stroke={arcColor}
          strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={strokeDashoffset}
          transform={`rotate(-90, ${CENTER}, ${CENTER})`}
        />
        {/* Mean marker — small dot on track */}
        {mean && (
          <Circle
            cx={meanX} cy={meanY} r={5}
            fill="#8B6B4A"
          />
        )}
      </Svg>
    </View>
  );
}
