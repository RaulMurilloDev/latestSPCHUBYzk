import { Standard } from './database';

export interface Measurement {
  id: number;
  ch_value: number;
  cw_value: number;
  tension_value: number;
  status: string;
  measured_at: string;
}

// Update AIAG rules to work with current Standard interface
export interface AIAGStandard {
  ch_nominal: number;
  ch_tol_min: number;
  ch_tol_max: number;
}

export function convertToAIAGStandard(standard: Standard): AIAGStandard {
  return {
    ch_nominal: standard.ch_nominal,
    ch_tol_min: standard.ch_tolerance_low,
    ch_tol_max: standard.ch_tolerance_high
  };
}

export interface AIAGViolation {
  rule: string;
  description: string;
  violatingPoints: number[];
  requiresCorrectiveAction: boolean;
}

export interface CapacityResult {
  cp: number;
  cpk: number;
  pp: number;
  ppk: number;
  status: 'compliant' | 'at_risk' | 'non_compliant';
  criticalProcess: boolean;
  requiresCorrectiveAction: boolean;
}

// AIAG/WECO Rules Implementation
export class AIAGRulesEngine {
  private static calculateControlLimits(measurements: Measurement[], standard: AIAGStandard) {
    if (measurements.length < 3) {
      return null;
    }

    const values = measurements.map(m => m.ch_value);
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (values.length - 1);
    const stdDev = Math.sqrt(variance);

    return {
      mean,
      stdDev,
      ucl: mean + (3 * stdDev), // Upper Control Limit
      lcl: mean - (3 * stdDev), // Lower Control Limit
      sigma1Upper: mean + stdDev,
      sigma1Lower: mean - stdDev,
      sigma2Upper: mean + (2 * stdDev),
      sigma2Lower: mean - (2 * stdDev),
    };
  }

  static evaluateRules(measurements: Measurement[], standard: AIAGStandard): AIAGViolation[] {
    const violations: AIAGViolation[] = [];
    
    if (measurements.length < 8) {
      return violations; // Need sufficient data for rule evaluation
    }

    const limits = this.calculateControlLimits(measurements, standard);
    if (!limits) return violations;

    // Sort measurements by date (most recent first for rule evaluation)
    const sortedMeasurements = [...measurements].sort((a, b) => 
      new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime()
    );

    // Rule 1: 1 point outside control limits (±3σ)
    const rule1Violation = this.checkRule1(sortedMeasurements, limits);
    if (rule1Violation) violations.push(rule1Violation);

    // Rule 2: 2 of 3 consecutive points beyond ±2σ (Zone A)
    const rule2Violation = this.checkRule2(sortedMeasurements, limits);
    if (rule2Violation) violations.push(rule2Violation);

    // Rule 3: 4 of 5 consecutive points beyond ±1σ (Zone B)
    const rule3Violation = this.checkRule3(sortedMeasurements, limits);
    if (rule3Violation) violations.push(rule3Violation);

    // Rule 4: 8 consecutive points on same side of mean
    const rule4Violation = this.checkRule4(sortedMeasurements, limits);
    if (rule4Violation) violations.push(rule4Violation);

    // Rule 5: 6 consecutive points in trend
    const rule5Violation = this.checkRule5(sortedMeasurements);
    if (rule5Violation) violations.push(rule5Violation);

    // Rule 6: 14 points alternating above/below mean
    const rule6Violation = this.checkRule6(sortedMeasurements, limits);
    if (rule6Violation) violations.push(rule6Violation);

    return violations;
  }

  private static checkRule1(measurements: Measurement[], limits: any): AIAGViolation | null {
    const latest = measurements[0];
    if (latest.ch_value > limits.ucl || latest.ch_value < limits.lcl) {
      return {
        rule: 'AIAG_RULE_1',
        description: '1 punto fuera de los límites de control (±3σ)',
        violatingPoints: [latest.id],
        requiresCorrectiveAction: true
      };
    }
    return null;
  }

  private static checkRule2(measurements: Measurement[], limits: any): AIAGViolation | null {
    if (measurements.length < 3) return null;

    for (let i = 0; i <= measurements.length - 3; i++) {
      const group = measurements.slice(i, i + 3);
      const upperZoneA = group.filter(m => m.ch_value > limits.sigma2Upper).length;
      const lowerZoneA = group.filter(m => m.ch_value < limits.sigma2Lower).length;

      if (upperZoneA >= 2 || lowerZoneA >= 2) {
        return {
          rule: 'AIAG_RULE_2',
          description: '2 de 3 puntos consecutivos en zona A (más de 2σ)',
          violatingPoints: group.map(m => m.id),
          requiresCorrectiveAction: true
        };
      }
    }
    return null;
  }

