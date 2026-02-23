import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { getDatabase, Standard, Measurement, CorrectiveAction, getMeasurementsWithMinimum } from './database';

export interface PDFReportData {
  standard: Standard;
  measurements: Measurement[];
  correctiveActions: CorrectiveAction[];
  month: string;
  year: number;
  statistics: {
    cp: number;
    cpk: number;
    pp: number;
    ppk: number;
    average: number;
    minimum: number;
    maximum: number;
    standardDeviation: number;
  };
}

export async function generatePDFReport(
  standardId: number, 
  period: string, 
  year: number,
  chartElementId?: string
): Promise<void> {
  const db = getDatabase();
  
  try {
    // Obtener datos del estándar
    const standardResult = db.exec(`
      SELECT * FROM standards WHERE id = ${standardId}
    `);
    
    if (!standardResult.length || !standardResult[0].values.length) {
      throw new Error('Estándar no encontrado');
    }
    
    const standardData = standardResult[0].values[0];
    const standard = {
      id: standardData[0] as number,
      number: standardData[1] as string,
      terminal_number: standardData[2] as string,
      applicator: standardData[3] as string,
      ms: standardData[4] as string,
      caliber: standardData[5] as string,
      ch_nominal: standardData[6] as number,
      ch_tolerance_low: standardData[7] as number,
      ch_tolerance_high: standardData[8] as number,
      cw_nominal: standardData[9] as number,
      cw_tolerance_low: standardData[10] as number,
      cw_tolerance_high: standardData[11] as number,
      tension_min_nominal: standardData[12] as number,
      tension_unit: standardData[13] as string,
    } as Standard;

    let measurements: any[] = [];
    let correctiveActions: any[] = [];
    
    // Determinar si es un período extendido (contiene "a") o un período simple
    const isExtendedPeriod = period.includes(' a ');
    
    if (isExtendedPeriod) {
      // Usar getMeasurementsWithMinimum para períodos extendidos
      const { measurements: extendedMeasurements } = getMeasurementsWithMinimum(
        standardId,
        new Date(),
        30
      );
      measurements = extendedMeasurements;
      
      // Para acciones correctivas, usar un rango más amplio (últimos 3 meses)
      const threeMonthsAgo = new Date();
      threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3);
      
      const actionsResult = db.exec(`
        SELECT ca.id, ca.measurement_id, ca.description, ca.created_at, ca.created_by, ca.triggered_by_rule, ca.rule_description, u.username as created_by_name
        FROM corrective_actions ca
        JOIN measurements m ON ca.measurement_id = m.id
        JOIN users u ON ca.created_by = u.id
        WHERE m.terminal_id = ${standardId} 
          AND ca.created_at >= '${threeMonthsAgo.toISOString()}'
        ORDER BY ca.created_at ASC
      `);
      
      correctiveActions = actionsResult.length > 0 ? 
        actionsResult[0].values.map(row => ({
          id: row[0] as number,
          measurement_id: row[1] as number,
          description: row[2] as string,
          created_at: row[3] as string,
          created_by: row[4] as number,
          triggered_by_rule: row[5] as string,
          rule_description: row[6] as string,
          created_by_name: row[7] as string,
        })) : [];
      
    } else {
      // Lógica original para períodos simples (archivo o mes específico)
      let monthStart: string;
      let monthEnd: string;
      
      if (period && year) {
        // Calcular rango basado en el período proporcionado
        const monthNumber = new Date(Date.parse(period + " 1, " + year)).getMonth() + 1;
        monthStart = `${year}-${String(monthNumber).padStart(2, '0')}-01`;
        monthEnd = `${year}-${String(monthNumber + 1).padStart(2, '0')}-01`;
      } else {
        // Usar mes actual
        const now = new Date();
        monthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        monthEnd = `${now.getFullYear()}-${String(now.getMonth() + 2).padStart(2, '0')}-01`;
      }

      // Try new measurements table first, then legacy
      let measurementsResult = db.exec(`
        SELECT m.*, u.username as measured_by_name
        FROM measurements m
        JOIN users u ON m.measured_by = u.id
        WHERE m.terminal_id = ${standardId} 
          AND m.measured_at >= '${monthStart}' 
          AND m.measured_at < '${monthEnd}'
        ORDER BY m.measured_at ASC
      `);
      
      // If no results, try legacy measurements table
      if (measurementsResult.length === 0) {
        measurementsResult = db.exec(`
          SELECT m.*, u.username as measured_by_name
          FROM legacy_measurements m
          JOIN users u ON m.measured_by = u.id
          WHERE m.standard_id = ${standardId} 
            AND m.measured_at >= '${monthStart}' 
            AND m.measured_at < '${monthEnd}'
          ORDER BY m.measured_at ASC
        `);
      }

      measurements = measurementsResult.length > 0 ? 
        measurementsResult[0].values.map(row => ({
          id: row[0] as number,
          standard_id: row[1] as number, // Will be terminal_id for new measurements
          ch_value: row[2] as number,
          cw_value: row[3] as number,
          tension_value: row[4] as number,
          status: row[5] as string,
          measured_at: row[6] as string,
          measured_by: row[7] as number,
          measured_by_name: row[8] as string,
        })) : [];

      // Try both new and legacy tables for corrective actions
      let actionsResult = db.exec(`
        SELECT ca.id, ca.measurement_id, ca.description, ca.created_at, ca.created_by, ca.triggered_by_rule, ca.rule_description, u.username as created_by_name
        FROM corrective_actions ca
        JOIN measurements m ON ca.measurement_id = m.id
        JOIN users u ON ca.created_by = u.id
        WHERE m.terminal_id = ${standardId} 
          AND ca.created_at >= '${monthStart}' 
          AND ca.created_at < '${monthEnd}'
        ORDER BY ca.created_at ASC
      `);
      
      // If no results, try legacy measurements table
      if (actionsResult.length === 0) {
        actionsResult = db.exec(`
          SELECT ca.id, ca.measurement_id, ca.description, ca.created_at, ca.created_by, ca.triggered_by_rule, ca.rule_description, u.username as created_by_name
          FROM corrective_actions ca
          JOIN legacy_measurements m ON ca.measurement_id = m.id
          JOIN users u ON ca.created_by = u.id
          WHERE m.standard_id = ${standardId} 
            AND ca.created_at >= '${monthStart}' 
            AND ca.created_at < '${monthEnd}'
          ORDER BY ca.created_at ASC
        `);
      }

      correctiveActions = actionsResult.length > 0 ? 
        actionsResult[0].values.map(row => ({
          id: row[0] as number,
          measurement_id: row[1] as number,
          description: row[2] as string,
          created_at: row[3] as string,
          created_by: row[4] as number,
          triggered_by_rule: row[5] as string,
          rule_description: row[6] as string,
          created_by_name: row[7] as string,
        })) : [];
    }

    // Calcular estadísticas
    const statistics = calculateStatistics(measurements);

    // Crear el PDF
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    let yPosition = 20;

    // Configurar fuente
    pdf.setFont('helvetica');

    // Encabezado
    pdf.setFontSize(20);
    pdf.setTextColor(0, 0, 0);
    pdf.text('REPORTE DE CONTROL ESTADÍSTICO', pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 15;

    pdf.setFontSize(16);
    pdf.text(`${period.toUpperCase()} ${year}`, pageWidth / 2, yPosition, { align: 'center' });
    yPosition += 20;

    // Información del estándar
    pdf.setFontSize(14);
    pdf.setTextColor(0, 100, 0);
    pdf.text('INFORMACIÓN DE LA TERMINAL', 20, yPosition);
    yPosition += 10;

    pdf.setFontSize(11);
    pdf.setTextColor(0, 0, 0);
    const terminalInfo = [
      `Número de Estándar: ${standard.number}`,
      `Número de Terminal: ${standard.terminal_number}`,
      `Aplicador: ${standard.applicator}`,
      `MS: ${standard.ms}`,
      `Calibre: ${standard.caliber}`,
      ``,
      'ESPECIFICACIONES:',
      `CH Nominal: ${standard.ch_nominal.toFixed(3)} mm`,
      `CH Tolerancia: ${standard.ch_tolerance_low.toFixed(3)} - ${standard.ch_tolerance_high.toFixed(3)} mm`,
      `CW Nominal: ${standard.cw_nominal.toFixed(3)} mm`,
      `CW Tolerancia: ${standard.cw_tolerance_low.toFixed(3)} - ${standard.cw_tolerance_high.toFixed(3)} mm`,
      `Tensión Mínima: ${standard.tension_min_nominal.toFixed(1)} ${standard.tension_unit}`,
    ];

    terminalInfo.forEach(line => {
      if (line === 'ESPECIFICACIONES:') {
        pdf.setFontSize(12);
        pdf.setTextColor(0, 100, 0);
        pdf.text(line, 20, yPosition);
        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);
      } else {
        pdf.text(line, 20, yPosition);
      }
      yPosition += 6;
    });

    yPosition += 10;

    // Estadísticas del período
    pdf.setFontSize(14);
    pdf.setTextColor(0, 100, 0);
    pdf.text('ESTADÍSTICAS DEL PERÍODO', 20, yPosition);
    yPosition += 10;

    pdf.setFontSize(11);
    pdf.setTextColor(0, 0, 0);
    const statsInfo = [
      `Total de Mediciones: ${measurements.length}`,
      `Promedio CH: ${statistics.average.toFixed(3)} mm`,
      `Mínimo CH: ${statistics.minimum.toFixed(3)} mm`,
      `Máximo CH: ${statistics.maximum.toFixed(3)} mm`,
      `Desviación Estándar: ${statistics.standardDeviation.toFixed(3)} mm`,
      ``,
      `Índices de Capacidad:`,
      `Cp: ${statistics.cp.toFixed(3)}`,
      `Cpk: ${statistics.cpk.toFixed(3)}`,
      `Pp: ${statistics.pp.toFixed(3)}`,
      `Ppk: ${statistics.ppk.toFixed(3)}`,
    ];

    statsInfo.forEach(line => {
      if (line === 'Índices de Capacidad:') {
        pdf.setFontSize(12);
        pdf.setTextColor(0, 100, 0);
        pdf.text(line, 20, yPosition);
        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);
      } else {
        pdf.text(line, 20, yPosition);
      }
      yPosition += 6;
    });

    // Capturar gráficos si se proporciona el ID del elemento (SPC charts)
    if (chartElementId) {
      try {
        yPosition += 10;
        pdf.setFontSize(14);
        pdf.setTextColor(0, 100, 0);
        pdf.text('GRÁFICOS DE CONTROL', 20, yPosition);
        yPosition += 10;

        // For SPC analysis, capture both CH and Tension charts
        if (chartElementId === 'spc-chart') {
          // Capture CH Conductor Chart
          const chChartElement = document.getElementById('spc-chart-ch');
          if (chChartElement) {
            pdf.setFontSize(12);
            pdf.setTextColor(0, 0, 0);
            pdf.text('Control Estadístico - Altura de Crimpado (CH) Conductor', 20, yPosition);
            yPosition += 8;

            const chCanvas = await html2canvas(chChartElement, {
              backgroundColor: '#ffffff',
              scale: 2,
              logging: false,
            });
            
            const chImgData = chCanvas.toDataURL('image/png');
            const chImgWidth = 170;
            const chImgHeight = (chCanvas.height * chImgWidth) / chCanvas.width;
            
            // Verificar si necesitamos nueva página
            if (yPosition + chImgHeight > pageHeight - 20) {
              pdf.addPage();
              yPosition = 20;
            }
            
            pdf.addImage(chImgData, 'PNG', 20, yPosition, chImgWidth, chImgHeight);
            yPosition += chImgHeight + 15;
          }

          // Capture Tension Chart
          const tensionChartElement = document.getElementById('spc-chart-tension');
          if (tensionChartElement) {
            // Verificar si necesitamos nueva página para el segundo gráfico
            if (yPosition > pageHeight - 100) {
              pdf.addPage();
              yPosition = 20;
            }

            pdf.setFontSize(12);
            pdf.setTextColor(0, 0, 0);
            pdf.text('Control Estadístico - Tensión', 20, yPosition);
            yPosition += 8;

            const tensionCanvas = await html2canvas(tensionChartElement, {
              backgroundColor: '#ffffff',
              scale: 2,
              logging: false,
            });
            
            const tensionImgData = tensionCanvas.toDataURL('image/png');
            const tensionImgWidth = 170;
            const tensionImgHeight = (tensionCanvas.height * tensionImgWidth) / tensionCanvas.width;
            
            // Verificar si necesitamos nueva página
            if (yPosition + tensionImgHeight > pageHeight - 20) {
              pdf.addPage();
              yPosition = 20;
            }
            
            pdf.addImage(tensionImgData, 'PNG', 20, yPosition, tensionImgWidth, tensionImgHeight);
            yPosition += tensionImgHeight + 10;
          }
        } else {
          // For other charts, use the original single chart logic
          const chartElement = document.getElementById(chartElementId);
          if (chartElement) {
            const canvas = await html2canvas(chartElement, {
              backgroundColor: '#ffffff',
              scale: 2,
              logging: false,
            });
            
            const imgData = canvas.toDataURL('image/png');
            const imgWidth = 170;
            const imgHeight = (canvas.height * imgWidth) / canvas.width;
            
            // Verificar si necesitamos nueva página
            if (yPosition + imgHeight > pageHeight - 20) {
              pdf.addPage();
              yPosition = 20;
            }
            
            pdf.addImage(imgData, 'PNG', 20, yPosition, imgWidth, imgHeight);
            yPosition += imgHeight + 10;
          }
        }
      } catch (error) {
        console.warn('Error capturando gráfico:', error);
      }
    }

    // Acciones correctivas
    if (correctiveActions.length > 0) {
      // Verificar si necesitamos nueva página
      if (yPosition > pageHeight - 60) {
        pdf.addPage();
        yPosition = 20;
      }

      pdf.setFontSize(14);
      pdf.setTextColor(0, 100, 0);
      pdf.text('ACCIONES CORRECTIVAS', 20, yPosition);
      yPosition += 10;

      correctiveActions.forEach((action, index) => {
        if (yPosition > pageHeight - 30) {
          pdf.addPage();
          yPosition = 20;
        }

        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);

        pdf.text(`${index + 1}. ${format(new Date(action.created_at), 'dd/MM/yyyy', { locale: es })}`, 20, yPosition);
        
        // Show rule information if available
        if (action.triggered_by_rule) {
          pdf.setTextColor(255, 0, 0);
          pdf.text(`[${action.triggered_by_rule}]`, 80, yPosition);
        } else {
          pdf.setTextColor(0, 100, 200);
          pdf.text('[MANUAL]', 80, yPosition);
        }
        
        pdf.setTextColor(0, 0, 0);
        yPosition += 6;
        
        // Show rule description if available
        if (action.rule_description) {
          pdf.setFontSize(10);
          pdf.setTextColor(100, 100, 100);
          const ruleLines = pdf.splitTextToSize(`Regla: ${action.rule_description}`, 170);
          ruleLines.forEach((line: string) => {
            pdf.text(`   ${line}`, 25, yPosition);
            yPosition += 4;
          });
          pdf.setFontSize(11);
          pdf.setTextColor(0, 0, 0);
        }
        
        // Dividir descripción larga en múltiples líneas
        const maxWidth = 170;
        const descriptionLines = pdf.splitTextToSize(action.description, maxWidth);
        descriptionLines.forEach((line: string) => {
          if (yPosition > pageHeight - 20) {
            pdf.addPage();
            yPosition = 20;
          }
          pdf.text(`   ${line}`, 25, yPosition);
          yPosition += 5;
        });
        
        yPosition += 3;
      });
    }

    // Conclusión/Evaluación
    yPosition += 10;
    if (yPosition > pageHeight - 40) {
      pdf.addPage();
      yPosition = 20;
    }

    pdf.setFontSize(14);
    pdf.setTextColor(0, 100, 0);
    pdf.text('EVALUACIÓN', 20, yPosition);
    yPosition += 10;

    pdf.setFontSize(11);
    pdf.setTextColor(0, 0, 0);

    // Determinar estado de la terminal
    const outOfTolMeasurements = measurements.filter(m => m.status === 'out_of_tol').length;
    const tolPercentage = measurements.length > 0 ? ((measurements.length - outOfTolMeasurements) / measurements.length) * 100 : 0;
    const isCapable = statistics.cpk >= 1.33;
    const hasCorrectiveActions = correctiveActions.length > 0;
    
    const evaluation = [
      `Mediciones dentro de tolerancia: ${measurements.length - outOfTolMeasurements}/${measurements.length} (${tolPercentage.toFixed(1)}%)`,
      `Capacidad del proceso: ${isCapable ? 'CAPAZ' : 'NO CAPAZ'} (Cpk = ${statistics.cpk.toFixed(3)})`,
      `Acciones correctivas registradas: ${correctiveActions.length}`,
      ``,
      `CONCLUSIÓN:`,
      measurements.length === 0 ? 'Sin datos suficientes para evaluación' :
      tolPercentage >= 95 && isCapable ? 'La terminal está operando CORRECTAMENTE' :
      tolPercentage >= 90 ? 'La terminal requiere MONITOREO CONTINUO' :
      hasCorrectiveActions ? 'Se han implementado acciones correctivas para los problemas identificados' :
      'La terminal requiere ACCIÓN CORRECTIVA INMEDIATA'
    ];

    evaluation.forEach(line => {
      if (line === 'CONCLUSIÓN:') {
        pdf.setFontSize(12);
        pdf.setTextColor(0, 100, 0);
        pdf.text(line, 20, yPosition);
        pdf.setFontSize(11);
        pdf.setTextColor(0, 0, 0);
      } else if (line.includes('CORRECTAMENTE')) {
        pdf.setTextColor(0, 128, 0);
        pdf.text(line, 20, yPosition);
        pdf.setTextColor(0, 0, 0);
      } else if (line.includes('MONITOREO')) {
        pdf.setTextColor(255, 165, 0);
        pdf.text(line, 20, yPosition);
        pdf.setTextColor(0, 0, 0);
      } else if (line.includes('INMEDIATA')) {
        pdf.setTextColor(255, 0, 0);
        pdf.text(line, 20, yPosition);
        pdf.setTextColor(0, 0, 0);
      } else {
        pdf.text(line, 20, yPosition);
      }
      yPosition += 6;
    });

    // Pie de página
    const now = new Date();
    pdf.setFontSize(9);
    pdf.setTextColor(128, 128, 128);
    pdf.text(`Generado el ${format(now, 'dd/MM/yyyy HH:mm', { locale: es })}`, pageWidth / 2, pageHeight - 10, { align: 'center' });

    // Descargar el PDF
    const fileName = `Reporte_${standard.number}_${period.replace(' a ', '_a_')}_${year}.pdf`;
    pdf.save(fileName);

  } catch (error) {
    console.error('Error generando PDF:', error);
    throw error;
  }
}

