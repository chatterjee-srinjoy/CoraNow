/**
 * SensorSimulator.js
 *
 * Simulates the Cora USB-C cortisol biosensor for the hackathon demo.
 *
 * What the real device would do:
 * - Run electrochemical impedance spectroscopy (EIS) at 100 Hz
 * - MIP layer binds cortisol molecules, impedance changes proportionally
 * - 3-electrode array (Au working, Pt counter, Ag/AgCl reference)
 * - ADC maps impedance delta → cortisol concentration via pre-calibrated curve
 * - Detection limit: ~0.5 ng/mL, dynamic range: 1-30 ng/mL (covers salivary range)
 *
 * What this simulator does:
 * - Generates physiologically plausible cortisol values
 * - Follows circadian cortisol rhythm (CAR peak at 30min post-waking, nadir at midnight)
 * - Adds Gaussian noise matching real MIP sensor CV (~8%)
 * - Simulates post-intervention reduction (8-18% based on activity type)
 * - Flags degraded strips (5% probability for demo realism)
 */

// Published cortisol awakening response curve parameters for PCOS women
// (normalized salivary cortisol ng/mL by hour)
const CIRCADIAN_CURVE = {
  0: 3.2,   // midnight nadir
  1: 2.8,
  2: 2.5,
  3: 2.4,
  4: 2.6,
  5: 3.8,
  6: 8.2,   // rise begins ~2h before waking
  7: 14.5,  // CAR peak (assuming 7am wake)
  8: 16.8,  // post-CAR peak (30min after waking) — elevated in PCOS
  9: 15.2,
  10: 13.4,
  11: 11.8,
  12: 10.2,
  13: 9.1,
  14: 8.3,
  15: 7.6,
  16: 6.9,
  17: 6.4,
  18: 5.8,
  19: 5.2,
  20: 4.7,
  21: 4.2,
  22: 3.9,
  23: 3.5,
};

// Intervention effect sizes based on published RCTs
const INTERVENTION_EFFECTS = {
  walk: { mean: -0.132, sd: 0.04 },        // Frontiers Endo 2022: -13.2% mean
  run: { mean: -0.158, sd: 0.05 },
  yoga: { mean: -0.098, sd: 0.03 },
  breathwork: { mean: -0.081, sd: 0.025 }, // Frontiers Psych 2017: -8.1%
  music: { mean: -0.062, sd: 0.02 },       // PLOS ONE 2013: -6.2%
  meditation: { mean: -0.075, sd: 0.03 },
  journal: { mean: -0.045, sd: 0.02 },
  dance: { mean: -0.110, sd: 0.04 },
  friend: { mean: -0.055, sd: 0.025 },
  break: { mean: -0.038, sd: 0.015 },
};

class SensorSimulator {
  /**
   * Run the impedance baseline check before measurement.
   * In real hardware: checks that strip is properly wetted + impedance in calibrated range.
   * Here: 95% pass rate for demo reliability.
   */
  runBaselineCheck() {
    const pass = Math.random() > 0.05;
    if (pass) {
      return { passed: true, baselineImpedance: 4820 + (Math.random() - 0.5) * 200 };
    }
    const reasons = [
      'Strip baseline outside calibrated range. Please use a fresh strip.',
      'Insufficient saliva detected. Re-apply sample and wait 30 seconds.',
      'Temperature outside operating range (18-35°C). Move to a warmer environment.',
    ];
    return {
      passed: false,
      reason: reasons[Math.floor(Math.random() * reasons.length)],
    };
  }

  /**
   * Simulate a cortisol reading.
   *
   * @param {object} params
   * @param {string} params.userId
   * @param {number} params.baselineMean - User's personal baseline mean (ng/mL)
   * @param {number} params.timeOfDay - Current hour (0-23)
   * @param {boolean} params.isPostIntervention - True if measuring after an intervention
   * @param {number|null} params.preCortisol - Pre-intervention reading (for post measurement)
   * @param {string|null} params.activityType - Type of intervention just completed
   */
  simulate({ userId, baselineMean = 12.5, timeOfDay, isPostIntervention = false, preCortisol = null, activityType = 'walk' }) {
    let value;

    if (isPostIntervention && preCortisol) {
      // Post-intervention: apply effect size reduction
      const effect = INTERVENTION_EFFECTS[activityType] ?? INTERVENTION_EFFECTS.walk;
      const delta = this._sampleNormal(effect.mean, effect.sd);
      value = preCortisol * (1 + delta);
    } else {
      // Baseline measurement: use circadian curve + personal baseline scaling
      const populationMean = CIRCADIAN_CURVE[timeOfDay] ?? 10;
      const personalScale = baselineMean / 12.5; // scale to personal baseline
      const circadianValue = populationMean * personalScale;

      // Add sensor noise (Gaussian, CV ~8%)
      value = this._sampleNormal(circadianValue, circadianValue * 0.08);
    }

    // Clamp to physiological range
    value = Math.max(1.0, Math.min(35.0, value));

    return {
      value: +value.toFixed(1),
      timestamp: new Date().toISOString(),
      quality: this._assessQuality(value),
      sensorId: 'CORA-SIM-001',
      stripLot: 'LOT2026-04-A',
    };
  }

  /**
   * Generate a realistic 7-day cortisol history for a new user.
   * Used to pre-populate IRIS for demo patients.
   */
  generateHistory({ userId, baselineMean, daysBack = 7, measurementsPerDay = 3 }) {
    const readings = [];
    const measureTimes = [8, 12, 17]; // morning, noon, afternoon

    for (let day = daysBack; day >= 1; day--) {
      const date = new Date();
      date.setDate(date.getDate() - day);

      measureTimes.forEach(hour => {
        date.setHours(hour, Math.floor(Math.random() * 30), 0, 0);
        const reading = this.simulate({ userId, baselineMean, timeOfDay: hour });
        readings.push({ ...reading, timestamp: date.toISOString() });
      });
    }

    return readings;
  }

  _sampleNormal(mean, sd) {
    // Box-Muller transform
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * sd;
  }

  _assessQuality(value) {
    if (value < 1.5 || value > 28) return 'BORDERLINE';
    return 'GOOD';
  }
}

export default new SensorSimulator();
