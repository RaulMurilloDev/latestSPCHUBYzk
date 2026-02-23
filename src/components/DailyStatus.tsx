import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { getDatabase } from '@/lib/database';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Clock, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';
import { toast } from 'sonner';

interface DailyStatusProps {
  totalStandards: number;
  recordsToday: number;
}

export default function DailyStatus({ totalStandards, recordsToday }: DailyStatusProps) {
  const [isShiftEnd, setIsShiftEnd] = useState(false);
  const [completionRate, setCompletionRate] = useState(0);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [justificationExists, setJustificationExists] = useState(false);

  useEffect(() => {
    checkShiftTime();
    calculateCompletionRate();
    checkExistingJustification();
  }, [totalStandards, recordsToday]);

  const checkShiftTime = () => {
    const now = new Date();
    const hour = now.getHours();
    // 4 PM = 16h, 1 AM = 1h
    setIsShiftEnd(hour === 16 || hour === 1);
  };

  const calculateCompletionRate = () => {
    if (totalStandards === 0) {
      setCompletionRate(0);
      return;
    }
    
    const today = format(new Date(), 'yyyy-MM-dd');
    const db = getDatabase();
    const now = new Date();
    const hour = now.getHours();
    
    // Determine shift: 1st shift (6 AM - 4 PM), 2nd shift (4 PM - 1 AM)
    let shiftCondition = '';
    if (hour >= 6 && hour < 16) {
      // 1st shift: measurements from 6 AM to current time
      shiftCondition = `AND TIME(measured_at) >= '06:00:00' AND TIME(measured_at) < '16:00:00'`;
    } else {
      // 2nd shift: measurements from 4 PM yesterday to 1 AM today, or 4 PM to current time
      if (hour >= 16) {
        shiftCondition = `AND TIME(measured_at) >= '16:00:00'`;
      } else {
        // Between midnight and 1 AM, include previous day's 2nd shift
        shiftCondition = `AND (TIME(measured_at) >= '16:00:00' OR TIME(measured_at) <= '01:00:00')`;
      }
    }
    
    // Count unique standards that are validated for the shift
    let result = db.exec(`
      SELECT COUNT(DISTINCT m.terminal_id) as unique_standards
      FROM measurements m
      WHERE DATE(m.measured_at) = '${today}' ${shiftCondition}
        AND m.terminal_id IN (
          SELECT s.id FROM standards s
        )
        AND (
          m.status = 'in_tol' 
          OR (
            m.status = 'out_of_tol' 
            AND EXISTS (
              SELECT 1 FROM corrective_actions ca 
              WHERE ca.measurement_id = m.id AND ca.status = 'implemented'
            )
          )
        )
    `);
    
    // If no results in new table, try legacy measurements
    if (result.length === 0 || result[0].values[0][0] === 0) {
      result = db.exec(`
        SELECT COUNT(DISTINCT m.standard_id) as unique_standards
        FROM legacy_measurements m
        WHERE DATE(m.measured_at) = '${today}' ${shiftCondition}
          AND m.standard_id IN (
            SELECT s.id FROM standards s
          )
          AND (
            m.status = 'in_tol' 
            OR (
              m.status = 'out_of_tol' 
              AND EXISTS (
                SELECT 1 FROM corrective_actions ca 
                WHERE ca.measurement_id = m.id AND ca.status = 'implemented'
              )
            )
          )
      `);
    }
    
    const uniqueStandardsToday = result.length > 0 ? result[0].values[0][0] as number : 0;
    const rate = (uniqueStandardsToday / totalStandards) * 100;
    setCompletionRate(rate);
  };

  const checkExistingJustification = () => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const db = getDatabase();
    
    try {
      // Create table if it doesn't exist
      db.exec(`
        CREATE TABLE IF NOT EXISTS daily_justifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          reason TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(date)
        )
      `);

      const result = db.exec(`
        SELECT reason FROM daily_justifications
        WHERE date = '${today}'
      `);
      
      if (result.length > 0) {
        setJustificationExists(true);
        setReason(result[0].values[0][0] as string);
      }
    } catch (error) {
      console.error('Error checking justification:', error);
    }
  };

  const saveJustification = () => {
    if (!reason.trim()) {
      toast.error('Por favor ingrese una razón');
      return;
    }

    const today = format(new Date(), 'yyyy-MM-dd');
    const db = getDatabase();
    
    try {
      // Create table if it doesn't exist
      db.exec(`
        CREATE TABLE IF NOT EXISTS daily_justifications (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          date TEXT NOT NULL,
          reason TEXT NOT NULL,
          created_at TEXT DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(date)
        )
      `);

      // Insert or update justification
      db.exec(`
        INSERT OR REPLACE INTO daily_justifications (date, reason)
        VALUES ('${today}', '${reason.replace(/'/g, "''")}')
      `);

      setJustificationExists(true);
      setIsDialogOpen(false);
      toast.success('Justificación guardada');
    } catch (error) {
      console.error('Error saving justification:', error);
      toast.error('Error al guardar la justificación');
    }
  };

  const getStatusIcon = () => {
    if (completionRate === 100) {
      return <CheckCircle className="h-5 w-5 text-green-500" />;
    } else if (isShiftEnd && completionRate < 100) {
      return justificationExists ? (
        <AlertTriangle className="h-5 w-5 text-yellow-500" />
      ) : (
        <XCircle className="h-5 w-5 text-red-500" />
      );
    } else {
      return <Clock className="h-5 w-5 text-blue-500" />;
    }
  };

  const getStatusText = () => {
    if (completionRate === 100) {
      return 'Todos los estándares validados';
    } else if (isShiftEnd && completionRate < 100) {
      return justificationExists ? 'Incompleto - Justificado' : 'Incompleto - Requiere justificación';
    } else {
      return 'En progreso';
    }
  };

  const getStatusVariant = (): "default" | "destructive" | "secondary" | "outline" => {
    if (completionRate === 100) return 'default';
    if (isShiftEnd && completionRate < 100) {
      return justificationExists ? 'secondary' : 'destructive';
    }
    return 'outline';
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          {getStatusIcon()}
          <span>Estatus del Día</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground">Estándares Totales</p>
            <p className="text-2xl font-bold">{totalStandards}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-muted-foreground">
              Estándares con Validación {(() => {
                const hour = new Date().getHours();
                return hour >= 6 && hour < 16 ? '(1er Turno)' : '(2do Turno)';
              })()}
            </p>
            <p className="text-2xl font-bold">{Math.round((completionRate / 100) * totalStandards)}</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Progreso de Validación</p>
            <span className="text-sm font-medium">{completionRate.toFixed(1)}%</span>
          </div>
          <div className="w-full bg-secondary rounded-full h-2">
            <div 
              className={`h-2 rounded-full transition-all duration-300 ${
                completionRate === 100 ? 'bg-green-500' : 
                completionRate >= 80 ? 'bg-yellow-500' : 'bg-red-500'
              }`}
              style={{ width: `${completionRate}%` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between">
          <Badge variant={getStatusVariant()}>
            {getStatusText()}
          </Badge>
          
          {isShiftEnd && completionRate < 100 && !justificationExists && (
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  Justificar
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Justificación de No Actualización</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="reason">Razón de la no actualización</Label>
                    <Textarea
                      id="reason"
                      placeholder="Ej: No trabajo, mantenimiento, etc."
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="flex justify-end space-x-2">
                    <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                      Cancelar
                    </Button>
                    <Button onClick={saveJustification}>
                      Guardar Justificación
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {justificationExists && reason && (
          <div className="p-3 bg-muted rounded-md">
            <p className="text-sm font-medium mb-1">Justificación:</p>
            <p className="text-sm text-muted-foreground">{reason}</p>
          </div>
        )}

        <div className="text-xs text-muted-foreground text-center">
          Los turnos terminan a las 4:00 PM y 1:00 AM
        </div>
      </CardContent>
    </Card>
  );
}