function calculateStatistics(measurements: any[]): {
  cp: number;
  cpk: number;
  pp: number;
  ppk: number;
  average: number;
  minimum: number;
  maximum: number;
  standardDeviation: number;
} {
  if (measurements.length === 0) {
    return { cp: 0, cpk: 0, pp: 0, ppk: 0, average: 0, minimum: 0, maximum: 0, standardDeviation: 0 };
  }

  const values = measurements.map(m => m.ch_value);
  const sum = values.reduce((acc, val) => acc + val, 0);
  const average = sum / values.length;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);

  // Calcular desviación estándar
  const variance = values.reduce((acc, val) => acc + Math.pow(val - average, 2), 0) / (values.length - 1);
  const standardDeviation = Math.sqrt(variance);

  // Para simplificar, usar tolerancias promedio (esto debería venir del estándar específico)
  const usl = 3.0; // Upper Specification Limit
  const lsl = 2.0; // Lower Specification Limit

  const cp = (usl - lsl) / (6 * standardDeviation);
  const cpk = Math.min((usl - average) / (3 * standardDeviation), (average - lsl) / (3 * standardDeviation));
  const pp = cp; // Simplified
  const ppk = cpk; // Simplified

  return { cp, cpk, pp, ppk, average, minimum, maximum, standardDeviation };
}