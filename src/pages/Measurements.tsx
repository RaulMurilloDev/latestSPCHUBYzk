import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Slider } from '@/components/ui/slider';
import { getDatabase, Standard, LegacyMeasurement as Measurement, CorrectiveAction } from '@/lib/database';
import { SPCValidator } from '@/lib/spcValidation';
import { Plus, AlertTriangle, CheckCircle, FileText, Search, Eye, ZoomIn, ZoomOut } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

export default function Measurements() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [standards, setStandards] = useState<Standard[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedStandardId, setSelectedStandardId] = useState<number | null>(null);
  const [isZeroCalibrated, setIsZeroCalibrated] = useState(false);
  const [hasOutOfTolBlock, setHasOutOfTolBlock] = useState<{ [key: number]: boolean }>({});
  const [spcValidationResults, setSpcValidationResults] = useState<{ [key: number]: any }>({});
  const [hasCorrectiveActions, setHasCorrectiveActions] = useState<{ [key: number]: boolean }>({});
  const [outOfTolMeasurementsWithoutActions, setOutOfTolMeasurementsWithoutActions] = useState<{ [key: number]: Measurement | null }>({});
  const [todayMeasurementCounts, setTodayMeasurementCounts] = useState<{ [key: number]: number }>({});
  const [viewingMeasurement, setViewingMeasurement] = useState<Measurement | null>(null);
  const [isViewMeasurementDialogOpen, setIsViewMeasurementDialogOpen] = useState(false);
  
  // Corrective Actions states
  const [isCorrectiveActionOpen, setIsCorrectiveActionOpen] = useState(false);
  const [selectedMeasurement, setSelectedMeasurement] = useState<Measurement | null>(null);
  const [correctiveActionDescription, setCorrectiveActionDescription] = useState('');
  
  const [formData, setFormData] = useState({
    // Confirmation checkboxes for standard data
    ms_confirmation: false,
    caliber_value: '',
    color_confirmation: false,
    seal_confirmation: false,
    // Conductor measurements (micrometer only)
    ch_conductor: '',
    cw_conductor: '',
    // Insulator measurements (micrometer only)
    ch_insulator: '',
    cw_insulator: '',
    // Additional measurements (numerical input)
    brush_info: '',
    tension_value: '',
    bell_height: '',
    stripping_length: '',
    // Zero calibration
    zero_calibration: '',
    // Spring gauge validation
    spring_gauge_ok: false,
    // Dimension validation
    dimension_value: ''
  });
  
  const [manualInputDetected, setManualInputDetected] = useState(false);
  const manualInputDetectedRef = useRef(false); // Track manual input with ref to avoid timing issues
  const [inputStartTime, setInputStartTime] = useState<number | null>(null);
  const [lastInputTime, setLastInputTime] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [zoomLevel, setZoomLevel] = useState<number>(100);

  // Filter standards based on search term, limit to 10 if no search
  const filteredStandards = useMemo(() => {
    if (!searchTerm.trim()) return standards.slice(0, 10);
    
    const search = searchTerm.toLowerCase();
    return standards.filter(standard => 
      (standard.number && standard.number.toLowerCase().includes(search)) ||
      (standard.terminal_number && standard.terminal_number.toLowerCase().includes(search)) ||
      (standard.applicator && standard.applicator.toLowerCase().includes(search)) ||
      (standard.ms && standard.ms.toLowerCase().includes(search)) ||
      (standard.caliber && standard.caliber.toLowerCase().includes(search)) ||
      (standard.ch_nominal && standard.ch_nominal.toString().includes(search)) ||
      (standard.cw_nominal && standard.cw_nominal.toString().includes(search)) ||
      (standard.tension_min_nominal && standard.tension_min_nominal.toString().includes(search)) ||
      (standard.tension_unit && standard.tension_unit.toLowerCase().includes(search))
    );
  }, [standards, searchTerm]);

  const loadData = useCallback(async () => {
    try {
      const db = getDatabase();
      if (!db) {
        console.error('Database not initialized');
        return;
      }

      // Load standards - use column names instead of indices
      const standardsResult = db.exec('SELECT * FROM standards ORDER BY number ASC');
      if (standardsResult.length > 0) {
        const columns = standardsResult[0].columns;
        const standardsData = standardsResult[0].values.map(row => {
          const rowObj: Record<string, any> = {};
          columns.forEach((col, idx) => {
            rowObj[col] = row[idx];
          });
          return {
            id: rowObj.id as number,
            number: rowObj.number as string,
            terminal_number: rowObj.terminal_number as string,
            applicator: rowObj.applicator as string,
            ms: rowObj.ms as string,
            caliber: rowObj.caliber as string,
            ch_nominal: rowObj.ch_nominal as number,
            ch_tolerance_low: rowObj.ch_tolerance_low as number,
            ch_tolerance_high: rowObj.ch_tolerance_high as number,
            cw_nominal: rowObj.cw_nominal as number,
            cw_tolerance_low: rowObj.cw_tolerance_low as number,
            cw_tolerance_high: rowObj.cw_tolerance_high as number,
            tension_min_nominal: rowObj.tension_min_nominal as number,
            tension_unit: rowObj.tension_unit as 'newtons' | 'kgf',
            dimension_nominal: rowObj.dimension_nominal as number | null,
            dimension_tolerance_low: rowObj.dimension_tolerance_low as number | null,
            dimension_tolerance_high: rowObj.dimension_tolerance_high as number | null,
            pdf_path: rowObj.pdf_path as string,
            additional_fields: rowObj.additional_fields as string,
            created_at: rowObj.created_at as string,
            created_by: rowObj.created_by as number,
          };
        });
        setStandards(standardsData);

        // Process corrective actions and out-of-tolerance measurements
        await processCorrectiveActionsStatus(db, standardsData);
        
        // Check completed measurements with the fresh standards data
        checkCompletedMeasurements(standardsData);
      }

    } catch (error) {
      console.error('Error loading data:', error);
      toast({
        title: "Error",
        description: "No se pudieron cargar los datos.",
        variant: "destructive",
      });
    }
  }, [toast]);

  const checkCompletedMeasurements = useCallback((standardsToCheck: Standard[] = standards) => {
    const db = getDatabase();
    const today = new Date().toISOString().split('T')[0];

    const counts: { [key: number]: number } = {};
    
    standardsToCheck.forEach(standard => {
      // Count all measurements for today
      const legacyResult = db.exec(`
        SELECT COUNT(*) as count
        FROM legacy_measurements 
        WHERE standard_id = ${standard.id} 
          AND DATE(measured_at) = '${today}'
      `);
      
      counts[standard.id] = 0;
      
      if (legacyResult.length > 0 && legacyResult[0].values.length > 0) {
        counts[standard.id] = legacyResult[0].values[0][0] as number;
      }
    });
    
    setTodayMeasurementCounts(counts);
  }, [standards]);

  const processCorrectiveActionsStatus = useCallback(async (db: any, standardsData: Standard[]) => {
    const correctiveActionsStatus: { [key: number]: boolean } = {};
    const outOfTolMeasurements: { [key: number]: Measurement | null } = {};

    for (const standard of standardsData) {
      // Check if there are any corrective actions for this standard (try both new and legacy tables)
      let actionsResult = db.exec(`
        SELECT COUNT(*) as count FROM corrective_actions ca
        JOIN measurements m ON ca.measurement_id = m.id
        WHERE m.terminal_id = ?
      `, [standard.id]);
      
      // If no results, try legacy measurements
      if (actionsResult.length === 0 || actionsResult[0].values[0][0] === 0) {
        actionsResult = db.exec(`
          SELECT COUNT(*) as count FROM corrective_actions ca
          JOIN legacy_measurements m ON ca.measurement_id = m.id
          WHERE m.standard_id = ?
        `, [standard.id]);
      }
      
      const hasActions = actionsResult.length > 0 && actionsResult[0].values[0][0] > 0;

      // Check if there are out-of-tolerance measurements without corrective actions
      let outOfTolWithoutActionsResult = db.exec(`
        SELECT COUNT(*) as count FROM measurements m
        WHERE m.terminal_id = ? 
          AND m.status = 'out_of_tol'
          AND NOT EXISTS (
            SELECT 1 FROM corrective_actions ca WHERE ca.measurement_id = m.id
          )
      `, [standard.id]);
      
      // If no results, try legacy table
      if (outOfTolWithoutActionsResult.length === 0 || outOfTolWithoutActionsResult[0].values[0][0] === 0) {
        outOfTolWithoutActionsResult = db.exec(`
          SELECT COUNT(*) as count FROM legacy_measurements m
          WHERE m.standard_id = ? 
            AND m.status = 'out_of_tol'
            AND NOT EXISTS (
              SELECT 1 FROM corrective_actions ca WHERE ca.measurement_id = m.id
            )
        `, [standard.id]);
      }
      
      const hasOutOfTolWithoutActions = outOfTolWithoutActionsResult.length > 0 && outOfTolWithoutActionsResult[0].values[0][0] > 0;
      
      // Get the latest out-of-tolerance measurement without action for "crear accion" button
      if (hasOutOfTolWithoutActions) {
        let latestOutOfTolResult = db.exec(`
          SELECT * FROM measurements m
          WHERE m.terminal_id = ? 
            AND m.status = 'out_of_tol'
            AND NOT EXISTS (
              SELECT 1 FROM corrective_actions ca WHERE ca.measurement_id = m.id
            )
          ORDER BY m.measured_at DESC
          LIMIT 1
        `, [standard.id]);
        
        // If no results, try legacy table
        if (latestOutOfTolResult.length === 0) {
          latestOutOfTolResult = db.exec(`
            SELECT * FROM legacy_measurements m
            WHERE m.standard_id = ? 
              AND m.status = 'out_of_tol'
              AND NOT EXISTS (
                SELECT 1 FROM corrective_actions ca WHERE ca.measurement_id = m.id
              )
            ORDER BY m.measured_at DESC
            LIMIT 1
          `, [standard.id]);
        }
        
        if (latestOutOfTolResult.length > 0 && latestOutOfTolResult[0].values.length > 0) {
          const row = latestOutOfTolResult[0].values[0];
          outOfTolMeasurements[standard.id] = {
            id: row[0] as number,
            standard_id: row[1] as number,
            ch_value: row[2] as number,
            cw_value: row[3] as number,
            tension_value: row[4] as number,
            status: row[5] as 'in_tol' | 'out_of_tol',
            measured_at: row[6] as string,
            measured_by: row[7] as number,
          };
        }
      }
      
      // Only show "Acción en Proceso" if there are actions AND no pending out-of-tolerance measurements
      correctiveActionsStatus[standard.id] = hasActions && !hasOutOfTolWithoutActions;
    }
    setHasCorrectiveActions(correctiveActionsStatus);
    setOutOfTolMeasurementsWithoutActions(outOfTolMeasurements);
  }, []);

  const checkOutOfTolBlocks = useCallback(() => {
    if (standards.length === 0) {
      return;
    }
    
    const blocked: { [key: number]: boolean } = {};
    const validationResults: { [key: number]: any } = {};
    
    try {
      const db = getDatabase();
      
      // Check each standard for blocking conditions
      standards.forEach(standard => {
        try {
          // Check for out-of-tolerance measurements without corrective actions
          let outOfTolWithoutActionsQuery = `
            SELECT lm.id, lm.ch_value, lm.cw_value, lm.tension_value, lm.measured_at, lm.status
            FROM legacy_measurements lm
            WHERE lm.standard_id = ${standard.id} 
              AND lm.status = 'out_of_tol'
              AND NOT EXISTS (
                SELECT 1 FROM corrective_actions ca 
                WHERE ca.measurement_id = lm.id
              )
            ORDER BY lm.measured_at DESC
          `;
          
          let outOfTolWithoutActionsResult = db.exec(outOfTolWithoutActionsQuery);
          
          // Also check measurements table
          let measurementsOutOfTolQuery = `
            SELECT m.id, m.ch_conductor_value, m.cw_conductor_value, m.tension_value, m.measured_at, m.status
            FROM measurements m
            WHERE m.terminal_id = ${standard.id} 
              AND m.status = 'out_of_tol'
              AND NOT EXISTS (
                SELECT 1 FROM corrective_actions ca 
                WHERE ca.measurement_id = m.id
              )
            ORDER BY m.measured_at DESC
          `;
          
          let measurementsOutOfTolResult = db.exec(measurementsOutOfTolQuery);
          
          const legacyCount = outOfTolWithoutActionsResult.length > 0 && outOfTolWithoutActionsResult[0].values.length > 0 
            ? outOfTolWithoutActionsResult[0].values.length
            : 0;
            
          const measurementsCount = measurementsOutOfTolResult.length > 0 && measurementsOutOfTolResult[0].values.length > 0 
            ? measurementsOutOfTolResult[0].values.length
            : 0;
          
          const totalOutOfTolWithoutActions = legacyCount + measurementsCount;
          
          if (totalOutOfTolWithoutActions > 0) {
            // Check if there are newer measurements AFTER the latest out-of-tolerance one
            let hasNewerMeasurements = false;
            
            // Get the latest out-of-tolerance measurement timestamp
            let latestOutOfTolTimestamp = null;
            if (outOfTolWithoutActionsResult.length > 0 && outOfTolWithoutActionsResult[0].values.length > 0) {
              latestOutOfTolTimestamp = outOfTolWithoutActionsResult[0].values[0][4]; // measured_at
            }
            if (measurementsOutOfTolResult.length > 0 && measurementsOutOfTolResult[0].values.length > 0) {
              const newTimestamp = measurementsOutOfTolResult[0].values[0][4];
              if (!latestOutOfTolTimestamp || newTimestamp > latestOutOfTolTimestamp) {
                latestOutOfTolTimestamp = newTimestamp;
              }
            }
            
            if (latestOutOfTolTimestamp) {
              // Check for any measurements (in or out of tolerance) after this timestamp
              const newerMeasurementsQuery = `
                SELECT COUNT(*) FROM (
                  SELECT measured_at FROM legacy_measurements 
                  WHERE standard_id = ${standard.id} AND measured_at > '${latestOutOfTolTimestamp}'
                  UNION
                  SELECT measured_at FROM measurements 
                  WHERE terminal_id = ${standard.id} AND measured_at > '${latestOutOfTolTimestamp}'
                )
              `;
              
              const newerResult = db.exec(newerMeasurementsQuery);
              hasNewerMeasurements = newerResult.length > 0 && newerResult[0].values[0][0] > 0;
            }
            
            if (hasNewerMeasurements) {
              blocked[standard.id] = false;
              validationResults[standard.id] = {
                isBlocked: false,
                blockingReason: null
              };
            } else {
              blocked[standard.id] = true;
              validationResults[standard.id] = {
                isBlocked: true,
                blockingReason: `Hay ${totalOutOfTolWithoutActions} medición(es) fuera de tolerancia sin acción correctiva registrada. Debes crear acciones correctivas antes de continuar.`
              };
            }
          } else {
            blocked[standard.id] = false;
            validationResults[standard.id] = {
              isBlocked: false,
              blockingReason: null
            };
          }
        } catch (error) {
          console.error(`Error checking standard ${standard.number}:`, error);
          blocked[standard.id] = false;
          validationResults[standard.id] = {
            isBlocked: false,
            blockingReason: null
          };
        }
      });
      
      setHasOutOfTolBlock(blocked);
      setSpcValidationResults(validationResults);
    } catch (error) {
      console.error('Error in checkOutOfTolBlocks:', error);
    }
  }, [standards]);

  useEffect(() => {
    loadData();
    
    // Check for standard parameter in URL
    const standardParam = searchParams.get('standard');
    if (standardParam) {
      const standardId = parseInt(standardParam);
      if (!isNaN(standardId)) {
        setSelectedStandardId(standardId);
        setIsDialogOpen(true);
      }
    }
  }, [searchParams, loadData]);

  // Handle escape key for manual input detection
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        console.log('ESC pressed, manualInputDetected state:', manualInputDetected, 'ref:', manualInputDetectedRef.current);
        
        if (manualInputDetected || manualInputDetectedRef.current) {
          console.log('Clearing micrometer fields...');
          
          // Clear ALL micrometer fields to ensure clean slate
          const micrometerFields = ['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator', 'zero_calibration'];
          
          // Also clear the focused input directly to ensure immediate clearing
          const focusedElement = document.activeElement as HTMLInputElement;
          if (focusedElement && focusedElement.tagName === 'INPUT' && micrometerFields.includes(focusedElement.id)) {
            focusedElement.value = '';
          }
          
          // Clear all micrometer fields from state
          setFormData(prev => {
            const newData = { ...prev };
            micrometerFields.forEach(field => {
              newData[field] = '';
            });
            console.log('Form data cleared:', newData);
            return newData;
          });
          
          setManualInputDetected(false);
          manualInputDetectedRef.current = false; // Also reset ref
          resetInputDetection();
          
          toast({
            title: "Campos limpiados",
            description: "Los campos han sido limpiados. Puede intentar nuevamente con el micrómetro.",
            variant: "default"
          });
          
          console.log('Manual input detection reset');
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [manualInputDetected, toast]);

  useEffect(() => {
    // Check blocks whenever standards change, but debounce it
    if (standards.length > 0) {
      const timeoutId = setTimeout(() => {
        checkOutOfTolBlocks();
        checkCompletedMeasurements();
      }, 100);
      
      return () => clearTimeout(timeoutId);
    }
  }, [standards, checkOutOfTolBlocks, checkCompletedMeasurements]);

  const resetForm = () => {
    setFormData({
      ms_confirmation: false,
      caliber_value: '',
      color_confirmation: false,
      seal_confirmation: false,
      ch_conductor: '',
      cw_conductor: '',
      ch_insulator: '',
      cw_insulator: '',
      brush_info: '',
      tension_value: '',
      bell_height: '',
      stripping_length: '',
      zero_calibration: '',
      spring_gauge_ok: false,
      dimension_value: ''
    });
    setIsZeroCalibrated(false);
    // NO resetear selectedStandardId aquí, se maneja por separado
  };

  const handleStartMeasurement = (standardId: number) => {
    console.log('=== HANDLE START MEASUREMENT ===');
    console.log('standardId:', standardId);
    console.log('hasOutOfTolBlock:', hasOutOfTolBlock);
    console.log('spcValidationResults:', spcValidationResults);
    
    const validation = spcValidationResults[standardId];
    console.log('validation for standard:', validation);
    
    if (hasOutOfTolBlock[standardId]) {
      console.log('BLOCKING measurement for standard:', standardId);
      toast({
        title: "Captura bloqueada - Reglas SPC",
        description: validation?.blockingReason || "Debes registrar una acción correctiva antes de continuar con nuevas capturas para este estándar.",
        variant: "destructive"
      });
      return;
    }
    
    console.log('ALLOWING measurement for standard:', standardId);
    setSelectedStandardId(standardId);
    setIsDialogOpen(true);
    resetForm();
  };

  const handleZeroCalibration = () => {
    if (formData.zero_calibration === '0.000') {
      setIsZeroCalibrated(true);
      toast({
        title: "Calibración exitosa",
        description: "Puesta a cero validada correctamente"
      });
    } else {
      toast({
        title: "Error de calibración",
        description: "Debes ingresar exactamente '0.000' para continuar",
        variant: "destructive"
      });
    }
  };

  // Handle numeric input validation and auto-advance
  const handleNumericInput = (fieldName: string, value: string) => {
    // Only allow numbers, dots, and limit to micrometer format (X.XXX)
    const numericValue = value.replace(/[^0-9.]/g, '');
    
    // Limit to 1 digit before dot, 3 digits after dot
    const parts = numericValue.split('.');
    let formattedValue = parts[0];
    
    // Limit to 1 digit before decimal
    if (formattedValue.length > 1) {
      formattedValue = formattedValue.substring(0, 1);
    }
    
    // Add decimal part if exists
    if (parts.length > 1) {
      let decimalPart = parts[1];
      if (decimalPart.length > 3) {
        decimalPart = decimalPart.substring(0, 3);
      }
      formattedValue += '.' + decimalPart;
    }
    
    // Human input detection for micrometer and calibration fields
    if (['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator', 'zero_calibration'].includes(fieldName)) {
      const now = Date.now();
      const perfNow = typeof performance !== 'undefined' ? performance.now() : null;
      const currentFieldValue = formData[fieldName as keyof typeof formData] as string;
      
      console.log(`[MICROMETER DEBUG] Input detection for ${fieldName}:`, {
        currentValue: currentFieldValue,
        newValue: formattedValue,
        inputStartTime,
        lastInputTime,
        now,
        perfNow,
        timeSinceStart: inputStartTime ? now - inputStartTime : 0
      });
      
      // Start or restart timing when we get input and there's no active timing
      if (formattedValue && !inputStartTime) {
        console.log(`[MICROMETER DEBUG] Starting timing for ${fieldName}`, { now, formattedValue });
        setInputStartTime(now);
        setLastInputTime(now);
      } else if (inputStartTime && formattedValue) {
        const timeSinceStart = now - inputStartTime;
        const timeSinceLastInput = now - (lastInputTime || inputStartTime);
        setLastInputTime(now);
        
        const manualThresholdMs = 10000; // 10 seconds for all micrometer fields (Raspberry Pi input is slow)

        console.log(`[MICROMETER DEBUG] Checking timing for ${fieldName}:`, {
          formattedValue,
          valueLength: formattedValue.length,
          timeSinceStart,
          timeSinceLastInput,
          thresholdMs: manualThresholdMs,
          willFlagManual: timeSinceStart > manualThresholdMs && formattedValue.length >= 2
        });
        
        // Detect manual input only if total time exceeds the threshold.
        // zero_calibration gets a higher threshold because devices often stream it slower.
        const isManualInput = timeSinceStart > manualThresholdMs && formattedValue.length >= 2;
        
        if (isManualInput) {
          console.log(`[MICROMETER DEBUG] 🚫 Manual input detected for ${fieldName}:`, {
            formattedValue,
            timeSinceStart,
            timeSinceLastInput
          });
          setManualInputDetected(true);
          manualInputDetectedRef.current = true;
          resetInputDetection();
          return;
        }
        
        // Check if we have completed the expected pattern for auto-reset
        const isCompletePattern = 
          (fieldName === 'zero_calibration' && formattedValue === '0.000') ||
          (['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator'].includes(fieldName) && 
           formattedValue.length === 5 && formattedValue.includes('.') && formattedValue.split('.')[1].length === 3);
        
        console.log(`[MICROMETER DEBUG] Pattern check for ${fieldName}:`, {
          formattedValue,
          isCompletePattern,
          isZeroPattern: fieldName === 'zero_calibration' && formattedValue === '0.000'
        });
        
        // Reset timing after successful fast input completion
        if (isCompletePattern && timeSinceStart <= manualThresholdMs) {
          console.log(`[MICROMETER DEBUG] ✅ Fast complete pattern for ${fieldName}, resetting timing`, {
            timeSinceStart,
            manualThresholdMs,
            formattedValue
          });
          resetInputDetection();
        }
      }
    }
    
    // Update field value
    setFormData(prev => ({ ...prev, [fieldName]: formattedValue }));
    
    // Auto-advance logic for micrometer input (X.XXX pattern)
    if (fieldName === 'zero_calibration' && formattedValue === '0.000') {
      console.log('[MICROMETER DEBUG] 🎯 zero_calibration reached 0.000, scheduling success state', {
        formattedValue,
        now: Date.now()
      });
      setTimeout(() => {
        console.log('[MICROMETER DEBUG] ✅ Setting isZeroCalibrated=true', { now: Date.now() });
        setIsZeroCalibrated(true);
        toast({
          title: "Calibración exitosa",
          description: "Puesta a cero validada correctamente"
        });
      }, 100);
    } else if (['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator'].includes(fieldName)) {
      // Check if value matches micrometer pattern (X.XXX with exactly 5 characters)
      if (formattedValue.length === 5 && formattedValue.includes('.') && formattedValue.split('.')[1].length === 3) {
        setTimeout(() => {
          const fieldOrder = ['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator'];
          const currentIndex = fieldOrder.indexOf(fieldName);
          const nextIndex = currentIndex + 1;
          
          if (nextIndex < fieldOrder.length) {
            // Focus next field
            const nextFieldId = fieldOrder[nextIndex];
            const nextElement = document.getElementById(nextFieldId);
            if (nextElement) {
              nextElement.focus();
            }
          } else {
            // All measurement fields complete, focus tension
            const tensionElement = document.getElementById('tension_value');
            if (tensionElement) {
              tensionElement.focus();
            }
          }
        }, 100);
     }
   }
   };

   // Auto-advance for serial port inputs (legacy method for compatibility)
   const handleSerialPortInput = (fieldName: string, value: string) => {
     handleNumericInput(fieldName, value);
   };

  // Reset input timing when field is cleared or loses focus
  const resetInputTiming = () => {
    resetInputDetection();
  };
  
  // Timing-based input detection (micrometer vs manual)
  const checkInputTiming = (fieldName: string) => {
    const now = Date.now();
    
    // Start timing on first input
    if (!inputStartTime) {
      setInputStartTime(now);
      setLastInputTime(now);
      return;
    }
    
    setLastInputTime(now);
    
    // Check if all required fields are filled
    const isComplete = formData.ch_conductor && formData.cw_conductor && formData.ch_insulator && formData.cw_insulator && formData.tension_value;
    
    if (isComplete) {
      const totalTime = now - inputStartTime;
      console.log(`Input completion time: ${totalTime}ms`);
      
      // If input took more than 500ms, consider it manual
      if (totalTime > 500) {
        setManualInputDetected(true);
        toast({
          title: "Entrada manual detectada",
          description: `Tiempo de entrada: ${totalTime}ms. Solo se permiten valores del micrómetro.`,
          variant: "destructive"
        });
      } else {
        // Fast input - likely from micrometer
        setManualInputDetected(false);
        toast({
          title: "Entrada de micrómetro detectada",
          description: `Tiempo de entrada: ${totalTime}ms. Valores aceptados.`,
        });
      }
    }
  };
  
  // Reset detection system
  const resetInputDetection = () => {
    setInputStartTime(null);
    setLastInputTime(null);
  };

  const isValueOutOfTolerance = (value: number, low: number, high: number): boolean => {
    return value < low || value > high;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('=== INICIO GUARDADO MEDICIÓN ===');
    console.log('selectedStandardId:', selectedStandardId);
    console.log('user:', user);
    console.log('formData:', formData);
    
    if (!selectedStandardId) {
      console.log('ERROR: No hay estándar seleccionado');
      return;
    }
    
    const standard = standards.find(s => s.id === selectedStandardId);
    if (!standard) {
      console.log('ERROR: No se encontró el estándar');
      return;
    }

    console.log('standard encontrado:', standard);

    // Validate all fields are filled
    const missingFields = [];
    if (!formData.ch_conductor) missingFields.push('CH Conductor');
    if (!formData.cw_conductor) missingFields.push('CW Conductor');
    if (!formData.ch_insulator) missingFields.push('CH Aislante');
    if (!formData.cw_insulator) missingFields.push('CW Aislante');
    if (!formData.tension_value) missingFields.push('Tensión');
    
    if (missingFields.length > 0) {
      console.log('ERROR: Campos vacíos');
      console.log('Missing fields:', {
        ch_conductor: !formData.ch_conductor,
        cw_conductor: !formData.cw_conductor,
        ch_insulator: !formData.ch_insulator,
        cw_insulator: !formData.cw_insulator,
        tension_value: !formData.tension_value
      });
      
      // Only show error if user is manually trying to save, not from auto-advance
      const wasAutoTriggered = Date.now() - (lastInputTime || 0) < 200;
      if (!wasAutoTriggered) {
        toast({
          title: "Campos requeridos",
          description: `Campos faltantes: ${missingFields.join(', ')}`,
          variant: "destructive"
        });
      }
      return;
    }

    try {
      const ch_value = parseFloat(formData.ch_conductor);
      const cw_value = parseFloat(formData.cw_conductor);
      const tension_value = parseFloat(formData.tension_value);

      console.log('Valores parseados:', { ch_value, cw_value, tension_value });

      // Validate numeric values
      if (isNaN(ch_value) || isNaN(cw_value) || isNaN(tension_value)) {
        console.log('ERROR: Valores no numéricos');
        toast({
          title: "Valores inválidos",
          description: "Los valores deben ser números válidos",
          variant: "destructive"
        });
        return;
      }

      // Get standard before using it
      const standard = standards.find(s => s.id === selectedStandardId);
      if (!standard) {
        console.log('ERROR: No se encontró el estándar en el array');
        toast({
          title: "Error",
          description: "No se encontró el estándar seleccionado",
          variant: "destructive"
        });
        return;
      }

      // Check if values are out of tolerance
      const ch_out = isValueOutOfTolerance(ch_value, standard.ch_tolerance_low, standard.ch_tolerance_high);
      const cw_out = isValueOutOfTolerance(cw_value, standard.cw_tolerance_low, standard.cw_tolerance_high);
      const tension_out = tension_value < standard.tension_min_nominal;
      const status = (ch_out || cw_out || tension_out) ? 'out_of_tol' : 'in_tol';

      console.log('Status calculado:', status, { ch_out, cw_out, tension_out });

      let db = getDatabase();
      console.log('Database obtenida:', !!db);
      
      // If database not available, try to reinitialize
      if (!db) {
        console.log('Database not available, reinitializing...');
        const { initDatabase } = await import('@/lib/database');
        await initDatabase();
        db = getDatabase();
        
        if (!db) {
          throw new Error('Unable to initialize database');
        }
      }
      
      const now = new Date().toISOString();
      const userId = user?.id || 1;
      
      console.log('Preparando INSERT con valores:', {
        selectedStandardId,
        ch_value,
        cw_value,
        tension_value,
        status,
        now,
        userId
      });
      
      // Use proper parameterized queries to avoid SQL injection - temporarily use legacy table
      const insertQuery = `
        INSERT INTO legacy_measurements (
          standard_id, ch_value, cw_value, ch_insulator_value, cw_insulator_value,
          tension_value, brush_info, caliber_value, wire_color, bell_height, 
          stripping_length, dimension_value, dimension_status, spring_gauge_ok,
          status, measured_at, measured_by, measurement_number
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
      `;
      
      // Extract color information
      let wireColor = '';
      if (standard.additional_fields) {
        try {
          const additionalFields = JSON.parse(standard.additional_fields);
          const wire1 = additionalFields.wire_color_1;
          const wire2 = additionalFields.wire_color_2;
          if (wire1 && wire2 && wire2 !== 'none') {
            wireColor = `${wire1} / ${wire2}`;
          } else if (wire1) {
            wireColor = wire1;
          }
        } catch (error) {
          console.error('Error parsing wire colors:', error);
        }
      }
      
      console.log('Query SQL:', insertQuery);
      
      // Get the next measurement number for today
      const today = new Date().toISOString().split('T')[0];
      const countResult = db.exec(`
        SELECT COUNT(*) + 1 as next_number
        FROM legacy_measurements 
        WHERE standard_id = ? AND DATE(measured_at) = ?
      `, [selectedStandardId, today]);
      const nextMeasurementNumber = countResult.length > 0 ? countResult[0].values[0][0] as number : 1;
      console.log('Next measurement number:', nextMeasurementNumber);
      
      const ch_insulator = formData.ch_insulator ? parseFloat(formData.ch_insulator) : null;
      const cw_insulator = formData.cw_insulator ? parseFloat(formData.cw_insulator) : null;
      const bell_height = formData.bell_height ? parseFloat(formData.bell_height) : null;
      const stripping_length = formData.stripping_length ? parseFloat(formData.stripping_length) : null;
      
      // Calculate dimension validation
      const dimension_value = formData.dimension_value ? parseFloat(formData.dimension_value) : null;
      let dimension_status: 'pass' | 'fail' | null = null;
      if (dimension_value !== null && standard.dimension_tolerance_low !== undefined && standard.dimension_tolerance_high !== undefined) {
        dimension_status = (dimension_value >= standard.dimension_tolerance_low && dimension_value <= standard.dimension_tolerance_high) ? 'pass' : 'fail';
      }
      
      const result = db.exec(insertQuery, [
        selectedStandardId, 
        ch_value, 
        cw_value, 
        ch_insulator,
        cw_insulator,
        tension_value, 
        formData.brush_info || null,
        formData.caliber_value || null,
        wireColor || null,
        bell_height,
        stripping_length,
        dimension_value,
        dimension_status,
        formData.spring_gauge_ok ? 1 : 0,
        status, 
        now, 
        userId, 
        nextMeasurementNumber
      ]);
      console.log('Resultado de INSERT:', result);
      
      // Save database after INSERT
      const { saveDatabase } = await import('@/lib/database');
      await saveDatabase();

      // Verificar que se insertó
      const verifyQuery = `SELECT COUNT(*) as count FROM legacy_measurements WHERE standard_id = ?`;
      const verifyResult = db.exec(verifyQuery, [selectedStandardId]);
      console.log('Verificación de COUNT:', verifyResult);

      if (status === 'out_of_tol') {
        toast({
          title: "Medición fuera de tolerancia",
          description: "Se ha registrado la medición. Debes crear una acción correctiva antes de continuar.",
          variant: "destructive"
        });
      } else {
        // Check if there are pending/in_progress corrective actions for this standard
        const pendingActionsQuery = `
          SELECT ca.id FROM corrective_actions ca
          JOIN measurements m ON ca.measurement_id = m.id
          WHERE m.terminal_id = ?
        `;
        const pendingActionsResult = db.exec(pendingActionsQuery, [selectedStandardId]);
        
        if (pendingActionsResult.length > 0 && pendingActionsResult[0].values.length > 0) {
          // Complete all pending/in_progress actions for this standard
          const completeActionsQuery = `
            UPDATE corrective_actions 
            SET status = 'completed'
            WHERE measurement_id IN (
              SELECT m.id FROM measurements m WHERE m.terminal_id = ?
            ) AND status != 'completed'
          `;
          db.exec(completeActionsQuery, [selectedStandardId]);
          
          // Save database after UPDATE
          const { saveDatabase } = await import('@/lib/database');
          await saveDatabase();
          
          toast({
            title: "Medición registrada y acción correctiva completada",
            description: "La medición está dentro de tolerancia. Las acciones correctivas han sido marcadas como completadas."
          });
        } else {
          toast({
            title: "Medición registrada",
            description: "La medición se ha guardado correctamente"
          });
        }
      }

      setIsDialogOpen(false);
      resetForm();
      setSelectedStandardId(null); // Solo limpiar después de guardar exitosamente
      
      // Refresh data after saving measurement
      await loadData();
      
      console.log('=== FIN GUARDADO MEDICIÓN ===');
    } catch (error) {
      console.error('ERROR al guardar medición:', error);
      
      // Force database reinit on schema errors to prevent infinite loops
      if (error instanceof Error && error.message.includes('no such column')) {
        console.log('Database schema error detected, forcing complete reinit...');
        try {
          const { initDatabase } = await import('@/lib/database');
          await initDatabase();
          console.log('Database reinitialized successfully. Please try again.');
          
          toast({
            title: "Base de datos reinicializada",
            description: "Intenta guardar la medición nuevamente.",
            variant: "default"
          });
        } catch (initError) {
          console.error('Failed to reinitialize database:', initError);
          toast({
            title: "Error crítico de base de datos",
            description: "Por favor, recarga la página.",
            variant: "destructive"
          });
        }
      } else {
        toast({
          title: "Error",
          description: "Ocurrió un error al guardar la medición: " + (error as Error).message,
          variant: "destructive"
        });
      }
    }
  };

  const handleCHValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, ch_conductor: e.target.value }));
    checkInputTiming('ch_conductor');
    // Auto-focus to CW field when CH is entered
    if (e.target.value && !formData.cw_conductor) {
      setTimeout(() => {
        const cwInput = document.getElementById('cw_conductor') as HTMLInputElement;
        cwInput?.focus();
      }, 100);
    }
  };

  const handleCWValueChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData(prev => ({ ...prev, cw_conductor: e.target.value }));
    // Auto-focus to Tension field when CW is entered
    if (e.target.value && !formData.tension_value) {
      setTimeout(() => {
        const tensionInput = document.getElementById('tension_value') as HTMLInputElement;
        tensionInput?.focus();
      }, 100);
    }
  };

  const getSelectedStandard = () => {
    return standards.find(s => s.id === selectedStandardId);
  };

  const getStandardColorData = (standard: Standard | undefined) => {
    if (!standard) return { wire1: '', wire2: '', colorRef1: '', colorRef2: '' };
    
    try {
      if (standard.additional_fields) {
        const additionalFields = JSON.parse(standard.additional_fields);
        return {
          wire1: additionalFields.wire_color_1 || '',
          wire2: additionalFields.wire_color_2 && additionalFields.wire_color_2 !== 'none' ? additionalFields.wire_color_2 : '',
          colorRef1: additionalFields.color_reference || '',
          colorRef2: additionalFields.color_reference_2 || ''
        };
      }
    } catch (error) {
      console.error('Error parsing standard color data:', error);
    }
    
    return { wire1: '', wire2: '', colorRef1: '', colorRef2: '' };
  };

  // Corrective Actions functions
  const handleCreateCorrectiveAction = (measurement: Measurement) => {
    setSelectedMeasurement(measurement);
    setIsCorrectiveActionOpen(true);
    setCorrectiveActionDescription('');
  };

  const handleSubmitCorrectiveAction = async () => {
    if (!selectedMeasurement || !correctiveActionDescription.trim() || !user?.id) {
      toast({
        title: "Error",
        description: "Debes completar la descripción de la acción correctiva",
        variant: "destructive"
      });
      return;
    }

    try {
      const db = getDatabase();
      
      // Use parameterized query to prevent SQL injection
      const query = `
        INSERT INTO corrective_actions (measurement_id, description, created_by, created_at, status)
        VALUES (?, ?, ?, datetime('now'), 'pending')
      `;
      
      console.log('Inserting corrective action for measurement ID:', selectedMeasurement.id);
      console.log('Description:', correctiveActionDescription.trim());
      
      db.exec(query, [selectedMeasurement.id, correctiveActionDescription.trim(), user.id]);
      
      // Save database after INSERT
      const { saveDatabase } = await import('@/lib/database');
      await saveDatabase();
      
      // Verify the corrective action was inserted
      const verifyQuery = `
        SELECT id, measurement_id, description, status FROM corrective_actions WHERE measurement_id = ?
      `;
      const verifyResult = db.exec(verifyQuery, [selectedMeasurement.id]);
      console.log('Corrective action verification result:', verifyResult);
      
      toast({
        title: "Acción correctiva registrada",
        description: "La acción correctiva ha sido registrada. El estándar ahora está desbloqueado."
      });

      // Close dialog first
      setIsCorrectiveActionOpen(false);
      setSelectedMeasurement(null);
      setCorrectiveActionDescription('');
      
      // Reload data and check blocks
      await loadData();
    } catch (error) {
      console.error('Error creating corrective action:', error);
      toast({
        title: "Error al guardar acción correctiva",
        description: `Error: ${error instanceof Error ? error.message : 'Error desconocido'}`,
        variant: "destructive"
      });
    }
  };

  const checkMeasurementHasAction = (measurementId: number): boolean => {
    const db = getDatabase();
    const result = db.exec(`
      SELECT COUNT(*) as count FROM corrective_actions WHERE measurement_id = ${measurementId}
    `);
    
    if (result.length > 0) {
      return result[0].values[0][0] > 0;
    }
    return false;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1 className="text-3xl font-bold">Mediciones</h1>
        
        {/* Zoom Control */}
        <div className="flex items-center gap-3 bg-card border rounded-lg px-4 py-2">
          <ZoomOut className="w-4 h-4 text-muted-foreground" />
          <div className="flex items-center gap-2">
            <Slider
              value={[zoomLevel]}
              onValueChange={(value) => setZoomLevel(value[0])}
              min={50}
              max={100}
              step={5}
              className="w-32"
            />
            <span className="text-sm font-medium min-w-[3rem] text-center">{zoomLevel}%</span>
          </div>
          <ZoomIn className="w-4 h-4 text-muted-foreground" />
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => setZoomLevel(100)}
            className="text-xs"
          >
            Reset
          </Button>
        </div>
      </div>

      {/* Scalable Content Container */}
      <div 
        style={{ 
          transform: `scale(${zoomLevel / 100})`,
          transformOrigin: 'top left',
          width: `${100 / (zoomLevel / 100)}%`
        }}
        className="transition-transform duration-200"
      >
        {/* Search Bar */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="w-5 h-5" />
              Buscar Estándares
            </CardTitle>
            <CardDescription>
              Busca por número, terminal, aplicador, MS, calibre o valores nominales
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por número, terminal, aplicador, MS, calibre..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex gap-4 text-xs text-muted-foreground mt-2">
              <p>{searchTerm.trim() ? `Se encontraron ${filteredStandards.length} estándar(es)` : `Mostrando ${filteredStandards.length} de ${standards.length} estándares (usa el buscador para ver más)`}</p>
            </div>
          </CardContent>
        </Card>

      {/* Standards Table */}
      <Card>
        <CardHeader>
          <CardTitle>Estándares</CardTitle>
          <CardDescription>Selecciona un estándar para realizar una nueva medición</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número</TableHead>
                <TableHead>Terminal</TableHead>
                <TableHead>Aplicador</TableHead>
                <TableHead>CH</TableHead>
                <TableHead>CW</TableHead>
                <TableHead>Tensión</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStandards.map(standard => (
                <TableRow key={standard.id}>
                  <TableCell className="font-medium">{standard.number}</TableCell>
                  <TableCell>{standard.terminal_number}</TableCell>
                  <TableCell className="text-sm">{standard.applicator}</TableCell>
                  <TableCell className="text-sm">
                    {standard.ch_nominal} ({standard.ch_tolerance_low} - {standard.ch_tolerance_high})
                  </TableCell>
                  <TableCell className="text-sm">
                    {standard.cw_nominal} ({standard.cw_tolerance_low} - {standard.cw_tolerance_high})
                  </TableCell>
                  <TableCell className="text-sm">
                    {standard.tension_min_nominal} {standard.tension_unit}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {hasOutOfTolBlock[standard.id] && (
                        <Badge variant="destructive" className="text-xs">
                          <AlertTriangle className="w-3 h-3 mr-1" />
                          Requiere Acción
                        </Badge>
                      )}
                      {hasCorrectiveActions[standard.id] && (
                        <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs">
                          <CheckCircle className="w-3 h-3 mr-1" />
                          Acción Registrada
                        </Badge>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button 
                        size="sm"
                        onClick={() => handleStartMeasurement(standard.id)}
                        disabled={hasOutOfTolBlock[standard.id]}
                      >
                        <Plus className="w-4 h-4 mr-2" />
                        Registrar Medición
                      </Button>
                      <Badge variant="outline" className="text-xs text-center justify-center">
                        Validaciones hoy: {todayMeasurementCounts[standard.id] || 0}
                      </Badge>
                      {outOfTolMeasurementsWithoutActions[standard.id] && (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleCreateCorrectiveAction(outOfTolMeasurementsWithoutActions[standard.id]!)}
                        >
                          <FileText className="w-3 h-3 mr-1" />
                          Crear Acción
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {filteredStandards.length === 0 && searchTerm && (
            <div className="text-center py-4 text-muted-foreground">
              No se encontraron estándares que coincidan con la búsqueda
            </div>
          )}
        </CardContent>
      </Card>
      </div> {/* End of Scalable Content Container */}

      {/* Measurement Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nueva Medición</DialogTitle>
            <DialogDescription>
              Estándar: {getSelectedStandard()?.number} - {getSelectedStandard()?.terminal_number}
            </DialogDescription>
          </DialogHeader>

          {!isZeroCalibrated ? (
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-md">
                <p className="text-sm text-muted-foreground mb-3">
                  Antes de capturar mediciones, debes realizar la puesta a cero del equipo.
                </p>
                <div className="space-y-2">
                  <Label htmlFor="zero_calibration">Valor desde puerto serial:</Label>
                    <Input
                      id="zero_calibration"
                      value={formData.zero_calibration}
                      onChange={(e) => handleNumericInput('zero_calibration', e.target.value)}
                      onFocus={() => resetInputDetection()}
                      onBlur={() => resetInputDetection()}
                      placeholder="0.000"
                      className="text-center font-mono"
                      title="Valor desde el micrómetro por puerto serial"
                      pattern="[0-9]*\.?[0-9]*"
                      inputMode="decimal"
                    />
                </div>
                <Button 
                  onClick={handleZeroCalibration} 
                  className="w-full mt-3"
                  disabled={formData.zero_calibration !== '0.000'}
                >
                  Validar Puesta a Cero
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6 max-h-[70vh] overflow-y-auto">
              {/* MS Confirmation */}
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="ms_confirmation"
                  checked={formData.ms_confirmation}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, ms_confirmation: Boolean(checked) }))}
                  required
                />
                <Label htmlFor="ms_confirmation">
                  MS * {getSelectedStandard()?.ms} (Confirmación únicamente)
                </Label>
              </div>

              {/* Caliber Dropdown */}
              <div className="space-y-2">
                <Label htmlFor="caliber_value">Calibre</Label>
                <Select 
                  value={formData.caliber_value} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, caliber_value: value }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar calibre" />
                  </SelectTrigger>
                  <SelectContent>
                    {[0.35, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100].map(size => (
                      <SelectItem key={size} value={size.toString()}>{size}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Color Confirmation */}
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="color_confirmation"
                    checked={formData.color_confirmation}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, color_confirmation: Boolean(checked) }))}
                    required
                  />
                  <Label htmlFor="color_confirmation" className="flex items-center gap-3">
                    <span>Color:</span>
                    <span className="font-semibold">
                      {(() => {
                        const standard = getSelectedStandard();
                        const colorData = getStandardColorData(standard);
                        
                        if (colorData.wire1 && colorData.wire2) {
                          return `${colorData.wire1} / ${colorData.wire2}`;
                        } else if (colorData.wire1) {
                          return colorData.wire1;
                        }
                        
                        return '(Sin configurar)';
                      })()}
                    </span>
                    {(() => {
                      const standard = getSelectedStandard();
                      const colorData = getStandardColorData(standard);
                      
                      if (!colorData.colorRef1 && !colorData.colorRef2) return null;
                      
                      return (
                        <span className="flex items-center gap-1.5">
                          {colorData.colorRef1 && (
                            <span
                              className="inline-block w-7 h-7 rounded border-2 border-border shadow-sm"
                              style={{ 
                                backgroundColor: colorData.colorRef1,
                                ...(colorData.colorRef1.toUpperCase() === '#FFFFFF' && { borderColor: '#000' })
                              }}
                            />
                          )}
                          {colorData.colorRef2 && (
                            <span
                              className="inline-block w-7 h-7 rounded border-2 border-border shadow-sm"
                              style={{ 
                                backgroundColor: colorData.colorRef2,
                                ...(colorData.colorRef2.toUpperCase() === '#FFFFFF' && { borderColor: '#000' })
                              }}
                            />
                          )}
                        </span>
                      );
                    })()}
                  </Label>
                </div>
                <div className="ml-6 text-sm text-muted-foreground">
                  {(() => {
                    const standard = getSelectedStandard();
                    if (!standard) return '';
                    
                    try {
                      if (standard.additional_fields) {
                        const additionalFields = JSON.parse(standard.additional_fields);
                        const wire1 = additionalFields.wire_color_1;
                        const wire2 = additionalFields.wire_color_2;
                        
                        if (wire1 && wire2 && wire2 !== 'none' && wire2 !== '') {
                          return `${wire1} / ${wire2}`;
                        } else if (wire1) {
                          return wire1;
                        }
                      }
                    } catch (error) {
                      console.error('Error parsing colors:', error);
                    }
                    
                    return '';
                  })()}
                </div>
              </div>

              {/* Conductor Measurements */}
              <div className="space-y-4">
                <h3 className="font-semibold text-base">Mediciones del Conductor</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch_conductor">Altura de Crimpado (CH) - Presione boton de micrometro</Label>
                    <Input
                      id="ch_conductor"
                      value={formData.ch_conductor}
                      onChange={(e) => handleNumericInput('ch_conductor', e.target.value)}
                      onFocus={() => resetInputDetection()}
                      onBlur={() => resetInputDetection()}
                      placeholder="X.XXX"
                      className="bg-muted font-mono text-center"
                      pattern="[0-9]*\.?[0-9]*"
                      inputMode="decimal"
                    />
                    {getSelectedStandard() && (
                      <p className="text-xs text-muted-foreground">
                        Tolerancia: {getSelectedStandard()?.ch_tolerance_low} - {getSelectedStandard()?.ch_tolerance_high}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_conductor">Ancho de Crimpado (CW) - Presione boton de micrometro</Label>
                    <Input
                      id="cw_conductor"
                      value={formData.cw_conductor}
                      onChange={(e) => handleNumericInput('cw_conductor', e.target.value)}
                      onFocus={() => resetInputDetection()}
                      onBlur={() => resetInputDetection()}
                      placeholder="X.XXX"
                      className="bg-muted font-mono text-center"
                      pattern="[0-9]*\.?[0-9]*"
                      inputMode="decimal"
                    />
                    {getSelectedStandard() && (
                      <p className="text-xs text-muted-foreground">
                        Tolerancia: {getSelectedStandard()?.cw_tolerance_low} - {getSelectedStandard()?.cw_tolerance_high}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Insulator Measurements */}
              <div className="space-y-4">
                <h3 className="font-semibold text-base">Mediciones del Aislante</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch_insulator">Altura de Crimpado (CH) - Presione boton de micrometro</Label>
                    <Input
                      id="ch_insulator"
                      value={formData.ch_insulator}
                      onChange={(e) => handleNumericInput('ch_insulator', e.target.value)}
                      onFocus={() => resetInputDetection()}
                      onBlur={() => resetInputDetection()}
                      placeholder="X.XXX"
                      className="bg-muted font-mono text-center"
                      pattern="[0-9]*\.?[0-9]*"
                      inputMode="decimal"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_insulator">Ancho de Crimpado (CW) - Presione boton de micrometro</Label>
                    <Input
                      id="cw_insulator"
                      value={formData.cw_insulator}
                      onChange={(e) => handleNumericInput('cw_insulator', e.target.value)}
                      onFocus={() => resetInputDetection()}
                      onBlur={() => resetInputDetection()}
                      placeholder="X.XXX"
                      className="bg-muted font-mono text-center"
                      pattern="[0-9]*\.?[0-9]*"
                      inputMode="decimal"
                    />
                  </div>
                </div>
              </div>

              {/* Seal Information Confirmation */}
              <div className="flex items-center space-x-2">
                <Checkbox
                  id="seal_confirmation"
                  checked={formData.seal_confirmation}
                  onCheckedChange={(checked) => setFormData(prev => ({ ...prev, seal_confirmation: Boolean(checked) }))}
                />
                <Label htmlFor="seal_confirmation">
                  Información del Sello: {(() => {
                    const standard = getSelectedStandard();
                    const additionalFields = standard?.additional_fields ? JSON.parse(standard.additional_fields) : {};
                    const hasSeal = additionalFields.has_seal;
                    const sealPartNumber = additionalFields.seal_part_number || '';
                    return hasSeal ? `Sí - ${sealPartNumber}` : 'No requiere sello';
                  })()} (Confirmación únicamente)
                </Label>
              </div>

              {/* Additional Measurements */}
              <div className="space-y-4">
                <h3 className="font-semibold text-base">Mediciones Adicionales</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="brush_info">Información de Escobilla</Label>
                    <Input
                      id="brush_info"
                      type="number"
                      step="0.01"
                      value={formData.brush_info}
                      onChange={(e) => setFormData(prev => ({ ...prev, brush_info: e.target.value }))}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tension_value">Tensión Mínima/Nominal</Label>
                    <Input
                      id="tension_value"
                      value={formData.tension_value}
                      onChange={(e) => {
                        // Allow numbers and decimal point for tension
                        const numericValue = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
                        setFormData(prev => ({ ...prev, tension_value: numericValue }));
                      }}
                      placeholder="0.0"
                      className="font-mono text-center"
                      inputMode="decimal"
                    />
                    {getSelectedStandard() && (
                      <p className="text-xs text-muted-foreground">
                        Mínimo: {getSelectedStandard()?.tension_min_nominal} {getSelectedStandard()?.tension_unit}
                      </p>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bell_height">Altura de Campana</Label>
                    <Input
                      id="bell_height"
                      type="number"
                      step="0.01"
                      value={formData.bell_height}
                      onChange={(e) => setFormData(prev => ({ ...prev, bell_height: e.target.value }))}
                      placeholder="0.00"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stripping_length">Desforre</Label>
                    <Input
                      id="stripping_length"
                      type="number"
                      step="0.1"
                      value={formData.stripping_length}
                      onChange={(e) => setFormData(prev => ({ ...prev, stripping_length: e.target.value }))}
                      placeholder="0.0"
                    />
                  </div>
                </div>
              </div>

              {/* Spring Gauge and Dimension Validation */}
              <div className="space-y-4">
                <h3 className="font-semibold text-base">Validaciones Adicionales</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center space-x-3 p-3 border rounded-lg">
                    <Checkbox
                      id="spring_gauge_ok"
                      checked={formData.spring_gauge_ok}
                      onCheckedChange={(checked) => setFormData(prev => ({ ...prev, spring_gauge_ok: !!checked }))}
                    />
                    <Label htmlFor="spring_gauge_ok" className="cursor-pointer">
                      Spring Gauge OK ✓
                    </Label>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dimension_value">
                      Longitud del circuito: {getSelectedStandard()?.dimension_nominal ? `(Nom: ${getSelectedStandard()?.dimension_nominal})` : ''}
                    </Label>
                    <Input
                      id="dimension_value"
                      type="number"
                      step="0.001"
                      value={formData.dimension_value}
                      onChange={(e) => setFormData(prev => ({ ...prev, dimension_value: e.target.value }))}
                      placeholder="0.000"
                    />
                    {getSelectedStandard()?.dimension_tolerance_low !== undefined && getSelectedStandard()?.dimension_tolerance_high !== undefined && (
                      <p className="text-xs text-muted-foreground">
                        Rango: {getSelectedStandard()?.dimension_tolerance_low} - {getSelectedStandard()?.dimension_tolerance_high}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button 
                  type="submit"
                  disabled={
                    manualInputDetected || 
                    !formData.ch_conductor || 
                    !formData.cw_conductor || 
                    !formData.ch_insulator || 
                    !formData.cw_insulator || 
                    !formData.tension_value
                  }
                  onClick={(e) => {
                    console.log('=== BOTÓN GUARDAR CLICKEADO ===');
                    console.log('Event:', e);
                    // No llamamos e.preventDefault() aquí para que el submit funcione
                  }}
                >
                  Guardar Medición
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Manual Input Detection Dialog */}
      <Dialog open={manualInputDetected} onOpenChange={() => {}}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-destructive">Entrada manual no permitida</DialogTitle>
            <DialogDescription>
              Se ha detectado entrada manual. Solo se permiten valores del micrómetro por puerto serial.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-center pt-4">
            <p className="text-sm text-muted-foreground">
              Presione ESC para salir
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Corrective Action Dialog */}
      <Dialog open={isCorrectiveActionOpen} onOpenChange={setIsCorrectiveActionOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva Acción Correctiva</DialogTitle>
            <DialogDescription>
              Estándar: {selectedMeasurement && standards.find(s => s.id === selectedMeasurement.standard_id)?.number} - {selectedMeasurement && standards.find(s => s.id === selectedMeasurement.standard_id)?.terminal_number}
            </DialogDescription>
          </DialogHeader>

          {selectedMeasurement && (() => {
            const standard = standards.find(s => s.id === selectedMeasurement.standard_id);
            const ch_out = standard ? isValueOutOfTolerance(selectedMeasurement.ch_value, standard.ch_tolerance_low, standard.ch_tolerance_high) : false;
            const cw_out = standard ? isValueOutOfTolerance(selectedMeasurement.cw_value, standard.cw_tolerance_low, standard.cw_tolerance_high) : false;
            const tension_out = standard ? selectedMeasurement.tension_value < standard.tension_min_nominal : false;
            const dimension_out = selectedMeasurement.dimension_status === 'fail';
            const spring_gauge_fail = !selectedMeasurement.spring_gauge_ok;
            
            return (
            <div className="space-y-4">
              {/* Violation Summary */}
              <div className="p-4 bg-destructive/10 rounded-md border border-destructive/20">
                <h4 className="font-medium text-destructive mb-3">Violaciones Detectadas</h4>
                <div className="space-y-2 text-sm">
                  {ch_out && standard && (
                    <div className="flex items-start gap-2 p-2 bg-destructive/10 rounded">
                      <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-destructive">CH Fuera de Tolerancia</p>
                        <p className="text-muted-foreground">
                          Valor: <span className="font-mono font-bold">{selectedMeasurement.ch_value.toFixed(3)}</span> | 
                          Rango permitido: {standard.ch_tolerance_low} - {standard.ch_tolerance_high}
                        </p>
                      </div>
                    </div>
                  )}
                  {cw_out && standard && (
                    <div className="flex items-start gap-2 p-2 bg-destructive/10 rounded">
                      <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-destructive">CW Fuera de Tolerancia</p>
                        <p className="text-muted-foreground">
                          Valor: <span className="font-mono font-bold">{selectedMeasurement.cw_value.toFixed(3)}</span> | 
                          Rango permitido: {standard.cw_tolerance_low} - {standard.cw_tolerance_high}
                        </p>
                      </div>
                    </div>
                  )}
                  {tension_out && standard && (
                    <div className="flex items-start gap-2 p-2 bg-destructive/10 rounded">
                      <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-destructive">Tensión Insuficiente</p>
                        <p className="text-muted-foreground">
                          Valor: <span className="font-mono font-bold">{selectedMeasurement.tension_value.toFixed(1)}</span> | 
                          Mínimo requerido: {standard.tension_min_nominal} {standard.tension_unit}
                        </p>
                      </div>
                    </div>
                  )}
                  {dimension_out && standard && (
                    <div className="flex items-start gap-2 p-2 bg-destructive/10 rounded">
                      <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-destructive">Dimensión Fuera de Tolerancia</p>
                        <p className="text-muted-foreground">
                          Valor: <span className="font-mono font-bold">{selectedMeasurement.dimension_value?.toFixed(3) || 'N/A'}</span> | 
                          Rango permitido: {standard.dimension_tolerance_low} - {standard.dimension_tolerance_high}
                        </p>
                      </div>
                    </div>
                  )}
                  {spring_gauge_fail && (
                    <div className="flex items-start gap-2 p-2 bg-destructive/10 rounded">
                      <AlertTriangle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                      <div>
                        <p className="font-medium text-destructive">Spring Gauge Fallido</p>
                        <p className="text-muted-foreground">
                          La validación de Spring Gauge no fue aprobada
                        </p>
                      </div>
                    </div>
                  )}
                  {!ch_out && !cw_out && !tension_out && !dimension_out && !spring_gauge_fail && (
                    <p className="text-muted-foreground">Sin violaciones específicas detectadas</p>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-3 pt-2 border-t">
                  Medida el {format(new Date(selectedMeasurement.measured_at), 'dd/MM/yyyy HH:mm', { locale: es })}
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="correctiveActionDescription">Descripción de la Acción Correctiva *</Label>
                  <Textarea
                    id="correctiveActionDescription"
                    value={correctiveActionDescription}
                    onChange={(e) => setCorrectiveActionDescription(e.target.value)}
                    placeholder="Describe la acción correctiva realizada..."
                    rows={4}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    Explica qué acción se tomó para corregir el problema detectado
                  </p>
                </div>

                 <div className="flex justify-end space-x-2 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsCorrectiveActionOpen(false)}>
                    Cancelar
                  </Button>
                  <Button onClick={handleSubmitCorrectiveAction}>
                    Registrar Acción Correctiva
                  </Button>
                </div>
              </div>
            </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}