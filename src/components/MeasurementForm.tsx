import React, { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { AlertTriangle, Camera, AlertCircle } from 'lucide-react';
import { Terminal } from '@/lib/database';
import CameraCapture from './CameraCapture';
import { useToast } from '@/hooks/use-toast';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface MeasurementFormProps {
  isOpen: boolean;
  onClose: () => void;
  terminal: Terminal | null;
  onSubmit: (measurementData: MeasurementData) => void;
  isZeroCalibrated: boolean;
  onZeroCalibration: () => void;
}

export interface MeasurementData {
  sample1: SampleData;
  sample2: SampleData;
}

export interface SampleData {
  // Conductor measurements
  ch_conductor: number;
  cw_conductor: number;
  // Insulator measurements
  ch_insulator: number;
  cw_insulator: number;
  // Tension
  tension: number;
  // Seal information
  has_seal: boolean;
  seal_part_number?: string;
  // Wire colors
  wire_color_1: string;
  wire_color_2: string;
  // Validations
  ms_validation: boolean;
  caliber_validation: boolean;
  crimp_height_validation: boolean;
  spring_gauge_ok: boolean;
  stripping_validation: boolean;
  // Dimension measurement
  dimension_value: number;
  dimension_status: 'pass' | 'fail' | 'pending';
  // Additional measurements
  brush_info: string;
  crimp_height_measured: number;
  stripping_length_measured: number;
  // State tracking
  isCompleted: boolean;
  hasError: boolean;
  // Terminal condition images
  images: {
    frontal?: string;
    lateral?: string;
    trasera?: string;
    lateral_izquierdo?: string;
  };
}

const initialSampleData: SampleData = {
  ch_conductor: 0,
  cw_conductor: 0,
  ch_insulator: 0,
  cw_insulator: 0,
  tension: 0,
  has_seal: false,
  seal_part_number: '',
  wire_color_1: '',
  wire_color_2: '',
  ms_validation: true,
  caliber_validation: true,
  crimp_height_validation: true,
  spring_gauge_ok: false,
  stripping_validation: true,
  dimension_value: 0,
  dimension_status: 'pending',
  brush_info: '',
  crimp_height_measured: 0,
  stripping_length_measured: 0,
  isCompleted: false,
  hasError: false,
  images: {},
};

export default function MeasurementForm({ 
  isOpen, 
  onClose, 
  terminal, 
  onSubmit, 
  isZeroCalibrated, 
  onZeroCalibration 
}: MeasurementFormProps) {
  const { toast } = useToast();
  const [currentSample, setCurrentSample] = useState<1 | 2>(1);
  const [sample1, setSample1] = useState<SampleData>(initialSampleData);
  const [sample2, setSample2] = useState<SampleData>(initialSampleData);
  const [zeroCalibration, setZeroCalibration] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [currentCameraPosition, setCurrentCameraPosition] = useState<'frontal' | 'lateral' | 'trasera' | 'lateral_izquierdo'>('frontal');
  const [allowManualInput, setAllowManualInput] = useState(false);

  const currentSampleData = currentSample === 1 ? sample1 : sample2;
  const setCurrentSampleData = currentSample === 1 ? setSample1 : setSample2;

  const handleFieldChange = (field: keyof SampleData, value: any) => {
    // Check for manual input in measurement fields
    if (['ch_conductor', 'cw_conductor', 'ch_insulator', 'cw_insulator'].includes(field) && !allowManualInput) {
      toast({
        title: "Entrada manual no permitida",
        description: "Se ha detectado entrada manual. Solo se permiten valores del micrómetro por puerto serial.",
        variant: "destructive",
      });
      
      // Clear the field and reset error state
      handleClearFields();
      return;
    }

    setCurrentSampleData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleClearFields = () => {
    setCurrentSampleData(prev => ({
      ...prev,
      ch_conductor: 0,
      cw_conductor: 0,
      ch_insulator: 0,
      cw_insulator: 0,
      hasError: false,
      isCompleted: false
    }));
    
    toast({
      title: "Campos limpiados",
      description: "Los campos han sido limpiados. Puede intentar nuevamente con el micrómetro.",
    });
  };

  const validateMeasurement = (data: SampleData) => {
    if (!terminal) return false;
    
    const chConductorInTol = data.ch_conductor >= terminal.ch_conductor_tolerance_low && 
                             data.ch_conductor <= terminal.ch_conductor_tolerance_high;
    const cwConductorInTol = data.cw_conductor >= terminal.cw_conductor_tolerance_low && 
                             data.cw_conductor <= terminal.cw_conductor_tolerance_high;
    const chInsulatorInTol = data.ch_insulator >= terminal.ch_insulator_tolerance_low && 
                             data.ch_insulator <= terminal.ch_insulator_tolerance_high;
    const cwInsulatorInTol = data.cw_insulator >= terminal.cw_insulator_tolerance_low && 
                             data.cw_insulator <= terminal.cw_insulator_tolerance_high;
    
    return chConductorInTol && cwConductorInTol && chInsulatorInTol && cwInsulatorInTol;
  };

  const getValidationErrors = (data: SampleData) => {
    if (!terminal) return [];
    
    const errors: { field: string; value: number; min: number; max: number }[] = [];
    
    if (data.ch_conductor < terminal.ch_conductor_tolerance_low || 
        data.ch_conductor > terminal.ch_conductor_tolerance_high) {
      errors.push({
        field: 'CH Conductor',
        value: data.ch_conductor,
        min: terminal.ch_conductor_tolerance_low,
        max: terminal.ch_conductor_tolerance_high
      });
    }
    
    if (data.cw_conductor < terminal.cw_conductor_tolerance_low || 
        data.cw_conductor > terminal.cw_conductor_tolerance_high) {
      errors.push({
        field: 'CW Conductor',
        value: data.cw_conductor,
        min: terminal.cw_conductor_tolerance_low,
        max: terminal.cw_conductor_tolerance_high
      });
    }
    
    if (data.ch_insulator < terminal.ch_insulator_tolerance_low || 
        data.ch_insulator > terminal.ch_insulator_tolerance_high) {
      errors.push({
        field: 'CH Aislante',
        value: data.ch_insulator,
        min: terminal.ch_insulator_tolerance_low,
        max: terminal.ch_insulator_tolerance_high
      });
    }
    
    if (data.cw_insulator < terminal.cw_insulator_tolerance_low || 
        data.cw_insulator > terminal.cw_insulator_tolerance_high) {
      errors.push({
        field: 'CW Aislante',
        value: data.cw_insulator,
        min: terminal.cw_insulator_tolerance_low,
        max: terminal.cw_insulator_tolerance_high
      });
    }
    
    return errors;
  };

  const getWireColorHex = (colorCode: string): string => {
    const colorMap: { [key: string]: string } = {
      'BK': '#000000',
      'BR': '#8B4513',
      'RD': '#FF0000',
      'OG': '#FFA500',
      'YE': '#FFFF00',
      'GN': '#008000',
      'BU': '#0000FF',
      'VI': '#8B00FF',
      'GY': '#808080',
      'WH': '#FFFFFF',
      'PK': '#FFC0CB',
      'G/O': 'linear-gradient(90deg, #008000 50%, #FFA500 50%)',
      'G/B': 'linear-gradient(90deg, #008000 50%, #0000FF 50%)',
      'R/B': 'linear-gradient(90deg, #FF0000 50%, #0000FF 50%)',
      'G/Y': 'linear-gradient(90deg, #008000 50%, #FFFF00 50%)',
      'B/W': 'linear-gradient(90deg, #0000FF 50%, #FFFFFF 50%)'
    };
    return colorMap[colorCode] || '#CCCCCC';
  };

  const checkMeasurementComplete = () => {
    const data = currentSampleData;
    const hasAllMeasurements = data.ch_conductor > 0 && data.cw_conductor > 0 && 
                              data.ch_insulator > 0 && data.cw_insulator > 0 && 
                              data.tension > 0 && data.wire_color_1.trim() !== '';

    if (hasAllMeasurements) {
      const isValid = validateMeasurement(data);
      setCurrentSampleData(prev => ({
        ...prev,
        isCompleted: true,
        hasError: !isValid
      }));
    }
  };

  const handleZeroCalibration = () => {
    if (parseFloat(zeroCalibration) === 0) {
      onZeroCalibration();
    }
  };

  const handleNext = () => {
    if (currentSample === 1) {
      checkMeasurementComplete();
      setCurrentSample(2);
    }
  };

  const handlePrevious = () => {
    if (currentSample === 2) {
      setCurrentSample(1);
    }
  };

  const handleCameraCapture = (imageRef: string, position: string) => {
    setCurrentSampleData(prev => ({
      ...prev,
      images: {
        ...prev.images,
        [position]: imageRef
      }
    }));
    setIsCameraOpen(false);
  };

  const openCamera = (position: 'frontal' | 'lateral' | 'trasera' | 'lateral_izquierdo') => {
    setCurrentCameraPosition(position);
    setIsCameraOpen(true);
  };

  const getSampleButtonVariant = (sampleNum: 1 | 2) => {
    const sampleData = sampleNum === 1 ? sample1 : sample2;
    
    if (sampleData.isCompleted && sampleData.hasError) {
      return 'destructive'; // Red for error
    } else if (sampleData.isCompleted && !sampleData.hasError) {
      return 'secondary'; // Grey for completed successfully
    } else {
      return currentSample === sampleNum ? 'default' : 'outline';
    }
  };

  const canRetakeFromError = (sampleNum: 1 | 2) => {
    const sampleData = sampleNum === 1 ? sample1 : sample2;
    return sampleData.isCompleted && sampleData.hasError;
  };

  const handleRetakeMeasurement = (sampleNum: 1 | 2) => {
    if (sampleNum === 1) {
      setSample1(prev => ({ ...prev, isCompleted: false, hasError: false }));
    } else {
      setSample2(prev => ({ ...prev, isCompleted: false, hasError: false }));
    }
    setCurrentSample(sampleNum);
    setAllowManualInput(true); // Allow manual input for retakes
  };

  const handleSubmit = () => {
    const measurementData: MeasurementData = {
      sample1,
      sample2
    };
    onSubmit(measurementData);
    
    // Reset form
    setSample1(initialSampleData);
    setSample2(initialSampleData);
    setCurrentSample(1);
    setZeroCalibration('');
  };

  const canProceed = () => {
    const data = currentSampleData;
    return data.ch_conductor > 0 && data.cw_conductor > 0 && 
           data.ch_insulator > 0 && data.cw_insulator > 0 && 
           data.tension > 0 && data.wire_color_1.trim() !== '';
  };

  const isComplete = () => {
    return canProceed() && currentSample === 2 && 
           sample1.ch_conductor > 0 && sample1.cw_conductor > 0;
  };

  if (!terminal) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Nueva Medición - {terminal.terminal_number} - {terminal.applicator}
          </DialogTitle>
          <DialogDescription>
            Terminal: {terminal.terminal_number} | MS: {terminal.ms} | Calibre: {terminal.caliber}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Zero Calibration */}
          {!isZeroCalibrated && (
            <Card>
              <CardHeader>
                <CardTitle>Calibración de Cero</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex gap-4 items-end">
                  <div className="flex-1">
                    <Label htmlFor="zero_calibration">Verificar Cero (requerido 0.000)</Label>
                    <Input
                      id="zero_calibration"
                      type="number"
                      step="0.001"
                      value={zeroCalibration}
                      onChange={(e) => setZeroCalibration(e.target.value)}
                      placeholder="0.000"
                    />
                  </div>
                  <Button 
                    onClick={handleZeroCalibration}
                    disabled={parseFloat(zeroCalibration) !== 0}
                  >
                    Verificar Cero
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

              {/* Sample Selection */}
              {isZeroCalibrated && (
                <>
                  {/* Wire Color Reference */}
                  {(terminal.wire_color_1 || terminal.color_reference) && (
                    <Card className="bg-muted/50">
                      <CardHeader className="pb-3">
                        <CardTitle className="text-base">Referencia de Color Estándar</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center gap-4">
                          {terminal.wire_color_1 && (
                            <div className="flex items-center gap-2">
                              <div 
                                className="w-8 h-8 rounded border-2 border-border"
                                style={{ 
                                  background: getWireColorHex(terminal.wire_color_1),
                                  ...(terminal.wire_color_1 === 'WH' && { borderColor: '#000' })
                                }}
                              />
                              <span className="font-semibold">{terminal.wire_color_1}</span>
                            </div>
                          )}
                          {terminal.wire_color_2 && (
                            <>
                              <span className="text-muted-foreground">+</span>
                              <div className="flex items-center gap-2">
                                <div 
                                  className="w-8 h-8 rounded border-2 border-border"
                                  style={{ 
                                    background: getWireColorHex(terminal.wire_color_2),
                                    ...(terminal.wire_color_2 === 'WH' && { borderColor: '#000' })
                                  }}
                                />
                                <span className="font-semibold">{terminal.wire_color_2}</span>
                              </div>
                            </>
                          )}
                          {terminal.color_reference && (
                            <span className="text-sm text-muted-foreground ml-2">
                              ({terminal.color_reference})
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )}

                  {/* Validation Errors */}
                  {currentSampleData.hasError && currentSampleData.isCompleted && (
                    <Alert variant="destructive">
                      <AlertCircle className="h-4 w-4" />
                      <AlertTitle>Mediciones Fuera de Tolerancia</AlertTitle>
                      <AlertDescription>
                        <div className="mt-2 space-y-2">
                          {getValidationErrors(currentSampleData).map((error, idx) => (
                            <div key={idx} className="text-sm">
                              <strong>{error.field}:</strong> {error.value.toFixed(3)}mm
                              <br />
                              <span className="text-xs">
                                Rango permitido: {error.min.toFixed(3)}mm - {error.max.toFixed(3)}mm
                              </span>
                            </div>
                          ))}
                        </div>
                      </AlertDescription>
                    </Alert>
                  )}

                  <div className="flex justify-center gap-4">
                    <div className="flex items-center gap-2">
                      <Badge variant={getSampleButtonVariant(1)}>
                        Medición #1
                        {sample1.hasError && <AlertTriangle className="h-3 w-3 ml-1" />}
                        {sample1.isCompleted && !sample1.hasError && <span className="ml-1">✓</span>}
                      </Badge>
                      {canRetakeFromError(1) && (
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => handleRetakeMeasurement(1)}
                          className="h-6 text-xs"
                        >
                          Reintentar
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={getSampleButtonVariant(2)}>
                        Medición #2
                        {sample2.hasError && <AlertTriangle className="h-3 w-3 ml-1" />}
                        {sample2.isCompleted && !sample2.hasError && <span className="ml-1">✓</span>}
                      </Badge>
                      {canRetakeFromError(2) && (
                        <Button 
                          variant="outline" 
                          size="sm" 
                          onClick={() => handleRetakeMeasurement(2)}
                          className="h-6 text-xs"
                        >
                          Reintentar
                        </Button>
                      )}
                    </div>
                  </div>

              <Card>
                <CardHeader>
                  <CardTitle>Muestra {currentSample}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Conductor Measurements */}
                  <div>
                    <h3 className="font-semibold mb-3">Conductor:</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>* CH</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={currentSampleData.ch_conductor || ''}
                          onChange={(e) => handleFieldChange('ch_conductor', parseFloat(e.target.value) || 0)}
                          placeholder="0.000"
                        />
                      </div>
                      <div>
                        <Label>* CW</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={currentSampleData.cw_conductor || ''}
                          onChange={(e) => handleFieldChange('cw_conductor', parseFloat(e.target.value) || 0)}
                          placeholder="0.000"
                        />
                      </div>
                    </div>
                  </div>

                  <Separator />

                  {/* Insulator Measurements */}
                  <div>
                    <h3 className="font-semibold mb-3">Aislante:</h3>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>* CH</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={currentSampleData.ch_insulator || ''}
                          onChange={(e) => handleFieldChange('ch_insulator', parseFloat(e.target.value) || 0)}
                          placeholder="0.000"
                        />
                      </div>
                      <div>
                        <Label>* CW</Label>
                        <Input
                          type="number"
                          step="0.001"
                          value={currentSampleData.cw_insulator || ''}
                          onChange={(e) => handleFieldChange('cw_insulator', parseFloat(e.target.value) || 0)}
                          placeholder="0.000"
                        />
                      </div>
                    </div>
                  </div>

                  <Separator />

                  {/* Other Measurements */}
                  <div className="space-y-4">
                    {/* Seal */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="has_seal"
                        checked={currentSampleData.has_seal}
                        onCheckedChange={(checked) => handleFieldChange('has_seal', checked)}
                      />
                      <Label htmlFor="has_seal">Sello [Si / No]</Label>
                      {currentSampleData.has_seal && (
                        <Input
                          className="ml-4 w-40"
                          placeholder="Número de parte"
                          value={currentSampleData.seal_part_number || ''}
                          onChange={(e) => handleFieldChange('seal_part_number', e.target.value)}
                        />
                      )}
                    </div>

                    {/* Wire Colors */}
                    <div className="space-y-4">
                      <h3 className="font-semibold">Color:</h3>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label>* Color Cable 1</Label>
                          <Select value={currentSampleData.wire_color_1} onValueChange={(value) => handleFieldChange('wire_color_1', value)}>
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccionar color" />
                            </SelectTrigger>
                            <SelectContent className="bg-popover border border-border z-50">
                              <SelectItem value="BK">BK (Negro)</SelectItem>
                              <SelectItem value="BR">BR (Marrón)</SelectItem>
                              <SelectItem value="RD">RD (Rojo)</SelectItem>
                              <SelectItem value="OG">OG (Naranja)</SelectItem>
                              <SelectItem value="YE">YE (Amarillo)</SelectItem>
                              <SelectItem value="GN">GN (Verde)</SelectItem>
                              <SelectItem value="BU">BU (Azul)</SelectItem>
                              <SelectItem value="VI">VI (Violeta)</SelectItem>
                              <SelectItem value="GY">GY (Gris)</SelectItem>
                              <SelectItem value="WH">WH (Blanco)</SelectItem>
                              <SelectItem value="PK">PK (Rosa)</SelectItem>
                              <SelectItem value="G/O">G/O (Verde/Naranja)</SelectItem>
                              <SelectItem value="G/B">G/B (Verde/Azul)</SelectItem>
                              <SelectItem value="R/B">R/B (Rojo/Azul)</SelectItem>
                              <SelectItem value="G/Y">G/Y (Verde/Amarillo)</SelectItem>
                              <SelectItem value="B/W">B/W (Azul/Blanco)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label>Color Cable 2 (Opcional)</Label>
                          <Select value={currentSampleData.wire_color_2} onValueChange={(value) => handleFieldChange('wire_color_2', value)}>
                            <SelectTrigger>
                              <SelectValue placeholder="Seleccionar color" />
                            </SelectTrigger>
                            <SelectContent className="bg-popover border border-border z-50">
                              <SelectItem value="">Ninguno</SelectItem>
                              <SelectItem value="BK">BK (Negro)</SelectItem>
                              <SelectItem value="BR">BR (Marrón)</SelectItem>
                              <SelectItem value="RD">RD (Rojo)</SelectItem>
                              <SelectItem value="OG">OG (Naranja)</SelectItem>
                              <SelectItem value="YE">YE (Amarillo)</SelectItem>
                              <SelectItem value="GN">GN (Verde)</SelectItem>
                              <SelectItem value="BU">BU (Azul)</SelectItem>
                              <SelectItem value="VI">VI (Violeta)</SelectItem>
                              <SelectItem value="GY">GY (Gris)</SelectItem>
                              <SelectItem value="WH">WH (Blanco)</SelectItem>
                              <SelectItem value="PK">PK (Rosa)</SelectItem>
                              <SelectItem value="G/O">G/O (Verde/Naranja)</SelectItem>
                              <SelectItem value="G/B">G/B (Verde/Azul)</SelectItem>
                              <SelectItem value="R/B">R/B (Rojo/Azul)</SelectItem>
                              <SelectItem value="G/Y">G/Y (Verde/Amarillo)</SelectItem>
                              <SelectItem value="B/W">B/W (Azul/Blanco)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>

                    {/* MS Validation */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="ms_validation"
                        checked={currentSampleData.ms_validation}
                        onCheckedChange={(checked) => handleFieldChange('ms_validation', checked)}
                      />
                      <Label htmlFor="ms_validation">&gt; MS: "SHOW MS INFO" (OK)</Label>
                    </div>

                    {/* Caliber */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="caliber_validation"
                        checked={currentSampleData.caliber_validation}
                        onCheckedChange={(checked) => handleFieldChange('caliber_validation', checked)}
                      />
                      <Label htmlFor="caliber_validation">^ Calibre "{terminal.caliber}" "SHOW Calibre INFO"</Label>
                    </div>

                    {/* Crimp Height */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="crimp_height_validation"
                        checked={currentSampleData.crimp_height_validation}
                        onCheckedChange={(checked) => handleFieldChange('crimp_height_validation', checked)}
                      />
                      <Label htmlFor="crimp_height_validation">^ Campana inferior "SHOW Campana inferior INFO"</Label>
                    </div>

                    {/* Spring Gauge */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="spring_gauge_ok"
                        checked={currentSampleData.spring_gauge_ok}
                        onCheckedChange={(checked) => handleFieldChange('spring_gauge_ok', checked)}
                      />
                      <Label htmlFor="spring_gauge_ok">&gt; Validación con spring gauge [OK / No OK]</Label>
                    </div>

                    {/* Tension */}
                    <div>
                      <Label>Tensión ({terminal.tension_unit})</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={currentSampleData.tension || ''}
                        onChange={(e) => handleFieldChange('tension', parseFloat(e.target.value) || 0)}
                        placeholder="0.0"
                      />
                    </div>

                    {/* Brush */}
                    <div>
                      <Label>^ Escobilla</Label>
                      <Input
                        value={currentSampleData.brush_info}
                        onChange={(e) => handleFieldChange('brush_info', e.target.value)}
                        placeholder="Información de escobilla"
                      />
                    </div>

                    {/* Crimp Height Measurement */}
                    <div>
                      <Label>Altura de Campana (medida)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={currentSampleData.crimp_height_measured || ''}
                        onChange={(e) => handleFieldChange('crimp_height_measured', parseFloat(e.target.value) || 0)}
                        placeholder="0.00"
                      />
                    </div>

                    {/* Stripping Length */}
                    <div>
                      <Label>Longitud de Desforre (medida)</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={currentSampleData.stripping_length_measured || ''}
                        onChange={(e) => handleFieldChange('stripping_length_measured', parseFloat(e.target.value) || 0)}
                        placeholder="0.0"
                      />
                    </div>

                    {/* Dimension Measurement */}
                    <div>
                      <Label>Longitud del circuito:</Label>
                      <Input
                        type="number"
                        step="0.001"
                        value={currentSampleData.dimension_value || ''}
                        onChange={(e) => handleFieldChange('dimension_value', parseFloat(e.target.value) || 0)}
                        placeholder="0.000"
                      />
                      {currentSampleData.dimension_value > 0 && (
                        <span className={`text-xs ${currentSampleData.dimension_status === 'pass' ? 'text-green-600' : currentSampleData.dimension_status === 'fail' ? 'text-red-600' : 'text-muted-foreground'}`}>
                          {currentSampleData.dimension_status === 'pass' ? '✓ En tolerancia' : currentSampleData.dimension_status === 'fail' ? '✗ Fuera de tolerancia' : 'Pendiente validación'}
                        </span>
                      )}
                    </div>

                    {/* Stripping Validation */}
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="stripping_validation"
                        checked={currentSampleData.stripping_validation}
                        onCheckedChange={(checked) => handleFieldChange('stripping_validation', checked)}
                      />
                      <Label htmlFor="stripping_validation">&gt; Desforre [OK / No OK]</Label>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Terminal Condition Pictures */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Camera className="h-5 w-5" />
                    Condición del Terminal - Fotos
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { key: 'frontal', label: 'Frontal (Tomar foto)' },
                      { key: 'lateral', label: 'Lateral (Tomar foto)' },
                      { key: 'trasera', label: 'Trasera (Tomar foto)' },
                      { key: 'lateral_izquierdo', label: 'Lateral izquierdo (Tomar foto)' }
                    ].map(({ key, label }) => (
                      <Button
                        key={key}
                        variant={currentSampleData.images[key as keyof typeof currentSampleData.images] ? "secondary" : "outline"}
                        onClick={() => openCamera(key as 'frontal' | 'lateral' | 'trasera' | 'lateral_izquierdo')}
                        className="flex items-center gap-2 h-auto p-3"
                      >
                        <Camera className="h-4 w-4" />
                        <div className="text-left">
                          <div className="font-medium">{label}</div>
                          {currentSampleData.images[key as keyof typeof currentSampleData.images] && (
                            <div className="text-xs text-green-600">✓ Capturada</div>
                          )}
                        </div>
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Navigation */}
              <div className="flex justify-between">
                <Button 
                  variant="outline" 
                  onClick={handlePrevious}
                  disabled={currentSample === 1}
                >
                  Anterior
                </Button>
                
                <div className="flex gap-2">
                  {currentSample === 1 && (
                    <Button 
                      onClick={handleNext}
                      disabled={!canProceed()}
                    >
                      Siguiente Muestra
                    </Button>
                  )}
                  
                  {currentSample === 2 && (
                    <Button 
                      onClick={handleSubmit}
                      disabled={!isComplete()}
                    >
                      Guardar Medición
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </DialogContent>

      {/* Camera Capture Dialog */}
      <CameraCapture
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={handleCameraCapture}
        position={currentCameraPosition}
        terminalId={terminal?.id || 0}
      />
    </Dialog>
  );
}
