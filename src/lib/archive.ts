import { getDatabase } from './database';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

export interface ArchivedData {
  id: number;
  month: string;
  year: number;
  data: string; // JSON string containing archived measurements
  created_at: string;
}

export async function autoArchiveOldData(): Promise<void> {
  const db = getDatabase();
  const now = new Date();
  
  // Calcular la fecha límite (3 años atrás)
  const threeYearsAgo = new Date(now.getFullYear() - 3, now.getMonth(), 1);
  
  // Obtener datos que deben ser archivados
  const dataToArchive = db.exec(`
    SELECT m.*, s.number as standard_number, s.terminal_number,
           u.username as measured_by_name
    FROM measurements m
    JOIN standards s ON m.standard_id = s.id
    JOIN users u ON m.measured_by = u.id
    WHERE m.measured_at < datetime('${threeYearsAgo.toISOString()}')
    ORDER BY m.measured_at
  `);

  if (dataToArchive.length > 0) {
    const measurementsToArchive = dataToArchive[0].values.map(row => ({
      id: row[0],
      standard_id: row[1],
      ch_value: row[2],
      cw_value: row[3],
      tension_value: row[4],
      status: row[5],
      measured_at: row[6],
      measured_by: row[7],
      standard_number: row[8],
      terminal_number: row[9],
      measured_by_name: row[10]
    }));

    // Agrupar por mes/año
    const groupedData: { [key: string]: any[] } = {};
    measurementsToArchive.forEach(measurement => {
      const date = new Date(measurement.measured_at);
      const monthKey = format(date, 'yyyy-MM', { locale: es });
      
      if (!groupedData[monthKey]) {
        groupedData[monthKey] = [];
      }
      groupedData[monthKey].push(measurement);
    });

    // Archivar cada mes
    for (const [monthYear, measurements] of Object.entries(groupedData)) {
      const [year, month] = monthYear.split('-');
      const monthName = format(new Date(parseInt(year), parseInt(month) - 1, 1), 'MMMM', { locale: es });
      
      try {
        db.exec(`
          INSERT OR REPLACE INTO archived_data (month, year, data)
          VALUES ('${monthName}', ${year}, '${JSON.stringify(measurements)}')
        `);

        // Eliminar datos originales después de archivar
        const measurementIds = measurements.map(m => m.id).join(',');
        if (measurementIds) {
          db.exec(`DELETE FROM measurements WHERE id IN (${measurementIds})`);
        }
        
        console.log(`Archivado: ${monthName} ${year} - ${measurements.length} mediciones`);
      } catch (error) {
        console.error(`Error archivando datos de ${monthName} ${year}:`, error);
      }
    }
  }
}

export function getArchivedMonths(): Array<{ month: string; year: number; count: number }> {
  const db = getDatabase();
  
  const result = db.exec(`
    SELECT month, year, data
    FROM archived_data
    ORDER BY year DESC, 
      CASE month 
        WHEN 'enero' THEN 1
        WHEN 'febrero' THEN 2
        WHEN 'marzo' THEN 3
        WHEN 'abril' THEN 4
        WHEN 'mayo' THEN 5
        WHEN 'junio' THEN 6
        WHEN 'julio' THEN 7
        WHEN 'agosto' THEN 8
        WHEN 'septiembre' THEN 9
        WHEN 'octubre' THEN 10
        WHEN 'noviembre' THEN 11
        WHEN 'diciembre' THEN 12
      END DESC
  `);

  if (result.length > 0) {
    return result[0].values.map(row => {
      const data = JSON.parse(row[2] as string);
      return {
        month: row[0] as string,
        year: row[1] as number,
        count: data.length
      };
    });
  }

  return [];
}

export function getArchivedData(month: string, year: number): any[] {
  const db = getDatabase();
  
  const result = db.exec(`
    SELECT data FROM archived_data 
    WHERE month = '${month}' AND year = ${year}
  `);

  if (result.length > 0) {
    return JSON.parse(result[0].values[0][0] as string);
  }

  return [];
}

export function getCurrentAvailableMonths(): Array<{ month: string; year: number; monthNum: number }> {
  const db = getDatabase();
  
  const result = db.exec(`
    SELECT DISTINCT 
      strftime('%Y', measured_at) as year,
      strftime('%m', measured_at) as month_num,
      COUNT(*) as count
    FROM measurements 
    GROUP BY strftime('%Y-%m', measured_at)
    ORDER BY year DESC, month_num DESC
  `);

  if (result.length > 0) {
    return result[0].values.map(row => {
      const year = parseInt(row[0] as string);
      const monthNum = parseInt(row[1] as string);
      const date = new Date(year, monthNum - 1, 1);
      const monthName = format(date, 'MMMM', { locale: es });
      
      return {
        month: monthName,
        year: year,
        monthNum: monthNum
      };
    });
  }

  return [];
}