  private static checkRule3(measurements: Measurement[], limits: any): AIAGViolation | null {
    if (measurements.length < 5) return null;

    for (let i = 0; i <= measurements.length - 5; i++) {
      const group = measurements.slice(i, i + 5);
      const upperZoneB = group.filter(m => m.ch_value > limits.sigma1Upper).length;
      const lowerZoneB = group.filter(m => m.ch_value < limits.sigma1Lower).length;

      if (upperZoneB >= 4 || lowerZoneB >= 4) {
        return {
          rule: 'AIAG_RULE_3',
          description: '4 de 5 puntos consecutivos en zona B (más de 1σ)',
          violatingPoints: group.map(m => m.id),
          requiresCorrectiveAction: true
        };
      }
    }
    return null;
  }

  private static checkRule4(measurements: Measurement[], limits: any): AIAGViolation | null {
    if (measurements.length < 8) return null;

    for (let i = 0; i <= measurements.length - 8; i++) {
      const group = measurements.slice(i, i + 8);
      const allAbove = group.every(m => m.ch_value > limits.mean);
      const allBelow = group.every(m => m.ch_value < limits.mean);

      if (allAbove || allBelow) {
        return {
          rule: 'AIAG_RULE_4',
          description: '8 puntos consecutivos del mismo lado de la media',
          violatingPoints: group.map(m => m.id),
          requiresCorrectiveAction: true
        };
      }
    }
    return null;
  }

  private static checkRule5(measurements: Measurement[]): AIAGViolation | null {
    if (measurements.length < 6) return null;

    for (let i = 0; i <= measurements.length - 6; i++) {
      const group = measurements.slice(i, i + 6);
      
      // Check for increasing trend
      let increasing = true;
      let decreasing = true;
      
      for (let j = 1; j < group.length; j++) {
        if (group[j].ch_value <= group[j-1].ch_value) increasing = false;
        if (group[j].ch_value >= group[j-1].ch_value) decreasing = false;
      }

      if (increasing || decreasing) {
        return {
          rule: 'AIAG_RULE_5',
          description: '6 puntos consecutivos en tendencia creciente o decreciente',
          violatingPoints: group.map(m => m.id),
          requiresCorrectiveAction: true
        };
      }
    }
    return null;
  }

  private static checkRule6(measurements: Measurement[], limits: any): AIAGViolation | null {
    if (measurements.length < 14) return null;

    for (let i = 0; i <= measurements.length - 14; i++) {
      const group = measurements.slice(i, i + 14);
      let alternating = true;

      for (let j = 1; j < group.length; j++) {
        const current = group[j].ch_value > limits.mean;
        const previous = group[j-1].ch_value > limits.mean;
        if (current === previous) {
          alternating = false;
          break;
        }
      }

      if (alternating) {
        return {
          rule: 'AIAG_RULE_6',
          description: '14 puntos alternando arriba y abajo de la media',
          violatingPoints: group.map(m => m.id),
          requiresCorrectiveAction: true
        };
      }
    }
    return null;
  }
}

// USCAR 21 Capacity Validation
export class CapacityValidator {
  static evaluateCapacity(
    measurements: Measurement[], 
    standard: AIAGStandard,
    isCriticalProcess: boolean = false
  ): CapacityResult {
    if (measurements.length < 50) {
      return {
        cp: 0,
        cpk: 0,
        pp: 0,
        ppk: 0,
        status: 'at_risk',
        criticalProcess: isCriticalProcess,
        requiresCorrectiveAction: false
      };
    }

    const values = measurements.map(m => m.ch_value);
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (values.length - 1);
    const stdDev = Math.sqrt(variance);

    const usl = standard.ch_tol_max;
    const lsl = standard.ch_tol_min;
    const target = standard.ch_nominal;

    // Calculate capability indices
    const cp = (usl - lsl) / (6 * stdDev);
    const cpk = Math.min((usl - mean) / (3 * stdDev), (mean - lsl) / (3 * stdDev));
    
    // For simplification, using same calculation for Pp and Ppk
    // In real implementation, these would use population standard deviation
    const pp = cp;
    const ppk = cpk;

    // Determine status based on USCAR 21 criteria
    const minCapability = isCriticalProcess ? 1.67 : 1.33;
    const atRiskThreshold = minCapability * 1.1; // 10% buffer for "at risk"

    let status: 'compliant' | 'at_risk' | 'non_compliant';
    let requiresCorrectiveAction = false;

    if (cpk >= minCapability && ppk >= minCapability) {
      status = 'compliant';
    } else if (cpk >= minCapability * 0.9 && ppk >= minCapability * 0.9) {
      status = 'at_risk';
    } else {
      status = 'non_compliant';
      requiresCorrectiveAction = true;
    }

    return {
      cp,
      cpk,
      pp,
      ppk,
      status,
      criticalProcess: isCriticalProcess,
      requiresCorrectiveAction
    };
  }
}