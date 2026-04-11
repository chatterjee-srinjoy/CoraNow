/**
 * TodaysCurveChart.js
 *
 * Line chart showing today's cortisol readings vs expected circadian pattern.
 * Two lines:
 *   1. Actual readings (colored dots + line)
 *   2. Expected circadian curve (dashed grey)
 *
 * Uses react-native-svg for rendering (no Victory/Skia dependency needed).
 */

import React from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { Svg, Polyline, Circle, Line, Text as SvgText } from 'react-native-svg';
import dayjs from 'dayjs';

const W = Dimensions.get('window').width - 80; // chart width (inside card padding)
const H = 100;
const PADDING = { top: 10, right: 10, bottom: 24, left: 28 };

// Expected circadian curve for PCOS women (ng/mL by hour)
const EXPECTED_CURVE = {
  6: 8.0, 7: 14.0, 8: 16.5, 9: 15.0, 10: 13.2, 11: 11.5,
  12: 10.0, 13: 9.0, 14: 8.2, 15: 7.5, 16: 6.8, 17: 6.2,
  18: 5.8, 19: 5.2, 20: 4.7, 21: 4.2,
};

export default function TodaysCurveChart({ readings, personalMean }) {
  if (!readings || readings.length < 1) return null;

  const maxVal = 22; // display ceiling
  const minHour = 6;
  const maxHour = 21;
  const hourRange = maxHour - minHour;

  function toX(hour) {
    return PADDING.left + ((hour - minHour) / hourRange) * (W - PADDING.left - PADDING.right);
  }

  function toY(value) {
    return PADDING.top + (1 - value / maxVal) * (H - PADDING.top - PADDING.bottom);
  }

  // Build expected curve polyline
  const expectedPoints = Object.entries(EXPECTED_CURVE)
    .map(([h, v]) => `${toX(parseInt(h))},${toY(v * (personalMean / 12.5))}`)
    .join(' ');

  // Build actual readings polyline
  const sortedReadings = [...readings].sort((a, b) =>
    new Date(a.timestamp) - new Date(b.timestamp)
  );

  const actualPoints = sortedReadings
    .map(r => {
      const hour = dayjs(r.timestamp).hour() + dayjs(r.timestamp).minute() / 60;
      return `${toX(hour)},${toY(r.value)}`;
    })
    .join(' ');

  // Y-axis labels
  const yLabels = [0, 8, 14, 20];
  // X-axis labels
  const xLabels = [6, 9, 12, 15, 18, 21];

  return (
    <View>
      <Svg width={W} height={H + 10}>
        {/* Y-axis labels */}
        {yLabels.map(v => (
          <SvgText key={v} x={0} y={toY(v) + 4} fontSize={8} fill="#888780" textAnchor="start">
            {v}
          </SvgText>
        ))}

        {/* X-axis labels */}
        {xLabels.map(h => (
          <SvgText key={h} x={toX(h)} y={H + 8} fontSize={8} fill="#888780" textAnchor="middle">
            {h}
          </SvgText>
        ))}

        {/* Mean reference line */}
        <Line
          x1={PADDING.left} y1={toY(personalMean)}
          x2={W - PADDING.right} y2={toY(personalMean)}
          stroke="#E0DED6" strokeWidth={1} strokeDasharray="4,4"
        />

        {/* Expected circadian curve (dashed) */}
        {expectedPoints && (
          <Polyline
            points={expectedPoints}
            fill="none"
            stroke="#C4956A"
            strokeWidth={1.5}
            strokeDasharray="6,3"
            opacity={0.4}
          />
        )}

        {/* Actual readings line */}
        {sortedReadings.length >= 2 && (
          <Polyline
            points={actualPoints}
            fill="none"
            stroke="#8B6B4A"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Actual reading dots */}
        {sortedReadings.map((r, i) => {
          const hour = dayjs(r.timestamp).hour() + dayjs(r.timestamp).minute() / 60;
          const isElevated = r.value > personalMean * 1.15;
          return (
            <Circle
              key={i}
              cx={toX(hour)}
              cy={toY(r.value)}
              r={4}
              fill={isElevated ? '#E24B4A' : '#1D9E75'}
              stroke="#fff"
              strokeWidth={1.5}
            />
          );
        })}
      </Svg>

      {/* Legend */}
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDash, { backgroundColor: '#C4956A', opacity: 0.5 }]} />
          <Text style={styles.legendText}>Expected range</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#8B6B4A' }]} />
          <Text style={styles.legendText}>Your readings</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', gap: 16, marginTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDash: { width: 16, height: 2 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: '#888780' },
});
