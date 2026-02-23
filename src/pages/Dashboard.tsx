import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { getDatabase, Standard, LegacyMeasurement as Measurement } from '@/lib/database';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { Activity, BarChart3 } from 'lucide-react';

import { toast } from 'sonner';

export default function Dashboard() {
  const [standards, setStandards] = useState<Standard[]>([]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [pendingStandards, setPendingStandards] = useState<{ [key: number]: string }>({});
  const [otherReasons, setOtherReasons] = useState<{ [key: number]: string }>({});
  const [dailyStats, setDailyStats] = useState({ totalStandards: 0, recordsToday: 0 });
  const [currentDate, setCurrentDate] = useState(new Date());
  const [standardsStatus, setStandardsStatus] = useState<{ [key: number]: { status: string; color: string; hasRecentMeasurement: boolean } }>({});

  const loadData = useCallback(() => {
    const db = getDatabase();
    
    // Load standards
    const standardsResult = db.exec(`
      SELECT id, number, terminal_number, ch_nominal, ch_tolerance_low, ch_tolerance_high,
             cw_nominal, cw_tolerance_low, cw_tolerance_high, created_at
      FROM standards ORDER BY id
    `);
    
    let standardsData: Standard[] = [];
    if (standardsResult.length > 0) {
      standardsData = standardsResult[0].values.map(row => ({
        id: row[0] as number,
        number: row[1] as string,
        terminal_number: row[2] as string,
        ch_nominal: row[3] as number,
        ch_tolerance_low: row[4] as number,
        ch_tolerance_high: row[5] as number,
        cw_nominal: row[6] as number,
        cw_tolerance_low: row[7] as number,
        cw_tolerance_high: row[8] as number,
        created_at: row[9] as string,
      })) as Standard[];
      setStandards(standardsData);
    } else {
      setStandards([]);
    }

    // Load measurements based on current date
    const monthStart = startOfMonth(currentDate).toISOString();
    const monthEnd = endOfMonth(currentDate).toISOString();

    // Try new measurements table first
    let measurementsResult = db.exec(`
      SELECT m.id, m.terminal_id as standard_id, m.ch_conductor_value as ch_value, 
             m.cw_conductor_value as cw_value, m.tension_value, 
             m.status, m.measured_at, m.measured_by, t.terminal_number as standard_number
      FROM measurements m
      JOIN terminals t ON m.terminal_id = t.id
      WHERE m.measured_at >= '${monthStart}' AND m.measured_at <= '${monthEnd}'
      ORDER BY m.measured_at DESC
    `);

    // If no results in new table, try legacy measurements
    if (measurementsResult.length === 0) {
      measurementsResult = db.exec(`
        SELECT m.id, m.standard_id, m.ch_value, m.cw_value, m.tension_value, 
               m.status, m.measured_at, m.measured_by, s.number as standard_number
        FROM legacy_measurements m
        JOIN standards s ON m.standard_id = s.id
        WHERE m.measured_at >= '${monthStart}' AND m.measured_at <= '${monthEnd}'
        ORDER BY m.measured_at DESC
      `);
    }

    let measurementsData: (Measurement & { standard_number: string })[] = [];
    if (measurementsResult.length > 0) {
      measurementsData = measurementsResult[0].values.map(row => ({
        id: row[0] as number,
        standard_id: row[1] as number,
        ch_value: row[2] as number,
        cw_value: row[3] as number,
        tension_value: row[4] as number,
        status: row[5] as string,
        measured_at: row[6] as string,
        measured_by: row[7] as number,
        standard_number: row[8] as string,
      })) as (Measurement & { standard_number: string })[];
      setMeasurements(measurementsData);
    } else {
      setMeasurements([]);
    }

    // Calculate stats for today
    const today = format(new Date(), 'yyyy-MM-dd');
    
    const todayMeasurementsResult = db.exec(`
      SELECT COUNT(*) as count
      FROM measurements 
      WHERE DATE(measured_at) = '${today}'
    `);
    
    const recordsToday = todayMeasurementsResult.length > 0 ? 
      todayMeasurementsResult[0].values[0][0] as number : 0;

    setDailyStats({
      totalStandards: standardsResult.length > 0 ? standardsResult[0].values.length : 0,
      recordsToday: recordsToday
    });

    // Calculate standards status once to avoid render loop
    calculateStandardsStatus(standardsData, measurementsData);
  }, [currentDate]);

  const calculateStandardsStatus = useCallback((standardsData: Standard[], measurementsData: Measurement[]) => {
    const statusMap: { [key: number]: { status: string; color: string; hasRecentMeasurement: boolean } } = {};
    const db = getDatabase();

    standardsData.forEach(standard => {
      const recentMeasurements = measurementsData.filter(
        m => m.standard_id === standard.id && 
        new Date(m.measured_at) >= new Date(Date.now() - 24 * 60 * 60 * 1000)
      );
      
      const hasRecentMeasurement = recentMeasurements.length > 0;
      let bgColor = 'bg-muted border border-border'; // Default grey
      let status = 'pending';

      if (hasRecentMeasurement) {
        const lastMeasurement = measurementsData
          .filter(m => m.standard_id === standard.id)
          .sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime())[0];

        // Check for pending actions
        let pendingActionResult = db.exec(`
          SELECT COUNT(*) as count FROM measurements m
          WHERE m.terminal_id = ${standard.id} AND m.status = 'out_of_tol'
            AND m.id NOT IN (
              SELECT DISTINCT ca.measurement_id 
              FROM corrective_actions ca 
              WHERE ca.measurement_id IS NOT NULL
            )
            AND DATE(m.measured_at) >= DATE('now', '-7 days')
        `);
        
        // Try legacy table if no results
        if (pendingActionResult.length === 0 || pendingActionResult[0].values[0][0] === 0) {
          pendingActionResult = db.exec(`
            SELECT COUNT(*) as count FROM legacy_measurements m
            WHERE m.standard_id = ${standard.id} AND m.status = 'out_of_tol'
              AND m.id NOT IN (
                SELECT DISTINCT ca.measurement_id 
                FROM corrective_actions ca 
                WHERE ca.measurement_id IS NOT NULL
              )
              AND DATE(m.measured_at) >= DATE('now', '-7 days')
          `);
        }
        
        const hasPendingAction = pendingActionResult.length > 0 && pendingActionResult[0].values[0][0] > 0;
        
        if (hasPendingAction) {
          bgColor = 'bg-red-500';
          status = 'action_pending';
        } else if (lastMeasurement?.status === 'in_tol') {
          bgColor = 'bg-green-500';
          status = 'in_tolerance';
        } else if (lastMeasurement?.status === 'out_of_tol') {
          bgColor = 'bg-yellow-500';
          status = 'pending_new_measurement';
        }
      } else {
        const standardStatus = getStandardStatus(standard.id);
        if (standardStatus === 'justified') {
          bgColor = 'bg-yellow-500';
          status = 'justified';
        }
      }

      statusMap[standard.id] = {
        status,
        color: bgColor,
        hasRecentMeasurement
      };
    });

    setStandardsStatus(statusMap);
  }, [measurements, pendingStandards]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const getStandardStatus = (standardId: number) => {
    const recentMeasurements = measurements.filter(
      m => m.standard_id === standardId && 
      new Date(m.measured_at) >= new Date(Date.now() - 24 * 60 * 60 * 1000)
    );
    
    if (recentMeasurements.length === 0) {
      const lastMeasurement = measurements
        .filter(m => m.standard_id === standardId)
        .sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime())[0];
      
      const daysSinceLastMeasurement = lastMeasurement ? 
        (Date.now() - new Date(lastMeasurement.measured_at).getTime()) / (1000 * 60 * 60 * 24) : 999;
      
      if (daysSinceLastMeasurement > 1) {
        return pendingStandards[standardId] ? 'justified' : 'overdue';
      }
      return pendingStandards[standardId] ? 'justified' : 'pending';
    }
    return 'ok';
  };

  const handleStandardStatusChange = (standardId: number, reason: string, checked: boolean) => {
    if (checked) {
      setPendingStandards(prev => ({ ...prev, [standardId]: reason }));
    } else {
      setPendingStandards(prev => {
        const newState = { ...prev };
        delete newState[standardId];
        return newState;
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Dashboard SPC</h1>
        <Button onClick={loadData} variant="outline" className="text-base">
          <Activity className="w-4 h-4 mr-2" />
          Actualizar
        </Button>
      </div>

      {/* Period Info */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Período Actual</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center space-y-2">
            <p className="text-2xl font-bold">
              {format(currentDate, 'MMMM yyyy', { locale: es })}
            </p>
            <p className="text-base text-muted-foreground">
              {measurements.length} mediciones registradas
            </p>
          </div>
          
          {/* Quick Stats */}
          <div className="grid grid-cols-2 gap-4 mt-6">
            <div className="flex items-center justify-between p-3 bg-muted rounded-md">
              <div className="flex items-center space-x-2">
                <Activity className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Registros Período</span>
              </div>
              <span className="text-lg font-bold">{measurements.length}</span>
            </div>

            <div className="flex items-center justify-between p-3 bg-muted rounded-md">
              <div className="flex items-center space-x-2">
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium">Total Estándares</span>
              </div>
              <span className="text-lg font-bold">{dailyStats.totalStandards}</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Standards Status - Full Width */}
      <Card>
        <CardHeader>
          <CardTitle>Estado de Estándares</CardTitle>
          <CardDescription>Vista general del estado de validación por estándar</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Legend */}
            <div className="flex items-center gap-4 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-muted border" />
                <span>No completado</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-green-500" />
                <span>En tolerancia</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-red-500" />
                <span>Acción pendiente</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded bg-yellow-500" />
                <span>Pendiente por tomar nueva medición</span>
              </div>
            </div>

            {/* Grid Container */}
            <div className="grid gap-1 p-4 bg-muted/20 rounded-lg" style={{ 
              gridTemplateColumns: 'repeat(auto-fit, minmax(16px, 1fr))',
              gridAutoRows: '16px',
              maxWidth: '100%'
            }}>
              {standards.map(standard => {
                const statusInfo = standardsStatus[standard.id] || { 
                  status: 'pending', 
                  color: 'bg-muted border border-border', 
                  hasRecentMeasurement: false 
                };
                
                const lastMeasurement = measurements
                  .filter(m => m.standard_id === standard.id)
                  .sort((a, b) => new Date(b.measured_at).getTime() - new Date(a.measured_at).getTime())[0];

                return (
                  <div
                    key={standard.id}
                    className={`w-4 h-4 rounded ${statusInfo.color} cursor-help transition-transform hover:scale-125`}
                    title={`${standard.number} - ${standard.terminal_number}\nEstado: ${
                      statusInfo.hasRecentMeasurement 
                        ? (lastMeasurement?.status === 'in_tol' ? 'En tolerancia' : 'Fuera de tolerancia')
                        : (statusInfo.status === 'justified' ? 'Justificado' : 'Pendiente')
                    }`}
                  />
                );
              })}
            </div>

            {/* Summary stats */}
            <div className="grid grid-cols-4 gap-2 text-center text-sm">
              <div className="p-2 bg-muted/50 rounded">
                <div className="font-medium text-lg">
                  {standards.filter(s => !measurements.some(m => 
                    m.standard_id === s.id && 
                    new Date(m.measured_at) >= new Date(Date.now() - 24 * 60 * 60 * 1000)
                  ) && getStandardStatus(s.id) !== 'justified').length}
                </div>
                <div className="text-xs text-muted-foreground">No completados</div>
              </div>
              <div className="p-2 bg-green-50 rounded">
                <div className="font-medium text-lg text-green-700">
                  {(() => {
                    const db = getDatabase();
                    // Count unique standards that are validated (have in-tolerance measurements OR implemented actions)
                    let result = db.exec(`
                      SELECT COUNT(DISTINCT m.terminal_id) as count FROM measurements m
                      WHERE DATE(m.measured_at) = DATE('now', 'localtime')
                        AND (
                          m.status = 'in_tol' 
                          OR (
                            m.status = 'out_of_tol' 
                            AND m.id IN (
                              SELECT ca.measurement_id 
                              FROM corrective_actions ca 
                              WHERE ca.status = 'implemented'
                            )
                          )
                        )
                    `);
                    
                    let count = result.length > 0 ? result[0].values[0][0] : 0;
                    
                    // Also check legacy measurements if no current measurements
                    if (count === 0) {
                      result = db.exec(`
                        SELECT COUNT(DISTINCT lm.standard_id) as count FROM legacy_measurements lm
                        WHERE DATE(lm.measured_at) = DATE('now', 'localtime')
                          AND (
                            lm.status = 'in_tol' 
                            OR (
                              lm.status = 'out_of_tol' 
                              AND lm.id IN (
                                SELECT ca.measurement_id 
                                FROM corrective_actions ca 
                                WHERE ca.status = 'implemented'
                              )
                            )
                          )
                      `);
                      count = result.length > 0 ? result[0].values[0][0] : 0;
                    }
                    
                    return count;
                  })()}
                </div>
                <div className="text-xs text-green-600">En tolerancia</div>
              </div>
              <div className="p-2 bg-red-50 rounded">
                <div className="font-medium text-lg text-red-700">
                  {(() => {
                    const db = getDatabase();
                    // Count unique standards with out-of-tolerance measurements needing action
                    let result = db.exec(`
                      SELECT COUNT(DISTINCT m.terminal_id) as count FROM measurements m
                      WHERE DATE(m.measured_at) = DATE('now', 'localtime')
                        AND m.status = 'out_of_tol'
                        AND m.id NOT IN (
                          SELECT DISTINCT ca.measurement_id 
                          FROM corrective_actions ca 
                          WHERE ca.measurement_id IS NOT NULL
                        )
                    `);
                    
                    let count = result.length > 0 ? result[0].values[0][0] : 0;
                    
                    // If no current measurements, check legacy
                    if (count === 0) {
                      result = db.exec(`
                        SELECT COUNT(DISTINCT lm.standard_id) as count FROM legacy_measurements lm
                        WHERE DATE(lm.measured_at) = DATE('now', 'localtime')
                          AND lm.status = 'out_of_tol'
                          AND lm.id NOT IN (
                            SELECT DISTINCT ca.measurement_id 
                            FROM corrective_actions ca 
                            WHERE ca.measurement_id IS NOT NULL
                          )
                      `);
                      count = result.length > 0 ? result[0].values[0][0] : 0;
                    }
                    
                    return count;
                  })()}
                </div>
                <div className="text-xs text-red-600">Acción pendiente</div>
              </div>
              <div className="p-2 bg-yellow-50 rounded">
                <div className="font-medium text-lg text-yellow-700">
                  {(() => {
                    const db = getDatabase();
                    const result = db.exec(`
                      SELECT COUNT(*) as count FROM corrective_actions ca
                      JOIN measurements m ON ca.measurement_id = m.id
                      WHERE DATE(m.measured_at) = DATE('now', 'localtime')
                    `);
                    return result.length > 0 ? result[0].values[0][0] : 0;
                  })()}
                </div>
                <div className="text-xs text-yellow-600">Pendiente nueva medición</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}