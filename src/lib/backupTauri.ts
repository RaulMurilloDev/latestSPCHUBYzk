// Utility functions for Tauri database backup and restore

const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;

/**
 * Export database as JSON file using Tauri's save dialog
 */
export async function exportDatabaseToJSON(db: any): Promise<void> {
  if (!isTauri) {
    throw new Error('Esta función solo está disponible en la app de escritorio');
  }

  try {
    // @ts-ignore - Tauri API
    const { save } = window.__TAURI__.dialog;
    // @ts-ignore - Tauri API
    const { writeTextFile } = window.__TAURI__.fs;

    // Get current timestamp for filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
    
    // Show save dialog
    const filePath = await save({
      defaultPath: `spc_backup_${timestamp}.json`,
      filters: [{
        name: 'JSON',
        extensions: ['json']
      }]
    });

    if (!filePath) {
      // User cancelled
      return;
    }

    // Export all tables to JSON
    const backup = {
      version: '1.0',
      exported_at: new Date().toISOString(),
      tables: {} as any
    };

    // List of tables to backup
    const tables = [
      'users',
      'standards',
      'legacy_measurements',
      'corrective_actions',
      'cable_part_numbers',
      'terminals',
      'measurements'
    ];

    for (const tableName of tables) {
      try {
        const result = db.exec(`SELECT * FROM ${tableName}`);
        if (result.length > 0) {
          const columns = result[0].columns;
          const values = result[0].values;
          
          backup.tables[tableName] = values.map((row: any[]) => {
            const obj: any = {};
            columns.forEach((col: string, idx: number) => {
              obj[col] = row[idx];
            });
            return obj;
          });
        } else {
          backup.tables[tableName] = [];
        }
      } catch (error) {
        // Table might not exist
        console.warn(`Table ${tableName} not found:`, error);
        backup.tables[tableName] = [];
      }
    }

    // Write JSON file
    await writeTextFile(filePath, JSON.stringify(backup, null, 2));
    
    console.log('✅ Database exported to:', filePath);
    return;
  } catch (error) {
    console.error('Error exporting database:', error);
    throw error;
  }
}

/**
 * Import database from JSON file using Tauri's open dialog
 */
export async function importDatabaseFromJSON(db: any): Promise<void> {
  if (!isTauri) {
    throw new Error('Esta función solo está disponible en la app de escritorio');
  }

  try {
    // @ts-ignore - Tauri API
    const { open } = window.__TAURI__.dialog;
    // @ts-ignore - Tauri API
    const { readTextFile } = window.__TAURI__.fs;

    // Show open dialog
    const selected = await open({
      multiple: false,
      filters: [{
        name: 'JSON',
        extensions: ['json']
      }]
    });

    if (!selected || Array.isArray(selected)) {
      // User cancelled or unexpected result
      return;
    }

    // Read JSON file
    const jsonContent = await readTextFile(selected);
    const backup = JSON.parse(jsonContent);

    if (!backup.version || !backup.tables) {
      throw new Error('Formato de backup inválido');
    }

    // Start transaction
    db.exec('BEGIN TRANSACTION');

    try {
      // Clear existing data (in reverse order to respect foreign keys)
      const clearOrder = [
        'corrective_actions',
        'measurements',
        'legacy_measurements',
        'terminals',
        'cable_part_numbers',
        'standards',
        'users'
      ];

      for (const tableName of clearOrder) {
        try {
          db.exec(`DELETE FROM ${tableName}`);
        } catch (error) {
          console.warn(`Could not clear table ${tableName}:`, error);
        }
      }

      // Import data
      for (const [tableName, rows] of Object.entries(backup.tables)) {
        if (!Array.isArray(rows) || rows.length === 0) continue;

        const firstRow = rows[0] as any;
        const columns = Object.keys(firstRow);
        const placeholders = columns.map(() => '?').join(', ');

        const insertSQL = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;

        for (const row of rows) {
          const values = columns.map(col => (row as any)[col]);
          db.exec(insertSQL, values);
        }

        console.log(`✅ Imported ${rows.length} rows into ${tableName}`);
      }

      // Commit transaction
      db.exec('COMMIT');
      
      console.log('✅ Database imported successfully');
    } catch (error) {
      // Rollback on error
      db.exec('ROLLBACK');
      throw error;
    }
  } catch (error) {
    console.error('Error importing database:', error);
    throw error;
  }
}

/**
 * Check if running in Tauri
 */
export function isTauriApp(): boolean {
  return isTauri;
}

/**
 * Get database file path (for display purposes)
 */
export async function getDatabasePath(): Promise<string | null> {
  if (!isTauri) return null;

  try {
    // @ts-ignore - Tauri API
    const { appDataDir } = window.__TAURI__.path;
    const appData = await appDataDir();
    return `${appData}spc_database.txt`;
  } catch (error) {
    console.error('Error getting database path:', error);
    return null;
  }
}
