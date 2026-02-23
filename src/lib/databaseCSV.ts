import { getDatabase } from './database';
import { toast } from '@/hooks/use-toast';
import { format } from 'date-fns';

// Helper to escape CSV values
function escapeCSV(value: any): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Helper to detect delimiter (comma, tab, or semicolon)
function detectDelimiter(content: string): string {
  const firstLines = content.split('\n').slice(0, 5).join('\n');
  const tabCount = (firstLines.match(/\t/g) || []).length;
  const commaCount = (firstLines.match(/,/g) || []).length;
  const semicolonCount = (firstLines.match(/;/g) || []).length;
  
  if (tabCount > commaCount && tabCount > semicolonCount) return '\t';
  if (semicolonCount > commaCount) return ';';
  return ',';
}

// Helper to parse CSV/TSV row with auto-detected delimiter
function parseCSVRow(row: string, delimiter: string = ','): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < row.length; i++) {
    const char = row[i];
    const nextChar = row[i + 1];
    
    if (char === '"' && inQuotes && nextChar === '"') {
      current += '"';
      i++; // Skip next quote
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Export entire database to CSV
export async function exportDatabaseToCSV(): Promise<void> {
  try {
    const db = getDatabase();
    let csvContent = '';

    // Export Cable Part Numbers
    csvContent += '=== CABLE_PART_NUMBERS ===\n';
    csvContent += 'id,number,description,created_at\n';
    const cablePartNumbers = db.exec('SELECT id, number, description, created_at FROM cable_part_numbers ORDER BY id');
    if (cablePartNumbers.length > 0) {
      cablePartNumbers[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Terminals
    csvContent += '=== TERMINALS ===\n';
    csvContent += 'id,cable_part_number_id,terminal_number,applicator,ms,caliber,wire_color_1,wire_color_2,color_reference,' +
      'ch_conductor_nominal,ch_conductor_tolerance_low,ch_conductor_tolerance_high,' +
      'cw_conductor_nominal,cw_conductor_tolerance_low,cw_conductor_tolerance_high,' +
      'ch_insulator_nominal,ch_insulator_tolerance_low,ch_insulator_tolerance_high,' +
      'cw_insulator_nominal,cw_insulator_tolerance_low,cw_insulator_tolerance_high,' +
      'tension_min_nominal,tension_unit,has_seal,seal_part_number,brush_info,' +
      'crimp_height_nominal,crimp_height_min,crimp_height_max,' +
      'stripping_length_nominal,stripping_length_min,stripping_length_max,' +
      'created_at,created_by\n';
    const terminals = db.exec(`
      SELECT id, cable_part_number_id, terminal_number, applicator, ms, caliber, 
             wire_color_1, wire_color_2, color_reference,
             ch_conductor_nominal, ch_conductor_tolerance_low, ch_conductor_tolerance_high,
             cw_conductor_nominal, cw_conductor_tolerance_low, cw_conductor_tolerance_high,
             ch_insulator_nominal, ch_insulator_tolerance_low, ch_insulator_tolerance_high,
             cw_insulator_nominal, cw_insulator_tolerance_low, cw_insulator_tolerance_high,
             tension_min_nominal, tension_unit, has_seal, seal_part_number, brush_info,
             crimp_height_nominal, crimp_height_min, crimp_height_max,
             stripping_length_nominal, stripping_length_min, stripping_length_max,
             created_at, created_by
      FROM terminals ORDER BY id
    `);
    if (terminals.length > 0) {
      terminals[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Measurements
    csvContent += '=== MEASUREMENTS ===\n';
    csvContent += 'id,terminal_id,sample_number,ch_conductor_value,cw_conductor_value,' +
      'ch_insulator_value,cw_insulator_value,tension_value,has_seal,seal_part_number,' +
      'wire_color,ms_validation,caliber_info,crimp_height_validation,' +
      'spring_gauge_validation,brush_info,stripping_validation,status,measured_at,measured_by\n';
    const measurements = db.exec(`
      SELECT id, terminal_id, sample_number, ch_conductor_value, cw_conductor_value,
             ch_insulator_value, cw_insulator_value, tension_value, has_seal, seal_part_number,
             wire_color, ms_validation, caliber_info, crimp_height_validation,
             spring_gauge_validation, brush_info, stripping_validation, status, measured_at, measured_by
      FROM measurements ORDER BY id
    `);
    if (measurements.length > 0) {
      measurements[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Standards (Legacy)
    csvContent += '=== STANDARDS ===\n';
    csvContent += 'id,number,terminal_number,applicator,ms,caliber,' +
      'ch_nominal,ch_tolerance_low,ch_tolerance_high,' +
      'cw_nominal,cw_tolerance_low,cw_tolerance_high,' +
      'tension_min_nominal,tension_unit,' +
      'dimension_nominal,dimension_tolerance_low,dimension_tolerance_high,' +
      'pdf_path,additional_fields,created_at,created_by\n';
    const standards = db.exec(`
      SELECT id, number, terminal_number, applicator, ms, caliber,
             ch_nominal, ch_tolerance_low, ch_tolerance_high,
             cw_nominal, cw_tolerance_low, cw_tolerance_high,
             tension_min_nominal, tension_unit,
             dimension_nominal, dimension_tolerance_low, dimension_tolerance_high,
             pdf_path, additional_fields, created_at, created_by
      FROM standards ORDER BY id
    `);
    if (standards.length > 0) {
      standards[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Legacy Measurements
    csvContent += '=== LEGACY_MEASUREMENTS ===\n';
    csvContent += 'id,standard_id,ch_value,cw_value,ch_insulator_value,cw_insulator_value,' +
      'tension_value,brush_info,caliber_value,wire_color,bell_height,stripping_length,' +
      'dimension_value,dimension_status,spring_gauge_ok,' +
      'status,measured_at,measured_by\n';
    const legacyMeasurements = db.exec(`
      SELECT id, standard_id, ch_value, cw_value, ch_insulator_value, cw_insulator_value,
             tension_value, brush_info, caliber_value, wire_color, bell_height, stripping_length,
             dimension_value, dimension_status, spring_gauge_ok,
             status, measured_at, measured_by
      FROM legacy_measurements ORDER BY id
    `);
    if (legacyMeasurements.length > 0) {
      legacyMeasurements[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Corrective Actions
    csvContent += '=== CORRECTIVE_ACTIONS ===\n';
    csvContent += 'id,measurement_id,description,status,created_at,created_by,triggered_by_rule,rule_description\n';
    const correctiveActions = db.exec(`
      SELECT id, measurement_id, description, status, created_at, created_by, triggered_by_rule, rule_description
      FROM corrective_actions ORDER BY id
    `);
    if (correctiveActions.length > 0) {
      correctiveActions[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Terminal Condition Images
    csvContent += '=== TERMINAL_CONDITION_IMAGES ===\n';
    csvContent += 'id,measurement_id,position,image_reference,captured_at\n';
    const terminalImages = db.exec(`
      SELECT id, measurement_id, position, image_reference, captured_at
      FROM terminal_condition_images ORDER BY id
    `);
    if (terminalImages.length > 0) {
      terminalImages[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    csvContent += '\n';

    // Export Users (without passwords for security)
    csvContent += '=== USERS ===\n';
    csvContent += 'id,username,clock_number,role,created_at\n';
    const users = db.exec(`
      SELECT id, username, clock_number, role, created_at
      FROM users ORDER BY id
    `);
    if (users.length > 0) {
      users[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }

    // Download the CSV file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `spc_database_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: 'Exportación exitosa',
      description: 'La base de datos ha sido exportada a CSV correctamente.',
    });
  } catch (error) {
    console.error('Error exporting database:', error);
    toast({
      title: 'Error en exportación',
      description: 'Hubo un error al exportar la base de datos.',
      variant: 'destructive',
    });
  }
}

// Export measurements only within a date range
export async function exportMeasurementsByDateRange(startDate: Date, endDate: Date): Promise<void> {
  try {
    const db = getDatabase();
    let csvContent = '';
    
    // Format dates to ISO string for proper comparison with stored timestamps
    const startISO = startDate.toISOString();
    const endDateEnd = new Date(endDate);
    endDateEnd.setHours(23, 59, 59, 999);
    const endISO = endDateEnd.toISOString();
    
    const startStr = format(startDate, 'yyyy-MM-dd');
    const endStr = format(endDate, 'yyyy-MM-dd');

    console.log('📅 Exporting measurements from', startISO, 'to', endISO);

    // Export Legacy Measurements with Standard info
    csvContent += '=== REGISTROS DE MEDICIONES ===\n';
    csvContent += 'id,standard_number,terminal_number,applicator,ms,caliber,' +
      'ch_value,cw_value,ch_insulator_value,cw_insulator_value,' +
      'tension_value,brush_info,caliber_value,wire_color,bell_height,stripping_length,' +
      'dimension_value,dimension_status,spring_gauge_ok,' +
      'status,measured_at,measured_by\n';
    
    const legacyMeasurements = db.exec(`
      SELECT 
        lm.id, s.number as standard_number, s.terminal_number, s.applicator, s.ms, s.caliber,
        lm.ch_value, lm.cw_value, lm.ch_insulator_value, lm.cw_insulator_value,
        lm.tension_value, lm.brush_info, lm.caliber_value, lm.wire_color, lm.bell_height, lm.stripping_length,
        lm.dimension_value, lm.dimension_status, lm.spring_gauge_ok,
        lm.status, lm.measured_at, lm.measured_by
      FROM legacy_measurements lm
      LEFT JOIN standards s ON lm.standard_id = s.id
      WHERE lm.measured_at >= '${startISO}' AND lm.measured_at <= '${endISO}'
      ORDER BY lm.measured_at DESC
    `);
    
    console.log('📊 Found measurements:', legacyMeasurements.length > 0 ? legacyMeasurements[0].values.length : 0);
    
    if (legacyMeasurements.length > 0) {
      legacyMeasurements[0].values.forEach((row: any[]) => {
        csvContent += row.map(escapeCSV).join(',') + '\n';
      });
    }
    
    const recordCount = legacyMeasurements.length > 0 ? legacyMeasurements[0].values.length : 0;

    // Download the CSV file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `mediciones_${startStr}_a_${endStr.split(' ')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    toast({
      title: 'Exportación exitosa',
      description: `Se exportaron ${recordCount} registros de mediciones.`,
    });
  } catch (error) {
    console.error('Error exporting measurements:', error);
    toast({
      title: 'Error en exportación',
      description: 'Hubo un error al exportar las mediciones.',
      variant: 'destructive',
    });
  }
}

// Validation error types
export interface CSVValidationError {
  type: 'format' | 'encoding' | 'structure' | 'data' | 'date';
  section?: string;
  row?: number;
  column?: string;
  message: string;
  detail?: string;
}

export interface CSVValidationResult {
  isValid: boolean;
  errors: CSVValidationError[];
  warnings: CSVValidationError[];
  stats: {
    sectionsFound: string[];
    totalRows: number;
    delimiter: string;
  };
}

// Expected columns for each table
const EXPECTED_COLUMNS: Record<string, string[]> = {
  cable_part_numbers: ['id', 'number', 'description', 'created_at'],
  terminals: ['id', 'cable_part_number_id', 'terminal_number', 'applicator'],
  measurements: ['id', 'terminal_id', 'sample_number'],
  standards: ['id', 'number', 'terminal_number', 'applicator', 'ms', 'caliber'],
  legacy_measurements: ['id', 'standard_id', 'ch_value', 'cw_value'],
  corrective_actions: ['id', 'measurement_id', 'description'],
  terminal_condition_images: ['id', 'measurement_id', 'position'],
  users: ['id', 'username', 'role']
};

// Validate CSV content before import
export function validateCSVContent(content: string): CSVValidationResult {
  const errors: CSVValidationError[] = [];
  const warnings: CSVValidationError[] = [];
  const sectionsFound: string[] = [];
  let totalRows = 0;
  
  // Check for encoding issues
  if (content.includes('Ã') || content.includes('Â')) {
    errors.push({
      type: 'encoding',
      message: 'Problema de codificación detectado',
      detail: 'El archivo no está guardado en UTF-8. Los caracteres especiales (ñ, acentos) pueden estar corruptos. Guarda el archivo como "CSV UTF-8" desde Excel.'
    });
  }
  
  // Check for Excel error values
  const excelErrors = content.match(/#(VALUE|REF|NAME|DIV|NULL|N\/A|NUM)!/g);
  if (excelErrors) {
    errors.push({
      type: 'data',
      message: 'Errores de Excel encontrados',
      detail: `El archivo contiene errores de fórmula de Excel: ${[...new Set(excelErrors)].join(', ')}. Corrige las fórmulas en Excel antes de exportar.`
    });
  }
  
  // Check for truncated date values (########)
  if (content.includes('########')) {
    errors.push({
      type: 'date',
      message: 'Fechas truncadas detectadas',
      detail: 'Las fechas aparecen como "########". Esto ocurre cuando las columnas de Excel son muy angostas. Amplía las columnas de fecha en Excel y vuelve a exportar.'
    });
  }
  
  // Auto-detect delimiter
  const delimiter = detectDelimiter(content);
  const delimiterName = delimiter === '\t' ? 'tabulador' : delimiter === ';' ? 'punto y coma' : 'coma';
  
  // Check if we have the expected section markers
  if (!content.includes('=== ')) {
    errors.push({
      type: 'format',
      message: 'Formato de archivo no reconocido',
      detail: 'El archivo no tiene los marcadores de sección esperados (=== TABLA ===). Asegúrate de usar un archivo exportado desde esta aplicación, o usa el formato correcto.'
    });
    
    return {
      isValid: false,
      errors,
      warnings,
      stats: { sectionsFound, totalRows, delimiter: delimiterName }
    };
  }
  
  const sections = content.split('=== ');
  
  for (const section of sections) {
    if (!section.trim()) continue;
    
    const lines = section.trim().split('\n');
    if (lines.length < 1) continue;
    
    // Get table name
    const tableName = lines[0]
      .replace(/\s*===\s*/g, '')
      .replace(/[,;\t]+/g, '')
      .trim()
      .toLowerCase();
    
    if (!tableName) continue;
    sectionsFound.push(tableName);
    
    // Check if table is recognized
    if (!EXPECTED_COLUMNS[tableName]) {
      warnings.push({
        type: 'structure',
        section: tableName,
        message: `Sección no reconocida: ${tableName}`,
        detail: 'Esta sección será ignorada durante la importación.'
      });
      continue;
    }
    
    // Validate headers if present
    if (lines.length >= 2) {
      const headers = parseCSVRow(lines[1], delimiter).map(h => h.trim().toLowerCase());
      const expectedCols = EXPECTED_COLUMNS[tableName];
      
      // Check for missing critical columns
      const missingCols = expectedCols.filter(col => !headers.includes(col));
      if (missingCols.length > 0) {
        errors.push({
          type: 'structure',
          section: tableName,
          message: `Columnas faltantes en ${tableName}`,
          detail: `Faltan las columnas requeridas: ${missingCols.join(', ')}. Columnas encontradas: ${headers.filter(h => h).join(', ')}`
        });
      }
    }
    
    // Count data rows
    const dataRows = lines.slice(2).filter(line => line.trim());
    totalRows += dataRows.length;
    
    // Validate sample of data rows
    for (let i = 0; i < Math.min(dataRows.length, 5); i++) {
      const row = dataRows[i];
      const values = parseCSVRow(row, delimiter);
      
      // Check for completely empty rows
      if (values.every(v => !v || v.trim() === '')) {
        continue;
      }
      
      // Check for invalid numeric values
      const hasInvalidNumbers = values.some(v => 
        v && (v.includes('E+') || v.includes('e+')) && v.length > 15
      );
      if (hasInvalidNumbers) {
        warnings.push({
          type: 'data',
          section: tableName,
          row: i + 3,
          message: `Posibles números en notación científica`,
          detail: 'Algunos valores numéricos muy grandes pueden no importarse correctamente.'
        });
        break; // Only warn once per section
      }
    }
  }
  
  // Final validation
  const isValid = errors.length === 0;
  
  return {
    isValid,
    errors,
    warnings,
    stats: { sectionsFound, totalRows, delimiter: delimiterName }
  };
}

// Import database from CSV with validation and placeholders
export async function importDatabaseFromCSV(file: File): Promise<CSVValidationResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    
    reader.onload = async (e) => {
      try {
        const content = e.target?.result as string;
        
        // First, validate the content
        const validation = validateCSVContent(content);
        
        // If there are critical errors, show them and don't proceed
        if (!validation.isValid) {
          // Build detailed error message
          const errorMessages = validation.errors.map(err => 
            `❌ ${err.message}${err.section ? ` (${err.section})` : ''}\n   ${err.detail || ''}`
          ).join('\n\n');
          
          const warningMessages = validation.warnings.length > 0 
            ? '\n\n⚠️ Advertencias:\n' + validation.warnings.map(w => `• ${w.message}`).join('\n')
            : '';
          
          const fullMessage = `No se puede importar el archivo:\n\n${errorMessages}${warningMessages}\n\nEstadísticas: ${validation.stats.totalRows} filas, separador: ${validation.stats.delimiter}`;
          
          toast({
            title: 'Error de validación del CSV',
            description: fullMessage,
            variant: 'destructive',
          });
          
          resolve(validation);
          return;
        }
        
        // Show warnings if any
        if (validation.warnings.length > 0) {
          console.warn('CSV Import Warnings:', validation.warnings);
        }
        
        const db = getDatabase();
        const delimiter = detectDelimiter(content);
        console.log('Detected delimiter:', delimiter === '\t' ? 'TAB' : delimiter);
        
        const sections = content.split('=== ');
        let importedRows = 0;
        let importErrors: string[] = [];
        
        // Start transaction
        db.exec('BEGIN TRANSACTION');
        
        try {
          for (const section of sections) {
            if (!section.trim()) continue;
            
            const lines = section.trim().split('\n');
            if (lines.length < 2) continue;
            
            // Clean table name - remove === and any trailing delimiters (tabs, commas, semicolons)
            const tableName = lines[0]
              .replace(/\s*===\s*/g, '')
              .replace(/[,;\t]+/g, '')
              .trim()
              .toLowerCase();
            console.log('Processing table:', tableName);
            
            // Skip users table - passwords are not exported for security
            if (tableName === 'users') {
              console.log('Skipping users table (passwords not imported for security)');
              continue;
            }
            
            // Skip unrecognized tables
            if (!EXPECTED_COLUMNS[tableName]) {
              continue;
            }
            
            const rawHeaders = parseCSVRow(lines[1], delimiter);
            
            // Find valid header indices (non-empty headers)
            const validIndices: number[] = [];
            const headers: string[] = [];
            rawHeaders.forEach((h, idx) => {
              const trimmed = h.trim();
              if (trimmed !== '') {
                validIndices.push(idx);
                headers.push(trimmed);
              }
            });
            
            // Skip if no valid headers
            if (headers.length === 0) continue;
            
            // Skip header and process data rows
            for (let i = 2; i < lines.length; i++) {
              const line = lines[i].trim();
              if (!line) continue;
              
              const rawValues = parseCSVRow(line, delimiter);
              
              // Only take values at valid header indices
              const values = validIndices.map(idx => rawValues[idx] ?? '');
              
              // Skip rows where all values are empty
              if (values.every(v => v === '' || v === null || v === undefined)) {
                continue;
              }
              
              // Build INSERT statement
              const columns = headers.join(', ');
              const placeholders = headers.map(() => '?').join(', ');
              
              // Process values: convert empty strings to NULL or placeholder
              const processedValues = values.map((val, idx) => {
                if (val === '' || val === 'TBD' || val === '########') {
                  const header = headers[idx];
                  // For required text fields, use 'TBD'
                  if (header.includes('description') || header.includes('info') || header.includes('color')) {
                    return 'TBD';
                  }
                  // For numeric fields, use 0 or null
                  if (header.includes('value') || header.includes('nominal') || header.includes('tolerance') || 
                      header.includes('min') || header.includes('max') || header.includes('height') || 
                      header.includes('length') || header.includes('tension')) {
                    // dimension fields can be null (optional)
                    if (header.startsWith('dimension_')) {
                      return null;
                    }
                    return 0;
                  }
                  // For booleans, use 1 (true) for spring_gauge_ok by default, 0 for others
                  if (header === 'spring_gauge_ok') {
                    return 1;
                  }
                  if (header.includes('has_') || header.includes('validation') || header.includes('_ok')) {
                    return 0;
                  }
                  // For status fields like dimension_status, use null
                  if (header === 'dimension_status') {
                    return null;
                  }
                  // For dates, use current timestamp
                  if (header.includes('_at')) {
                    return new Date().toISOString();
                  }
                  return null;
                }
                return val;
              });
              
              try {
                db.run(
                  `INSERT OR REPLACE INTO ${tableName} (${columns}) VALUES (${placeholders})`,
                  processedValues
                );
                importedRows++;
              } catch (insertError: any) {
                const errorMsg = `Fila ${i} en ${tableName}: ${insertError.message || 'Error desconocido'}`;
                console.warn(errorMsg);
                importErrors.push(errorMsg);
                // Continue with next row
              }
            }
          }
          
          // Commit transaction
          db.exec('COMMIT');
          
          // Save database to localStorage to persist imported data
          const { saveDatabase } = await import('./database');
          await saveDatabase();
          console.log('✅ Database saved after CSV import');
          
          // Show success with details
          const successMessage = importErrors.length > 0
            ? `Se importaron ${importedRows} registros con ${importErrors.length} errores menores.`
            : `Se importaron ${importedRows} registros correctamente.`;
          
          const detailMessage = importErrors.length > 0 
            ? `${successMessage}\n\nErrores menores:\n${importErrors.slice(0, 5).join('\n')}${importErrors.length > 5 ? `\n... y ${importErrors.length - 5} más` : ''}`
            : successMessage;
          
          toast({
            title: 'Importación completada',
            description: detailMessage,
          });
          
          // Reload the page to refresh all data
          setTimeout(() => {
            window.location.reload();
          }, 2000);
          
          resolve({ ...validation, isValid: true });
        } catch (error: any) {
          // Rollback on error
          db.exec('ROLLBACK');
          throw error;
        }
      } catch (error: any) {
        console.error('Error importing database:', error);
        toast({
          title: 'Error crítico en importación',
          description: `No se pudo importar la base de datos.\n\nError: ${error.message || 'Error desconocido'}\n\nVerifica que el archivo CSV fue exportado desde esta aplicación y está en formato correcto.`,
          variant: 'destructive',
        });
        reject(error);
      }
    };
    
    reader.onerror = () => {
      toast({
        title: 'Error al leer archivo',
        description: 'No se pudo leer el archivo CSV. Verifica que el archivo no esté dañado o en uso por otra aplicación.',
        variant: 'destructive',
      });
      reject(new Error('Failed to read file'));
    };
    
    reader.readAsText(file, 'UTF-8');
  });
}
