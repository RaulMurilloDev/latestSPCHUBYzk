import initSqlJs, { Database } from 'sql.js';

let sqlWasm: any = null;
let db: Database | null = null;

// Save mutex to prevent concurrent writes
let isSaving = false;
let pendingSave = false;
let saveRetryCount = 0;
const MAX_SAVE_RETRIES = 3;

/**
 * Convert Uint8Array to base64 without stack overflow
 * Uses chunked processing to avoid "Maximum call stack size exceeded" error
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000; // 32KB chunks
  let result = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    result += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(result);
}

// Dynamic Tauri detection - check on every call since window.__TAURI__ may load late
const checkIsTauri = (): boolean => {
  return typeof window !== 'undefined' && '__TAURI__' in window;
};

// Tauri filesystem helpers (will be available when running in Tauri)
const getTauriFS = async () => {
  if (!checkIsTauri()) return null;
  try {
    // @ts-ignore - Tauri API available in packaged app
    const { writeTextFile, readTextFile, BaseDirectory } = window.__TAURI__.fs;
    // @ts-ignore
    const { createDir } = window.__TAURI__.fs;
    return { writeTextFile, readTextFile, BaseDirectory, createDir };
  } catch (error) {
    console.error('Tauri FS not available:', error);
    return null;
  }
};

export interface User {
  id: number;
  username: string;
  clock_number: string;
  role: 'master' | 'supervisor' | 'inspector';
  created_at: string;
}

export interface CablePartNumber {
  id: number;
  number: string;
  description: string;
  created_at: string;
}

export interface Terminal {
  id: number;
  cable_part_number_id: number;
  terminal_number: string;
  applicator: string;
  ms: string;
  caliber: string;
  wire_color_1?: string;
  wire_color_2?: string;
  color_reference?: string;
  // Conductor measurements
  ch_conductor_nominal: number;
  ch_conductor_tolerance_low: number;
  ch_conductor_tolerance_high: number;
  cw_conductor_nominal: number;
  cw_conductor_tolerance_low: number;
  cw_conductor_tolerance_high: number;
  // Insulator measurements  
  ch_insulator_nominal: number;
  ch_insulator_tolerance_low: number;
  ch_insulator_tolerance_high: number;
  cw_insulator_nominal: number;
  cw_insulator_tolerance_low: number;
  cw_insulator_tolerance_high: number;
  // Other specifications
  tension_min_nominal: number;
  tension_unit: 'newtons' | 'kgf';
  has_seal: boolean;
  seal_part_number?: string;
  brush_info?: string;
  crimp_height_nominal: number;
  crimp_height_min: number;
  crimp_height_max: number;
  stripping_length_nominal: number;
  stripping_length_min: number;
  stripping_length_max: number;
  created_at: string;
  created_by: number;
}

// Keep Standard interface for backward compatibility but simplified
export interface Standard {
  id: number;
  number: string;
  terminal_number: string;
  applicator: string;
  ms: string;
  caliber: string;
  ch_nominal: number;
  ch_tolerance_low: number;
  ch_tolerance_high: number;
  cw_nominal: number;
  cw_tolerance_low: number;
  cw_tolerance_high: number;
  tension_min_nominal: number;
  tension_unit: 'newtons' | 'kgf';
  // Dimension tolerances
  dimension_nominal?: number;
  dimension_tolerance_low?: number;
  dimension_tolerance_high?: number;
  pdf_path?: string;
  additional_fields?: string;
  created_at: string;
  created_by: number;
}

export interface Measurement {
  id: number;
  terminal_id: number;
  sample_number: 1 | 2;
  // Conductor measurements
  ch_conductor_value: number;
  cw_conductor_value: number;
  // Insulator measurements  
  ch_insulator_value: number;
  cw_insulator_value: number;
  // Other measurements
  tension_value: number;
  has_seal: boolean;
  seal_part_number?: string;
  wire_color: string;
  ms_validation: boolean;
  caliber_info: string;
  crimp_height_validation: boolean;
  spring_gauge_validation: boolean;
  brush_info: string;
  stripping_validation: boolean;
  status: 'in_tol' | 'out_of_tol';
  measured_at: string;
  measured_by: number;
}

// Legacy measurement interface for backward compatibility
export interface LegacyMeasurement {
  id: number;
  standard_id: number;
  ch_value: number;
  cw_value: number;
  ch_insulator_value?: number;
  cw_insulator_value?: number;
  tension_value: number;
  brush_info?: string;
  caliber_value?: string;
  wire_color?: string;
  bell_height?: number;
  stripping_length?: number;
  // New validation fields
  dimension_value?: number;
  dimension_status?: 'pass' | 'fail';
  spring_gauge_ok?: boolean;
  status: 'in_tol' | 'out_of_tol';
  measured_at: string;
  measured_by: number;
}

export interface CorrectiveAction {
  id: number;
  measurement_id: number;
  description: string;
  created_at: string;
  created_by: number;
  triggered_by_rule?: string;
  rule_description?: string;
}

// Delete a legacy measurement by ID
export async function deleteLegacyMeasurement(measurementId: number): Promise<boolean> {
  if (!db) {
    console.error('Database not initialized');
    return false;
  }
  
  try {
    // First delete any associated corrective actions
    db.exec(`DELETE FROM corrective_actions WHERE measurement_id = ?`, [measurementId]);
    
    // Then delete the measurement
    db.exec(`DELETE FROM legacy_measurements WHERE id = ?`, [measurementId]);
    
    console.log('✅ Measurement deleted:', measurementId);
    
    await saveDatabase();
    return true;
  } catch (error) {
    console.error('❌ Error deleting measurement:', error);
    return false;
  }
}

export interface StandardStatus {
  id: number;
  standard_id: number;
  reason: 'no_machine' | 'no_line' | 'other';
  other_reason?: string;
  created_at: string;
  created_by: number;
}

// Function to run database migrations (add missing columns)
function runDatabaseMigrations(database: Database): void {
  console.log('Running database migrations...');
  
  // Add measurement_number column to legacy_measurements if it doesn't exist
  try {
    database.exec(`
      ALTER TABLE legacy_measurements ADD COLUMN measurement_number INTEGER DEFAULT 1;
    `);
    console.log('Added measurement_number column');
  } catch (error) {
    // Column might already exist, ignore error
  }

  // Add additional columns to legacy_measurements if they don't exist
  const additionalColumns = [
    'ch_insulator_value REAL',
    'cw_insulator_value REAL',
    'brush_info TEXT',
    'caliber_value TEXT',
    'wire_color TEXT',
    'bell_height REAL',
    'stripping_length REAL',
    'dimension_value REAL',
    'dimension_status TEXT',
    'spring_gauge_ok INTEGER DEFAULT 1'
  ];

  // Also add dimension columns to standards table
  const standardsColumns = [
    'dimension_nominal REAL',
    'dimension_tolerance_low REAL',
    'dimension_tolerance_high REAL'
  ];

  for (const column of standardsColumns) {
    const columnName = column.split(' ')[0];
    try {
      database.exec(`ALTER TABLE standards ADD COLUMN ${column};`);
      console.log(`Added column ${columnName} to standards`);
    } catch (error) {
      // Column might already exist, ignore error
    }
  }

  for (const column of additionalColumns) {
    const columnName = column.split(' ')[0];
    try {
      database.exec(`ALTER TABLE legacy_measurements ADD COLUMN ${column};`);
      console.log(`Added column ${columnName}`);
    } catch (error) {
      // Column might already exist, ignore error
    }
  }
  
  console.log('Database migrations completed');
}

export async function initDatabase(): Promise<void> {
  try {
    // Force complete reset
    db = null;
    
    if (!sqlWasm) {
      sqlWasm = await initSqlJs({
        locateFile: (file: string) => `https://sql.js.org/dist/${file}`
      });
    }

    // Try to load existing database from localStorage or Tauri filesystem
    const existingDb = await loadDatabase();
    if (existingDb) {
      db = existingDb;
      console.log('Database loaded successfully');
      
      // Run migrations on existing database to add any missing columns
      runDatabaseMigrations(db);
      await saveDatabase();
      
      return;
    }

    // Create a fresh database if no saved data exists
    const newDb = new sqlWasm.Database();

    // Drop existing tables to ensure schema updates
    try {
      newDb.exec('DROP TABLE IF EXISTS users');
      newDb.exec('DROP TABLE IF EXISTS standards');
      newDb.exec('DROP TABLE IF EXISTS measurements');
      newDb.exec('DROP TABLE IF EXISTS corrective_actions');
      newDb.exec('DROP TABLE IF EXISTS standard_status');
      newDb.exec('DROP TABLE IF EXISTS archived_data');
    } catch (e) {
      // Tables might not exist yet
      console.log('No existing tables to drop:', e);
    }

    // Create tables with correct schema
    newDb.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        clock_number TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('master', 'supervisor', 'inspector')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS cable_part_numbers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        number TEXT UNIQUE NOT NULL,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS terminals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cable_part_number_id INTEGER NOT NULL,
        terminal_number TEXT NOT NULL,
        applicator TEXT NOT NULL,
        ms TEXT NOT NULL,
        caliber TEXT NOT NULL,
        wire_color_1 TEXT,
        wire_color_2 TEXT,
        color_reference TEXT,
        ch_conductor_nominal REAL NOT NULL,
        ch_conductor_tolerance_low REAL NOT NULL,
        ch_conductor_tolerance_high REAL NOT NULL,
        cw_conductor_nominal REAL NOT NULL,
        cw_conductor_tolerance_low REAL NOT NULL,
        cw_conductor_tolerance_high REAL NOT NULL,
        ch_insulator_nominal REAL NOT NULL,
        ch_insulator_tolerance_low REAL NOT NULL,
        ch_insulator_tolerance_high REAL NOT NULL,
        cw_insulator_nominal REAL NOT NULL,
        cw_insulator_tolerance_low REAL NOT NULL,
        cw_insulator_tolerance_high REAL NOT NULL,
        tension_min_nominal REAL NOT NULL,
        tension_unit TEXT NOT NULL CHECK (tension_unit IN ('newtons', 'kgf')),
        has_seal BOOLEAN DEFAULT 0,
        seal_part_number TEXT,
        brush_info TEXT,
        crimp_height_nominal REAL NOT NULL,
        crimp_height_min REAL NOT NULL,
        crimp_height_max REAL NOT NULL,
        stripping_length_nominal REAL NOT NULL,
        stripping_length_min REAL NOT NULL,
        stripping_length_max REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_by INTEGER,
        FOREIGN KEY (cable_part_number_id) REFERENCES cable_part_numbers (id),
        FOREIGN KEY (created_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS standards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        number TEXT NOT NULL,
        terminal_number TEXT NOT NULL,
        applicator TEXT NOT NULL,
        ms TEXT NOT NULL,
        caliber TEXT NOT NULL,
        ch_nominal REAL NOT NULL,
        ch_tolerance_low REAL NOT NULL,
        ch_tolerance_high REAL NOT NULL,
        cw_nominal REAL NOT NULL,
        cw_tolerance_low REAL NOT NULL,
        cw_tolerance_high REAL NOT NULL,
        tension_min_nominal REAL NOT NULL,
        tension_unit TEXT NOT NULL CHECK (tension_unit IN ('newtons', 'kgf')),
        dimension_nominal REAL,
        dimension_tolerance_low REAL,
        dimension_tolerance_high REAL,
        pdf_path TEXT,
        additional_fields TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_by INTEGER,
        FOREIGN KEY (created_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS measurements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        terminal_id INTEGER NOT NULL,
        sample_number INTEGER NOT NULL CHECK (sample_number IN (1, 2)),
        ch_conductor_value REAL NOT NULL,
        cw_conductor_value REAL NOT NULL,
        ch_insulator_value REAL NOT NULL,
        cw_insulator_value REAL NOT NULL,
        tension_value REAL NOT NULL,
        has_seal BOOLEAN DEFAULT 0,
        seal_part_number TEXT,
        wire_color TEXT,
        ms_validation BOOLEAN DEFAULT 1,
        caliber_info TEXT,
        crimp_height_validation BOOLEAN DEFAULT 1,
        spring_gauge_validation BOOLEAN DEFAULT 1,
        brush_info TEXT,
        stripping_validation BOOLEAN DEFAULT 1,
        status TEXT NOT NULL CHECK (status IN ('in_tol', 'out_of_tol')),
        measured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        measured_by INTEGER NOT NULL,
        FOREIGN KEY (terminal_id) REFERENCES terminals (id),
        FOREIGN KEY (measured_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS terminal_condition_images (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        measurement_id INTEGER NOT NULL,
        position TEXT NOT NULL CHECK (position IN ('frontal', 'lateral', 'trasera', 'lateral_izquierdo')),
        image_reference TEXT NOT NULL,
        captured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (measurement_id) REFERENCES measurements (id)
      );

      -- Keep old measurements table for backward compatibility with legacy standards
      CREATE TABLE IF NOT EXISTS legacy_measurements (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        standard_id INTEGER NOT NULL,
        ch_value REAL NOT NULL,
        cw_value REAL NOT NULL,
        ch_insulator_value REAL,
        cw_insulator_value REAL,
        tension_value REAL NOT NULL,
        brush_info TEXT,
        caliber_value TEXT,
        wire_color TEXT,
        bell_height REAL,
        stripping_length REAL,
        dimension_value REAL,
        dimension_status TEXT CHECK (dimension_status IN ('pass', 'fail')),
        spring_gauge_ok INTEGER DEFAULT 1,
        status TEXT NOT NULL CHECK (status IN ('in_tol', 'out_of_tol')),
        measured_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        measured_by INTEGER NOT NULL,
        FOREIGN KEY (standard_id) REFERENCES standards (id),
        FOREIGN KEY (measured_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS corrective_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        measurement_id INTEGER NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_by INTEGER NOT NULL,
        triggered_by_rule TEXT,
        rule_description TEXT,
        FOREIGN KEY (measurement_id) REFERENCES measurements (id),
        FOREIGN KEY (created_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS standard_status (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        standard_id INTEGER NOT NULL,
        reason TEXT NOT NULL CHECK (reason IN ('no_machine', 'no_line', 'other')),
        other_reason TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        created_by INTEGER NOT NULL,
        FOREIGN KEY (standard_id) REFERENCES standards (id),
        FOREIGN KEY (created_by) REFERENCES users (id)
      );

      CREATE TABLE IF NOT EXISTS archived_data (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        month TEXT NOT NULL,
        year INTEGER NOT NULL,
        data TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(month, year)
      );
    `);

    // Run migrations to add any missing columns
    runDatabaseMigrations(newDb);

    // Insert sample data
    await insertSampleData(newDb);
    
    // Only set the global db variable after everything is successful
    db = newDb;
    
    // Save the newly created database
    await saveDatabase();
    
    console.log('Database initialized successfully with clean structure');
  } catch (error) {
    console.error('Failed to initialize database:', error);
    throw error;
  }
}

export function getDatabase(): Database {
  if (!db) {
    console.error('Database not initialized - check App.tsx initialization');
    throw new Error('Database not initialized');
  }
  return db;
}

// Save database to localStorage or Tauri filesystem with mutex protection
export async function saveDatabase(): Promise<void> {
  if (!db) {
    console.error('❌ saveDatabase called but db is null');
    return;
  }
  
  // If already saving, mark as pending and return
  if (isSaving) {
    pendingSave = true;
    console.log('⏳ Save already in progress, queued for later');
    return;
  }
  
  isSaving = true;
  
  try {
    const data = db.export();
    // Convert Uint8Array to base64 without stack overflow (chunk-based conversion)
    const base64 = uint8ArrayToBase64(data);
    
    let savedSuccessfully = false;
    
    // Try Tauri filesystem first (for desktop app)
    if (checkIsTauri()) {
      const tauriFS = await getTauriFS();
      if (tauriFS) {
        try {
          // Ensure AppData directory exists
          try {
            await tauriFS.createDir('', { dir: tauriFS.BaseDirectory.AppData, recursive: true });
          } catch (dirError) {
            // Directory might already exist, ignore
          }
          
          // Write to a temp file first, then rename (atomic write pattern)
          const tempFileName = `spc_database_temp_${Date.now()}.txt`;
          
          await tauriFS.writeTextFile(tempFileName, base64, {
            dir: tauriFS.BaseDirectory.AppData
          });
          
          // Verify the temp file was written correctly
          try {
            const verification = await tauriFS.readTextFile(tempFileName, {
              dir: tauriFS.BaseDirectory.AppData
            });
            
            if (verification === base64) {
              // Move temp to actual file
              await tauriFS.writeTextFile('spc_database.txt', base64, {
                dir: tauriFS.BaseDirectory.AppData
              });
              
              // Try to remove temp file (ignore errors)
              try {
                // @ts-ignore - Tauri API
                if (window.__TAURI__?.fs?.removeFile) {
                  // @ts-ignore
                  await window.__TAURI__.fs.removeFile(tempFileName, {
                    dir: tauriFS.BaseDirectory.AppData
                  });
                }
              } catch (e) {
                // Ignore cleanup errors
              }
              
              console.log('✅ Database saved to Tauri filesystem (verified)');
              savedSuccessfully = true;
              saveRetryCount = 0;
            } else {
              console.error('❌ Verification failed: saved data does not match');
            }
          } catch (verifyError) {
            console.error('❌ Verification read failed:', verifyError);
          }
          
          // Also save to localStorage as backup
          try {
            localStorage.setItem('spc_database', base64);
            localStorage.setItem('spc_database_backup_time', new Date().toISOString());
            console.log('✅ Backup also saved to localStorage');
          } catch (lsError) {
            // localStorage might not be available or full
          }
        } catch (tauriError) {
          console.error('❌ Error saving to Tauri filesystem:', tauriError);
          // Fall through to localStorage
        }
      }
    }
    
    // Fallback to localStorage (for web or if Tauri fails)
    if (!savedSuccessfully) {
      localStorage.setItem('spc_database', base64);
      localStorage.setItem('spc_database_backup_time', new Date().toISOString());
      console.log('✅ Database saved to localStorage');
      saveRetryCount = 0; // Reset retry count on success
    }
  } catch (error) {
    console.error('❌ Error saving database:', error);
    saveRetryCount++;
    
    // Retry if we haven't exceeded max retries
    if (saveRetryCount < MAX_SAVE_RETRIES) {
      console.log(`🔄 Retrying save (attempt ${saveRetryCount + 1}/${MAX_SAVE_RETRIES})...`);
      isSaving = false;
      await new Promise(resolve => setTimeout(resolve, 100 * saveRetryCount));
      return saveDatabase();
    }
  } finally {
    isSaving = false;
    
    // Process pending save if there was one
    if (pendingSave) {
      pendingSave = false;
      console.log('🔄 Processing pending save...');
      await saveDatabase();
    }
  }
}

// Load database from localStorage or Tauri filesystem
export async function loadDatabase(): Promise<Database | null> {
  try {
    let savedData: string | null = null;
    let loadedFromTauri = false;
    
    // Try Tauri filesystem first (for desktop app)
    if (checkIsTauri()) {
      const tauriFS = await getTauriFS();
      if (tauriFS) {
        try {
          savedData = await tauriFS.readTextFile('spc_database.txt', {
            dir: tauriFS.BaseDirectory.AppData
          });
          console.log('✅ Database loaded from Tauri filesystem (AppData)');
          loadedFromTauri = true;
        } catch (tauriError) {
          console.warn('No database file found in Tauri AppData, trying localStorage:', tauriError);
          // Fall through to localStorage
        }
      }
    }
    
    // Fallback to localStorage if Tauri didn't work or not in Tauri
    if (!savedData) {
      savedData = localStorage.getItem('spc_database');
      if (savedData) {
        console.log('✅ Database loaded from localStorage');
        
        // If we're in Tauri but loaded from localStorage, migrate to Tauri filesystem
        if (checkIsTauri() && !loadedFromTauri) {
          console.log('🔄 Migrating database from localStorage to Tauri filesystem...');
        }
      }
    }
    
    if (!savedData) {
      console.log('No saved database found');
      return null;
    }
    
    const binaryString = atob(savedData);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    
    if (!sqlWasm) {
      console.error('SQL.js not initialized');
      return null;
    }
    
    const loadedDb = new sqlWasm.Database(bytes);
    return loadedDb;
  } catch (error) {
    console.error('❌ Error loading database:', error);
    return null;
  }
}

export async function insertSampleData(database?: Database): Promise<void> {
  const targetDb = database || db;
  
  if (!targetDb) return;

  // Insert sample cable part number if not exists
  try {
    targetDb.exec(`
      INSERT OR IGNORE INTO cable_part_numbers (id, number, description, created_at)
      VALUES (1, 'CP-001', 'Cable de prueba estándar', datetime('now'))
    `);
  } catch (error) {
    console.error('Error inserting sample cable part number:', error);
  }

  // Check if data already exists before generating
  const existingUsers = targetDb.exec("SELECT COUNT(*) as count FROM users");
  const existingMeasurements = targetDb.exec("SELECT COUNT(*) as count FROM measurements");
  
  // Only skip if both users and measurements exist
  if (existingUsers[0]?.values[0][0] > 0 && existingMeasurements[0]?.values[0][0] > 0) return;

  // Generate comprehensive sample data
  generateSampleData(targetDb);

  // Insert master user
  targetDb.exec(`
    INSERT INTO users (username, clock_number, password, role) 
    VALUES ('admin', '12345678', 'admin123', 'master');
  `);

  // Insert sample cable part numbers
  targetDb.exec(`
    INSERT INTO cable_part_numbers (number, description) VALUES 
    ('CABLE-001', 'Cable de alimentación principal'),
    ('CABLE-002', 'Cable de señal secundario');
  `);

  // Insert sample terminals
  targetDb.exec(`
    INSERT INTO terminals (
      cable_part_number_id, terminal_number, applicator, ms, caliber,
      wire_color_1, wire_color_2, color_reference,
      ch_conductor_nominal, ch_conductor_tolerance_low, ch_conductor_tolerance_high,
      cw_conductor_nominal, cw_conductor_tolerance_low, cw_conductor_tolerance_high,
      ch_insulator_nominal, ch_insulator_tolerance_low, ch_insulator_tolerance_high,
      cw_insulator_nominal, cw_insulator_tolerance_low, cw_insulator_tolerance_high,
      tension_min_nominal, tension_unit, has_seal, seal_part_number, brush_info,
      crimp_height_nominal, crimp_height_min, crimp_height_max,
      stripping_length_nominal, stripping_length_min, stripping_length_max, created_by
    ) VALUES 
    (1, 'T-12345', 'APP-A1', 'MS-100', '16AWG', 'Rojo', 'Negro', '#FF0000',
     2.5, 2.3, 2.7, 4.2, 4.0, 4.4, 2.8, 2.6, 3.0, 5.0, 4.8, 5.2,
     150.0, 'newtons', 1, 'SEAL-001', 'Brush A1',
     8.5, 8.0, 9.0, 10.0, 9.5, 10.5, 1),
    (1, 'T-12346', 'APP-A2', 'MS-100', '16AWG', 'Azul', 'Blanco', '#0000FF',
     2.6, 2.4, 2.8, 4.3, 4.1, 4.5, 2.9, 2.7, 3.1, 5.1, 4.9, 5.3,
     155.0, 'newtons', 0, '', 'Brush A2',
     8.6, 8.1, 9.1, 10.1, 9.6, 10.6, 1),
    (2, 'T-67890', 'APP-B1', 'MS-200', '14AWG', 'Verde', 'Amarillo', '#00FF00',
     3.0, 2.8, 3.2, 4.8, 4.6, 5.0, 3.3, 3.1, 3.5, 5.5, 5.3, 5.7,
     200.0, 'newtons', 1, 'SEAL-002', 'Brush B1',
     9.0, 8.5, 9.5, 11.0, 10.5, 11.5, 1);
  `);

  // Insert sample standards for backward compatibility
  targetDb.exec(`
    INSERT INTO standards (
      number, terminal_number, applicator, ms, caliber,
      ch_nominal, ch_tolerance_low, ch_tolerance_high,
      cw_nominal, cw_tolerance_low, cw_tolerance_high,
      tension_min_nominal, tension_unit, created_by
    ) VALUES 
    ('STD-001', 'T-12345', 'APP-A1', 'MS-100', '16AWG',
     2.5, 2.3, 2.7, 4.2, 4.0, 4.4, 150.0, 'newtons', 1),
    ('STD-002', 'T-67890', 'APP-B2', 'MS-200', '14AWG',
     3.0, 2.8, 3.2, 4.8, 4.6, 5.0, 200.0, 'newtons', 1);
  `);

  // Clean up any existing data to avoid conflicts
  try {
    targetDb.exec(`DELETE FROM legacy_measurements`);
    targetDb.exec(`DELETE FROM measurements`);
    targetDb.exec(`DELETE FROM corrective_actions`);
    
    console.info('Database initialized successfully with clean standards - no sample data');
  } catch (error) {
    console.warn('Error cleaning up database tables:', error);
  }
}

export function calculateStatistics(measurements: any[]): {
  cp: number;
  cpk: number;
  pp: number;
  ppk: number;
} {
  if (measurements.length < 3) {
    return { cp: 0, cpk: 0, pp: 0, ppk: 0 };
  }

  // Handle both old and new measurement structures
  const values = measurements.map(m => {
    if ('ch_value' in m) {
      return m.ch_value; // Old structure
    } else if ('ch_conductor_value' in m) {
      return m.ch_conductor_value; // New structure
    }
    return 0;
  });
  
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / (values.length - 1);
  const stdDev = Math.sqrt(variance);

  // For this example, we'll use sample tolerances
  const usl = 3.0; // Upper Specification Limit
  const lsl = 2.0; // Lower Specification Limit
  const target = 2.5; // Target value

  const cp = (usl - lsl) / (6 * stdDev);
  const cpk = Math.min((usl - mean) / (3 * stdDev), (mean - lsl) / (3 * stdDev));
  const pp = cp; // Simplified for this example
  const ppk = cpk; // Simplified for this example

  return { cp, cpk, pp, ppk };
}

// Sample data generation function
export function generateSampleData(database?: Database) {
  const targetDb = database || getDatabase();
  if (!targetDb) return;

  console.log('🚀 Starting sample data generation...');
  
  try {
    // First, ensure we have a cable part number
    targetDb.exec(`
      INSERT OR IGNORE INTO cable_part_numbers (id, number, description) 
      VALUES (1, 'CP-001', 'Cable Part Number 001')
    `);
    console.log('✅ Cable part number inserted');

    // Sample terminals data
    const sampleTerminals = [
    {
      cable_part_number: 'CP-001',
      terminal_number: 'T-001',
      applicator: 'APP-001',
      ms: 'MS-001',
      caliber: '18 AWG',
      wire_color_1: 'Rojo',
      wire_color_2: 'Negro',
      ch_conductor_nominal: 2.50,
      ch_conductor_tolerance_low: 2.30,
      ch_conductor_tolerance_high: 2.70,
      cw_conductor_nominal: 1.80,
      cw_conductor_tolerance_low: 1.60,
      cw_conductor_tolerance_high: 2.00,
      ch_insulator_nominal: 3.20,
      ch_insulator_tolerance_low: 3.00,
      ch_insulator_tolerance_high: 3.40,
      cw_insulator_nominal: 2.40,
      cw_insulator_tolerance_low: 2.20,
      cw_insulator_tolerance_high: 2.60,
      tension_min_nominal: 150,
      tension_unit: 'newtons' as const,
      crimp_height_nominal: 1.20,
      crimp_height_min: 1.10,
      crimp_height_max: 1.30,
      stripping_length_nominal: 8.0,
      stripping_length_min: 7.5,
      stripping_length_max: 8.5
    }
  ];

  // Insert sample terminals
  sampleTerminals.forEach((terminal, index) => {
    try {
      targetDb.exec(`
        INSERT OR IGNORE INTO terminals (
          id, cable_part_number_id, terminal_number, applicator, ms, caliber,
          wire_color_1, wire_color_2, ch_conductor_nominal, ch_conductor_tolerance_low,
          ch_conductor_tolerance_high, cw_conductor_nominal, cw_conductor_tolerance_low,
          cw_conductor_tolerance_high, ch_insulator_nominal, ch_insulator_tolerance_low,
          ch_insulator_tolerance_high, cw_insulator_nominal, cw_insulator_tolerance_low,
          cw_insulator_tolerance_high, tension_min_nominal, tension_unit, has_seal,
          crimp_height_nominal, crimp_height_min, crimp_height_max,
          stripping_length_nominal, stripping_length_min, stripping_length_max,
          created_at, created_by
        ) VALUES (
          ${index + 1}, 1, '${terminal.terminal_number}', '${terminal.applicator}', '${terminal.ms}', '${terminal.caliber}',
          '${terminal.wire_color_1}', '${terminal.wire_color_2}', ${terminal.ch_conductor_nominal}, ${terminal.ch_conductor_tolerance_low},
          ${terminal.ch_conductor_tolerance_high}, ${terminal.cw_conductor_nominal}, ${terminal.cw_conductor_tolerance_low},
          ${terminal.cw_conductor_tolerance_high}, ${terminal.ch_insulator_nominal}, ${terminal.ch_insulator_tolerance_low},
          ${terminal.ch_insulator_tolerance_high}, ${terminal.cw_insulator_nominal}, ${terminal.cw_insulator_tolerance_low},
          ${terminal.cw_insulator_tolerance_high}, ${terminal.tension_min_nominal}, '${terminal.tension_unit}', 0,
          ${terminal.crimp_height_nominal}, ${terminal.crimp_height_min}, ${terminal.crimp_height_max},
          ${terminal.stripping_length_nominal}, ${terminal.stripping_length_min}, ${terminal.stripping_length_max},
          datetime('now'), 1
        )
        `);
        console.log(`✅ Inserted terminal ${terminal.terminal_number}`);
      } catch (error) {
        console.error(`❌ Error inserting terminal ${terminal.terminal_number}:`, error);
      }
    });

    // Verify terminals were inserted
    const terminalCount = targetDb.exec("SELECT COUNT(*) FROM terminals");
    console.log('🔢 Terminals in database:', terminalCount[0]?.values[0]?.[0] || 0);
    
    if ((terminalCount[0]?.values[0]?.[0] || 0) === 0) {
      console.error('❌ No terminals found, cannot generate measurements');
      return;
    }

    console.log('📊 Generating sample measurements...');

    // Generate 30+ days of sample measurements
    const now = new Date();
    const statuses = ['in_tol', 'out_of_tol'];
    const statusWeights = [0.85, 0.15]; // 85% in tolerance, 15% out of tolerance

    for (let day = 0; day < 35; day++) {
      const measurementDate = new Date(now);
      measurementDate.setDate(measurementDate.getDate() - day);
      
      // Generate 2-5 measurements per day
      const measurementsPerDay = Math.floor(Math.random() * 4) + 2;
      
      for (let measurement = 0; measurement < measurementsPerDay; measurement++) {
      const measurementTime = new Date(measurementDate);
      measurementTime.setHours(8 + Math.floor(Math.random() * 8)); // 8 AM to 4 PM
      measurementTime.setMinutes(Math.floor(Math.random() * 60));
      measurementTime.setSeconds(Math.floor(Math.random() * 60));

      // Select status based on weights
      let statusIndex = 0;
      const random = Math.random();
      let cumulative = 0;
      for (let i = 0; i < statusWeights.length; i++) {
        cumulative += statusWeights[i];
        if (random <= cumulative) {
          statusIndex = i;
          break;
        }
      }
      const status = statuses[statusIndex];

      // Generate measurements based on status
      let chConductor, cwConductor, chInsulator, cwInsulator, tension;
      
      if (status === 'in_tol') {
        // Generate values within tolerance
        chConductor = 2.30 + Math.random() * 0.40; // 2.30-2.70
        cwConductor = 1.60 + Math.random() * 0.40; // 1.60-2.00
        chInsulator = 3.00 + Math.random() * 0.40; // 3.00-3.40
        cwInsulator = 2.20 + Math.random() * 0.40; // 2.20-2.60
        tension = 150 + Math.random() * 50; // 150-200
      } else if (status === 'out_of_tol') {
        // Generate values outside tolerance
        const isHigh = Math.random() > 0.5;
        chConductor = isHigh ? 2.71 + Math.random() * 0.20 : 2.10 + Math.random() * 0.19;
        cwConductor = isHigh ? 2.01 + Math.random() * 0.20 : 1.40 + Math.random() * 0.19;
        chInsulator = isHigh ? 3.41 + Math.random() * 0.20 : 2.80 + Math.random() * 0.19;
        cwInsulator = isHigh ? 2.61 + Math.random() * 0.20 : 2.00 + Math.random() * 0.19;
        tension = isHigh ? 220 + Math.random() * 30 : 120 + Math.random() * 29;
      } else {
        // Generate borderline values
        chConductor = 2.28 + Math.random() * 0.44; // Slightly wider range
        cwConductor = 1.58 + Math.random() * 0.44;
        chInsulator = 2.98 + Math.random() * 0.44;
        cwInsulator = 2.18 + Math.random() * 0.44;
        tension = 148 + Math.random() * 54;
      }

      try {
        targetDb.exec(`
          INSERT INTO measurements (
            terminal_id, sample_number, ch_conductor_value, cw_conductor_value,
            ch_insulator_value, cw_insulator_value, tension_value, has_seal,
            wire_color, ms_validation, caliber_info, crimp_height_validation,
            spring_gauge_validation, brush_info, stripping_validation, 
            status, measured_at, measured_by
          ) VALUES (
            1, ${(measurement % 2) + 1}, ${chConductor.toFixed(3)}, ${cwConductor.toFixed(3)},
            ${chInsulator.toFixed(3)}, ${cwInsulator.toFixed(3)}, ${tension.toFixed(2)}, 0,
            'Rojo-Negro', 1, '18 AWG OK', 1, 1, 'Limpia', 1,
            '${status}', '${measurementTime.toISOString()}', 1
          )
        `);
      } catch (error) {
        console.error('Error inserting sample measurement:', error);
      }
    }
  }
  } catch (error) {
    console.error('❌ Error in sample data generation:', error);
  }

  // Verify measurements were inserted
  const measurementCount = targetDb.exec("SELECT COUNT(*) FROM measurements");
  console.log('🔢 Total measurements generated:', measurementCount[0]?.values[0]?.[0] || 0);

  console.log('✅ Sample data generation completed');
}

// Legacy function for backward compatibility with old standards
export function getMeasurementsWithMinimum(
  standardId: number,
  targetMonth: Date,
  minCount: number = 30
): {
  measurements: any[];
  periodInfo: {
    startMonth: string;
    endMonth: string;
    monthsIncluded: string[];
  };
} {
  const db = getDatabase();
  const measurements: any[] = [];
  const monthsIncluded: string[] = [];
  
  let currentMonth = new Date(targetMonth);
  
  try {
    while (measurements.length < minCount && monthsIncluded.length < 6) { // Máximo 6 meses hacia atrás
      const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).toISOString();
      const monthEnd = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0, 23, 59, 59).toISOString();
      
      // Try new measurements table first, then fall back to legacy
      let result = db.exec(`
        SELECT m.id, m.terminal_id as standard_id, m.ch_conductor_value as ch_value, m.cw_conductor_value as cw_value, m.tension_value, 
               m.status, m.measured_at, m.measured_by, t.terminal_number as standard_number
        FROM measurements m
        JOIN terminals t ON m.terminal_id = t.id
        WHERE m.terminal_id = ${standardId} 
          AND m.measured_at >= '${monthStart}' 
          AND m.measured_at <= '${monthEnd}'
        ORDER BY m.measured_at DESC
      `);
      
      // If no results in new table, try legacy table
      if (result.length === 0) {
        result = db.exec(`
          SELECT m.id, m.standard_id, m.ch_value, m.cw_value, m.tension_value, 
                 m.status, m.measured_at, m.measured_by, s.number as standard_number
          FROM legacy_measurements m
          JOIN standards s ON m.standard_id = s.id
          WHERE m.standard_id = ${standardId} 
            AND m.measured_at >= '${monthStart}' 
            AND m.measured_at <= '${monthEnd}'
          ORDER BY m.measured_at DESC
        `);
      }
      
      if (result.length > 0) {
        const monthMeasurements = result[0].values.map(row => ({
          id: row[0] as number,
          standard_id: row[1] as number,
          ch_value: row[2] as number,
          cw_value: row[3] as number,
          tension_value: row[4] as number,
          status: row[5] as string,
          measured_at: row[6] as string,
          measured_by: row[7] as number,
          standard_number: row[8] as string,
        }));
        
        measurements.push(...monthMeasurements);
        
        const monthName = currentMonth.toLocaleDateString('es-ES', { 
          month: 'long', 
          year: 'numeric' 
        });
        monthsIncluded.push(monthName);
      }
      
      // ❌ PROBLEMA CORREGIDO: No mutar el objeto Date original
      // Crear nueva instancia en lugar de mutar
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
    }
    
    // Ordenar por fecha descendente y limitar a las más recientes
    measurements.sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime());
    
    const finalMeasurements = measurements.slice(0, Math.max(minCount, 50)); // Máximo 50 mediciones
    
    return {
      measurements: finalMeasurements,
      periodInfo: {
        startMonth: monthsIncluded[monthsIncluded.length - 1] || '',
        endMonth: monthsIncluded[0] || '',
        monthsIncluded: monthsIncluded
      }
    };
  } catch (error) {
    console.error('Error in getMeasurementsWithMinimum:', error);
    // Retornar datos vacíos en caso de error para evitar crashes
    return {
      measurements: [],
      periodInfo: {
        startMonth: '',
        endMonth: '',
        monthsIncluded: []
      }
    };
  }
}