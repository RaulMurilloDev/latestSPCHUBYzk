import { getDatabase, Standard } from './database';
import { AIAGRulesEngine, CapacityValidator, convertToAIAGStandard, type Measurement, type AIAGStandard, type AIAGViolation, type CapacityResult } from './aiagRules';

export interface SPCValidationResult {
  isBlocked: boolean;
  violations: AIAGViolation[];
  capacityResult: CapacityResult | null;
  requiresCorrectiveAction: boolean;
  blockingReason: string;
}

export class SPCValidator {
  static validateMeasurement(standardId: number, isCriticalProcess: boolean = false): SPCValidationResult {
    const db = getDatabase();
    
    // Get the standard information
    const standardResult = db.exec(`
      SELECT id, ch_tolerance_low, ch_tolerance_high
      FROM standards 
      WHERE id = ${standardId}
    `);

    if (standardResult.length === 0) {
      return {
        isBlocked: false,
        violations: [],
        capacityResult: null,
        requiresCorrectiveAction: false,
        blockingReason: ''
      };
    }

    const standardRow = standardResult[0].values[0];
    const dbStandard: Standard = {
      id: standardRow[0] as number,
      number: '',
      terminal_number: '',
      applicator: '',
      ms: '',
      caliber: '',
      ch_nominal: 2.5, // Default value, will be fetched separately if needed
      ch_tolerance_low: standardRow[1] as number,
      ch_tolerance_high: standardRow[2] as number,
      cw_nominal: 0,
      cw_tolerance_low: 0,
      cw_tolerance_high: 0,
      tension_min_nominal: 0,
      tension_unit: 'newtons',
      created_by: 0,
      created_at: ''
    };
    
    const standard = convertToAIAGStandard(dbStandard);

    // Get recent measurements (last 50 for comprehensive analysis)
    const measurementsResult = db.exec(`
      SELECT id, ch_value, cw_value, tension_value, status, measured_at
      FROM measurements 
      WHERE standard_id = ${standardId}
      ORDER BY measured_at DESC
      LIMIT 50
    `);

    if (measurementsResult.length === 0) {
      return {
        isBlocked: false,
        violations: [],
        capacityResult: null,
        requiresCorrectiveAction: false,
        blockingReason: ''
      };
    }

    const measurements: Measurement[] = measurementsResult[0].values.map(row => ({
      id: row[0] as number,
      ch_value: row[1] as number,
      cw_value: row[2] as number,
      tension_value: row[3] as number,
      status: row[4] as string,
      measured_at: row[5] as string,
    }));

    // Check for existing unresolved violations
    const unresolvedViolationsResult = db.exec(`
      SELECT COUNT(*) as count
      FROM measurements m
      LEFT JOIN corrective_actions ca ON m.id = ca.measurement_id
      WHERE m.standard_id = ${standardId} 
        AND (m.status = 'out_of_tol' OR ca.triggered_by_rule IS NOT NULL)
        AND ca.id IS NULL
    `);

    const hasUnresolvedViolations = unresolvedViolationsResult.length > 0 && 
      unresolvedViolationsResult[0].values[0][0] > 0;

    // Evaluate AIAG rules
    const violations = AIAGRulesEngine.evaluateRules(measurements, standard);
    
    // Evaluate capacity if sufficient data
    let capacityResult: CapacityResult | null = null;
    if (measurements.length >= 50) {
      capacityResult = CapacityValidator.evaluateCapacity(measurements, standard, isCriticalProcess);
    }

    // Determine if measurement capture should be blocked
    let isBlocked = false;
    let blockingReason = '';
    let requiresCorrectiveAction = false;

    // Check for active violations requiring corrective action
    if (violations.some(v => v.requiresCorrectiveAction)) {
      isBlocked = true;
      blockingReason = `Violación de reglas AIAG/WECO: ${violations.map(v => v.description).join(', ')}`;
      requiresCorrectiveAction = true;
    }

    // Check capacity requirements
    if (capacityResult?.requiresCorrectiveAction) {
      isBlocked = true;
      if (blockingReason) {
        blockingReason += ` y `;
      }
      blockingReason += `Capacidad del proceso no cumple con USCAR 21 (Cpk=${capacityResult.cpk.toFixed(3)}, Ppk=${capacityResult.ppk.toFixed(3)})`;
      requiresCorrectiveAction = true;
    }

    // Check for unresolved previous violations
    if (hasUnresolvedViolations) {
      isBlocked = true;
      if (blockingReason) {
        blockingReason += ` y `;
      }
      blockingReason += `Existen violaciones previas sin acción correctiva registrada`;
      requiresCorrectiveAction = true;
    }

    return {
      isBlocked,
      violations,
      capacityResult,
      requiresCorrectiveAction,
      blockingReason
    };
  }

  static createCorrectiveActionForViolation(
    measurementId: number, 
    description: string, 
    violation: AIAGViolation, 
    userId: number
  ): void {
    const db = getDatabase();
    
    db.exec(`
      INSERT INTO corrective_actions (measurement_id, description, created_at, created_by, triggered_by_rule, rule_description)
      VALUES (${measurementId}, '${description.replace(/'/g, "''")}', '${new Date().toISOString()}', ${userId}, '${violation.rule}', '${violation.description.replace(/'/g, "''")}')
    `);
  }

  static createCorrectiveActionForCapacity(
    measurementId: number,
    description: string,
    capacityResult: CapacityResult,
    userId: number
  ): void {
    const db = getDatabase();
    
    const ruleDescription = `Capacidad insuficiente - ${capacityResult.criticalProcess ? 'Proceso crítico' : 'Proceso normal'}: Cpk=${capacityResult.cpk.toFixed(3)}, Ppk=${capacityResult.ppk.toFixed(3)}`;
    
    db.exec(`
      INSERT INTO corrective_actions (measurement_id, description, created_at, created_by, triggered_by_rule, rule_description)
      VALUES (${measurementId}, '${description.replace(/'/g, "''")}', '${new Date().toISOString()}', ${userId}, 'USCAR21_CAPACITY', '${ruleDescription}')
    `);
  }
}