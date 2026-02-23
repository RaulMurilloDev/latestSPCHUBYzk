import { getDatabase } from './database';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import jsPDF from 'jspdf';

export interface BackupStatus {
  hasOldData: boolean;
  oldestDataDate: Date | null;
  recordsOlderThan3Years: number;
  recordsOlderThan3Point5Years: number;
  lastBackupDate: string | null;
  lastReminderDate: string | null;
  shouldShowReminder: boolean;
  isMandatory: boolean;
}

export function getBackupStatus(): BackupStatus {
  const db = getDatabase();
  const now = new Date();
  
  // Fechas de corte
  const threeYearsAgo = new Date(now.getFullYear() - 3, now.getMonth(), now.getDate());
  const threePointFiveYearsAgo = new Date(now.getFullYear() - 3, now.getMonth() - 6, now.getDate());
  
  // Obtener registros antiguos
  const oldRecordsQuery = db.exec(`
    SELECT 
      COUNT(*) as count_3_years,
      MIN(measured_at) as oldest_date
    FROM measurements 
    WHERE measured_at < datetime('${threeYearsAgo.toISOString()}')
  `);

  const veryOldRecordsQuery = db.exec(`
    SELECT COUNT(*) as count_3_5_years
    FROM measurements 
    WHERE measured_at < datetime('${threePointFiveYearsAgo.toISOString()}')
  `);

  let recordsOlderThan3Years = 0;
  let recordsOlderThan3Point5Years = 0;
  let oldestDataDate: Date | null = null;

  if (oldRecordsQuery.length > 0) {
    const result = oldRecordsQuery[0].values[0];
    recordsOlderThan3Years = result[0] as number;
    if (result[1]) {
      oldestDataDate = new Date(result[1] as string);
    }
  }

  if (veryOldRecordsQuery.length > 0) {
    recordsOlderThan3Point5Years = veryOldRecordsQuery[0].values[0][0] as number;
  }

  // Obtener fechas de último backup y recordatorio
  const lastBackupDate = localStorage.getItem('lastBackupDate');
  const lastReminderDate = localStorage.getItem('lastReminderDate');
  
  // Determinar si debe mostrar recordatorio (mensual)
  let shouldShowReminder = false;
  if (recordsOlderThan3Years > 0) {
    if (!lastReminderDate) {
      shouldShowReminder = true;
    } else {
      const lastReminder = new Date(lastReminderDate);
      const oneMonthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      shouldShowReminder = lastReminder < oneMonthAgo;
    }
  }

  return {
    hasOldData: recordsOlderThan3Years > 0,
    oldestDataDate,
    recordsOlderThan3Years,
    recordsOlderThan3Point5Years,
    lastBackupDate,
    lastReminderDate,
    shouldShowReminder,
    isMandatory: recordsOlderThan3Point5Years > 0
  };
}

export function dismissReminder(): void {
  localStorage.setItem('lastReminderDate', new Date().toISOString());
}

export function markBackupCompleted(): void {
  const now = new Date().toISOString();
  localStorage.setItem('lastBackupDate', now);
  localStorage.setItem('lastReminderDate', now);
}

export async function exportToCSV(): Promise<string> {
  const db = getDatabase();
  const threeYearsAgo = new Date(new Date().getFullYear() - 3, new Date().getMonth(), new Date().getDate());
  
  const result = db.exec(`
    SELECT 
      m.id,
      s.number as standard_number,
      s.terminal_number,
      m.ch_value,
      m.cw_value,
      m.tension_value,
      m.status,
      m.measured_at,
      u.username as measured_by
    FROM measurements m
    JOIN standards s ON m.standard_id = s.id
    JOIN users u ON m.measured_by = u.id
    WHERE m.measured_at < datetime('${threeYearsAgo.toISOString()}')
    ORDER BY m.measured_at DESC
  `);

  if (result.length === 0) {
    throw new Error('No hay datos para exportar');
  }

  const headers = [
    'ID',
    'Número de Estándar',
    'Número de Terminal',
    'Valor CH',
    'Valor CW',
    'Valor de Tensión',
    'Estado',
    'Fecha de Medición',
    'Medido por'
  ];

  let csvContent = headers.join(',') + '\n';
  
  result[0].values.forEach(row => {
    const formattedRow = row.map(cell => {
      if (cell === null) return '';
      if (typeof cell === 'string' && cell.includes(',')) {
        return `"${cell.replace(/"/g, '""')}"`;
      }
      return cell.toString();
    });
    csvContent += formattedRow.join(',') + '\n';
  });

  return csvContent;
}

export async function exportToPDF(): Promise<ArrayBuffer> {
  const db = getDatabase();
  const threeYearsAgo = new Date(new Date().getFullYear() - 3, new Date().getMonth(), new Date().getDate());
  
  const result = db.exec(`
    SELECT 
      m.id,
      s.number as standard_number,
      s.terminal_number,
      m.ch_value,
      m.cw_value,
      m.tension_value,
      m.status,
      m.measured_at,
      u.username as measured_by
    FROM measurements m
    JOIN standards s ON m.standard_id = s.id
    JOIN users u ON m.measured_by = u.id
    WHERE m.measured_at < datetime('${threeYearsAgo.toISOString()}')
    ORDER BY m.measured_at DESC
    LIMIT 1000
  `);

  if (result.length === 0) {
    throw new Error('No hay datos para exportar');
  }

  const doc = new jsPDF();
  const pageHeight = doc.internal.pageSize.height;
  let yPosition = 20;

  // Título
  doc.setFontSize(16);
  doc.text('Respaldo de Mediciones - Datos Antiguos', 20, yPosition);
  yPosition += 10;

  doc.setFontSize(12);
  doc.text(`Generado el: ${format(new Date(), 'dd/MM/yyyy HH:mm', { locale: es })}`, 20, yPosition);
  yPosition += 10;

  doc.text(`Total de registros: ${result[0].values.length}`, 20, yPosition);
  yPosition += 15;

  // Encabezados
  doc.setFontSize(8);
  const headers = ['ID', 'Estándar', 'Terminal', 'CH', 'CW', 'Tensión', 'Estado', 'Fecha', 'Medido por'];
  const colWidths = [15, 20, 18, 15, 15, 20, 20, 25, 30];
  
  let xPosition = 10;
  headers.forEach((header, index) => {
    doc.text(header, xPosition, yPosition);
    xPosition += colWidths[index];
  });
  yPosition += 5;

  // Datos
  result[0].values.forEach((row, index) => {
    if (yPosition > pageHeight - 20) {
      doc.addPage();
      yPosition = 20;
    }

    xPosition = 10;
    row.forEach((cell, cellIndex) => {
      let cellValue = '';
      if (cell !== null) {
        if (cellIndex === 7) { // Fecha
          cellValue = format(new Date(cell as string), 'dd/MM/yy', { locale: es });
        } else {
          cellValue = cell.toString().substring(0, 12); // Truncar texto largo
        }
      }
      doc.text(cellValue, xPosition, yPosition);
      xPosition += colWidths[cellIndex];
    });
    yPosition += 4;
  });

  return doc.output('arraybuffer');
}

export function downloadFile(content: BlobPart, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}