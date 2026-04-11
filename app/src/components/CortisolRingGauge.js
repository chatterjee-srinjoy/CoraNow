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

  let arcColor = '#5CB89A';
  if (value && mean) {
    const ratio = value / mean;
    if (ratio > 1.3) arcColor = '#D8636F';
    else if (ratio > 1.1) arcColor = '#E8A87C';
  }

  const meanAngle = meanPct * 360 - 90;
  const meanX = CENTER + RADIUS * Math.cos((meanAngle * Math.PI) / 180);
  const meanY = CENTER + RADIUS * Math.sin((meanAngle * Math.PI) / 180);

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
        <Circle
          cx={CENTER} cy={CENTER} r={RADIUS}
          stroke="#E9E4F0" strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeLinecap="round"
        />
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
        {mean && (
          <Circle
            cx={meanX} cy={meanY} r={5}
            fill="#6B4F6D"
          />
        )}
      </Svg>
    </View>
  );
}
