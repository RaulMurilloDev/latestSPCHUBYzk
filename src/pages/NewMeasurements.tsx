import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { getDatabase, Terminal, CablePartNumber, Measurement } from '@/lib/database';
import MeasurementForm, { MeasurementData } from '@/components/MeasurementForm';
import { Plus, Search, AlertTriangle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

interface TerminalWithCable extends Terminal {
  cable_number: string;
  cable_description: string;
}

export default function NewMeasurements() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  
  const [terminals, setTerminals] = useState<TerminalWithCable[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedTerminal, setSelectedTerminal] = useState<TerminalWithCable | null>(null);
  const [isZeroCalibrated, setIsZeroCalibrated] = useState(false);
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Filter terminals based on search term
  const filteredTerminals = useMemo(() => {
    if (!searchTerm.trim()) return terminals;
    
    const search = searchTerm.toLowerCase();
    return terminals.filter(terminal => 
      (terminal.terminal_number && terminal.terminal_number.toLowerCase().includes(search)) ||
      (terminal.cable_number && terminal.cable_number.toLowerCase().includes(search)) ||
      (terminal.applicator && terminal.applicator.toLowerCase().includes(search)) ||
      (terminal.ms && terminal.ms.toLowerCase().includes(search)) ||
      (terminal.caliber && terminal.caliber.toLowerCase().includes(search)) ||
      (terminal.wire_color_1 && terminal.wire_color_1.toLowerCase().includes(search)) ||
      (terminal.wire_color_2 && terminal.wire_color_2.toLowerCase().includes(search))
    );
  }, [terminals, searchTerm]);

  useEffect(() => {
    loadData();
    
    // Check for terminal parameter in URL
    const terminalParam = searchParams.get('terminal');
    if (terminalParam) {
      const terminalId = parseInt(terminalParam);
      if (!isNaN(terminalId)) {
        // Find terminal and open dialog
        const terminal = terminals.find(t => t.id === terminalId);
        if (terminal) {
          setSelectedTerminal(terminal);
          setIsDialogOpen(true);
        }
      }
    }
  }, [searchParams, terminals]);

  const loadData = async () => {
    try {
      const db = getDatabase();
      if (!db) {
        console.error('Database not initialized');
        return;
      }

      // Load terminals with cable part numbers
      const terminalsResult = db.exec(`
        SELECT t.*, c.number as cable_number, c.description as cable_description
        FROM terminals t
        JOIN cable_part_numbers c ON t.cable_part_number_id = c.id
        ORDER BY c.number ASC, t.terminal_number ASC
      `);
      
      if (terminalsResult.length > 0) {
        const terminalsData = terminalsResult[0].values.map(row => ({
          id: row[0] as number,
          cable_part_number_id: row[1] as number,
          terminal_number: row[2] as string,
          applicator: row[3] as string,
          ms: row[4] as string,
          caliber: row[5] as string,
          wire_color_1: row[6] as string,
          wire_color_2: row[7] as string,
          color_reference: row[8] as string,
          ch_conductor_nominal: row[9] as number,
          ch_conductor_tolerance_low: row[10] as number,
          ch_conductor_tolerance_high: row[11] as number,
          cw_conductor_nominal: row[12] as number,
          cw_conductor_tolerance_low: row[13] as number,
          cw_conductor_tolerance_high: row[14] as number,
          ch_insulator_nominal: row[15] as number,
          ch_insulator_tolerance_low: row[16] as number,
          ch_insulator_tolerance_high: row[17] as number,
          cw_insulator_nominal: row[18] as number,
          cw_insulator_tolerance_low: row[19] as number,
          cw_insulator_tolerance_high: row[20] as number,
          tension_min_nominal: row[21] as number,
          tension_unit: row[22] as 'newtons' | 'kgf',
          has_seal: Boolean(row[23]),
          seal_part_number: row[24] as string,
          brush_info: row[25] as string,
          crimp_height_nominal: row[26] as number,
          crimp_height_min: row[27] as number,
          crimp_height_max: row[28] as number,
          stripping_length_nominal: row[29] as number,
          stripping_length_min: row[30] as number,
          stripping_length_max: row[31] as number,
          created_at: row[32] as string,
          created_by: row[33] as number,
          cable_number: row[34] as string,
          cable_description: row[35] as string,
        }));
        setTerminals(terminalsData);
      }

    } catch (error) {
      console.error('Error loading data:', error);
      toast({
        title: "Error",
        description: "No se pudieron cargar los datos.",
        variant: "destructive",
      });
    }
  };

  const handleStartMeasurement = (terminal: TerminalWithCable) => {
    setSelectedTerminal(terminal);
    setIsDialogOpen(true);
    setIsZeroCalibrated(false);
  };

  const handleZeroCalibration = () => {
    setIsZeroCalibrated(true);
    toast({
      title: "Calibración completada",
      description: "Puedes continuar con la medición."
    });
  };

  const validateMeasurement = (terminal: TerminalWithCable, ch_conductor: number, cw_conductor: number, ch_insulator: number, cw_insulator: number): 'in_tol' | 'out_of_tol' => {
    const chConductorInTol = ch_conductor >= terminal.ch_conductor_tolerance_low && ch_conductor <= terminal.ch_conductor_tolerance_high;
    const cwConductorInTol = cw_conductor >= terminal.cw_conductor_tolerance_low && cw_conductor <= terminal.cw_conductor_tolerance_high;
    const chInsulatorInTol = ch_insulator >= terminal.ch_insulator_tolerance_low && ch_insulator <= terminal.ch_insulator_tolerance_high;
    const cwInsulatorInTol = cw_insulator >= terminal.cw_insulator_tolerance_low && cw_insulator <= terminal.cw_insulator_tolerance_high;
    
    return (chConductorInTol && cwConductorInTol && chInsulatorInTol && cwInsulatorInTol) ? 'in_tol' : 'out_of_tol';
  };

  const handleSubmitMeasurement = async (measurementData: MeasurementData) => {
    if (!selectedTerminal || !user) return;

    try {
      const db = getDatabase();
      const now = new Date().toISOString();
      const userId = user.id;

      // Process both samples
      for (let sampleNum = 1; sampleNum <= 2; sampleNum++) {
        const sample = sampleNum === 1 ? measurementData.sample1 : measurementData.sample2;
        
        // Validate measurement
        const status = validateMeasurement(
          selectedTerminal,
          sample.ch_conductor,
          sample.cw_conductor,
          sample.ch_insulator,
          sample.cw_insulator
        );

        // Insert measurement
        const insertQuery = `
          INSERT INTO measurements (
            terminal_id, sample_number, ch_conductor_value, cw_conductor_value,
            ch_insulator_value, cw_insulator_value, tension_value, has_seal,
            seal_part_number, wire_color, ms_validation, caliber_info,
            crimp_height_validation, spring_gauge_validation, brush_info,
            stripping_validation, status, measured_at, measured_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.exec(insertQuery, [
          selectedTerminal.id,
          sampleNum,
          sample.ch_conductor,
          sample.cw_conductor,
          sample.ch_insulator,
          sample.cw_insulator,
          sample.tension,
          sample.has_seal ? 1 : 0,
          sample.seal_part_number || '',
          sample.wire_color_1,
          sample.ms_validation ? 1 : 0,
          selectedTerminal.caliber,
          sample.crimp_height_validation ? 1 : 0,
          sample.spring_gauge_ok ? 1 : 0,
          sample.brush_info,
          sample.stripping_validation ? 1 : 0,
          status,
          now,
          userId
        ]);

        // Get the measurement ID for image references
        const measurementResult = db.exec(`
          SELECT last_insert_rowid() as measurement_id
        `);
        
        if (measurementResult.length > 0) {
          const measurementId = measurementResult[0].values[0][0] as number;
          
          // Store image references if they exist
          Object.entries(sample.images).forEach(([position, imageRef]) => {
            if (imageRef) {
              db.exec(`
                INSERT INTO terminal_condition_images (measurement_id, position, image_reference)
                VALUES (?, ?, ?)
              `, [measurementId, position, imageRef]);
            }
          });
        }
      }

      toast({
        title: "Medición guardada exitosamente",
        description: "Se han registrado ambas muestras del terminal."
      });

      // Close dialog and reload data
      setIsDialogOpen(false);
      setSelectedTerminal(null);
      setIsZeroCalibrated(false);
      loadData();

    } catch (error) {
      console.error('Error saving measurement:', error);
      toast({
        title: "Error",
        description: "No se pudo guardar la medición.",
        variant: "destructive",
      });
    }
  };

  const getTerminalDisplayInfo = (terminal: TerminalWithCable) => {
    const parts = [
      terminal.terminal_number,
      terminal.wire_color_1 + (terminal.wire_color_2 ? ` - ${terminal.wire_color_2}` : ''),
      terminal.caliber,
      terminal.has_seal ? `Sello ${terminal.seal_part_number}` : 'Sin Sello',
      terminal.applicator
    ];
    return parts.filter(Boolean).join(' - ');
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold">Mediciones - Sistema de Terminales</h1>
      </div>

      {/* Search */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                placeholder="Buscar por número de terminal, cable, aplicador, MS, calibre o color..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Terminals Table */}
      <Card>
        <CardHeader>
          <CardTitle>Terminales Disponibles</CardTitle>
          <CardDescription>
            Selecciona un terminal para iniciar una nueva medición con 2 muestras
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Información del Terminal</TableHead>
                <TableHead>Cable</TableHead>
                <TableHead>CH Conductor</TableHead>
                <TableHead>CW Conductor</TableHead>
                <TableHead>CH Aislante</TableHead>
                <TableHead>CW Aislante</TableHead>
                <TableHead>Tensión</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredTerminals.map((terminal) => (
                <TableRow key={terminal.id}>
                  <TableCell>
                    <div className="font-medium">
                      {getTerminalDisplayInfo(terminal)}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      MS: {terminal.ms}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{terminal.cable_number}</div>
                    <div className="text-sm text-muted-foreground">
                      {terminal.cable_description}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{terminal.ch_conductor_nominal}</div>
                    <div className="text-xs text-muted-foreground">
                      {terminal.ch_conductor_tolerance_low} - {terminal.ch_conductor_tolerance_high}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{terminal.cw_conductor_nominal}</div>
                    <div className="text-xs text-muted-foreground">
                      {terminal.cw_conductor_tolerance_low} - {terminal.cw_conductor_tolerance_high}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{terminal.ch_insulator_nominal}</div>
                    <div className="text-xs text-muted-foreground">
                      {terminal.ch_insulator_tolerance_low} - {terminal.ch_insulator_tolerance_high}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">{terminal.cw_insulator_nominal}</div>
                    <div className="text-xs text-muted-foreground">
                      {terminal.cw_insulator_tolerance_low} - {terminal.cw_insulator_tolerance_high}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium">
                      {terminal.tension_min_nominal} {terminal.tension_unit}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Button
                      size="sm"
                      onClick={() => handleStartMeasurement(terminal)}
                      className="flex items-center gap-2"
                    >
                      <Plus className="h-4 w-4" />
                      Nueva Medición
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Measurement Form Dialog */}
      <MeasurementForm
        isOpen={isDialogOpen}
        onClose={() => {
          setIsDialogOpen(false);
          setSelectedTerminal(null);
          setIsZeroCalibrated(false);
        }}
        terminal={selectedTerminal}
        onSubmit={handleSubmitMeasurement}
        isZeroCalibrated={isZeroCalibrated}
        onZeroCalibration={handleZeroCalibration}
      />
    </div>
  );
}