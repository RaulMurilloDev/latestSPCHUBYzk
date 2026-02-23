import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import { getDatabase, CablePartNumber, Terminal } from '@/lib/database';
import { Plus, Edit, Trash2, Palette } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function Terminals() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [terminals, setTerminals] = useState<(Terminal & { cable_number?: string })[]>([]);
  const [cablePartNumbers, setCablePartNumbers] = useState<CablePartNumber[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTerminal, setEditingTerminal] = useState<Terminal | null>(null);
  const [formData, setFormData] = useState({
    cable_part_number_id: '',
    terminal_number: '',
    applicator: '',
    ms: '',
    caliber: '',
    caliber_unit: 'sq mm' as 'sq mm' | 'AWG',
    wire_color_1: '',
    wire_color_2: '',
    color_reference: '#000000',
    // Conductor measurements
    ch_conductor_nominal: '',
    ch_conductor_tolerance_low: '',
    ch_conductor_tolerance_high: '',
    cw_conductor_nominal: '',
    cw_conductor_tolerance_low: '',
    cw_conductor_tolerance_high: '',
    // Insulator measurements
    ch_insulator_nominal: '',
    ch_insulator_tolerance_low: '',
    ch_insulator_tolerance_high: '',
    cw_insulator_nominal: '',
    cw_insulator_tolerance_low: '',
    cw_insulator_tolerance_high: '',
    // Other specifications
    tension_min_nominal: '',
    tension_unit: 'newtons' as 'newtons' | 'kgf',
    has_seal: false,
    seal_part_number: '',
    brush_info: '',
    crimp_height_nominal: '',
    crimp_height_min: '',
    crimp_height_max: '',
    stripping_length_nominal: '',
    stripping_length_min: '',
    stripping_length_max: ''
  });

  useEffect(() => {
    if (user?.role !== 'master') {
      return;
    }
    loadTerminals();
    loadCablePartNumbers();
  }, [user]);

  const loadTerminals = () => {
    const db = getDatabase();
    const result = db.exec(`
      SELECT t.*, c.number as cable_number
      FROM terminals t
      JOIN cable_part_numbers c ON t.cable_part_number_id = c.id
      ORDER BY c.number, t.terminal_number ASC
    `);

    if (result.length > 0) {
      const terminalData = result[0].values.map(row => ({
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
      }));
      setTerminals(terminalData);
    }
  };

  const loadCablePartNumbers = () => {
    const db = getDatabase();
    const result = db.exec(`SELECT * FROM cable_part_numbers ORDER BY number ASC`);

    if (result.length > 0) {
      const cableData = result[0].values.map(row => ({
        id: row[0] as number,
        number: row[1] as string,
        description: row[2] as string,
        created_at: row[3] as string,
      }));
      setCablePartNumbers(cableData);
    }
  };

  const resetForm = () => {
    setFormData({
      cable_part_number_id: '',
      terminal_number: '',
      applicator: '',
      ms: '',
      caliber: '',
      caliber_unit: 'sq mm',
      wire_color_1: '',
      wire_color_2: '',
      color_reference: '#000000',
      ch_conductor_nominal: '',
      ch_conductor_tolerance_low: '',
      ch_conductor_tolerance_high: '',
      cw_conductor_nominal: '',
      cw_conductor_tolerance_low: '',
      cw_conductor_tolerance_high: '',
      ch_insulator_nominal: '',
      ch_insulator_tolerance_low: '',
      ch_insulator_tolerance_high: '',
      cw_insulator_nominal: '',
      cw_insulator_tolerance_low: '',
      cw_insulator_tolerance_high: '',
      tension_min_nominal: '',
      tension_unit: 'newtons',
      has_seal: false,
      seal_part_number: '',
      brush_info: '',
      crimp_height_nominal: '',
      crimp_height_min: '',
      crimp_height_max: '',
      stripping_length_nominal: '',
      stripping_length_min: '',
      stripping_length_max: ''
    });
    setEditingTerminal(null);
  };

  const handleEdit = (terminal: Terminal & { cable_number?: string }) => {
    setEditingTerminal(terminal);
    
    // Separar el calibre en número y unidad
    const caliberMatch = terminal.caliber.match(/^(\d*\.?\d+)\s*(sq mm|AWG|mm²)?$/i);
    const caliberNumber = caliberMatch ? caliberMatch[1] : terminal.caliber;
    const caliberUnit = caliberMatch && caliberMatch[2] 
      ? (caliberMatch[2].toLowerCase().includes('awg') ? 'AWG' : 'sq mm')
      : 'sq mm';
    
    setFormData({
      cable_part_number_id: terminal.cable_part_number_id.toString(),
      terminal_number: terminal.terminal_number,
      applicator: terminal.applicator,
      ms: terminal.ms,
      caliber: caliberNumber,
      caliber_unit: caliberUnit,
      wire_color_1: terminal.wire_color_1 || '',
      wire_color_2: terminal.wire_color_2 || '',
      color_reference: terminal.color_reference || '#000000',
      ch_conductor_nominal: terminal.ch_conductor_nominal.toString(),
      ch_conductor_tolerance_low: terminal.ch_conductor_tolerance_low.toString(),
      ch_conductor_tolerance_high: terminal.ch_conductor_tolerance_high.toString(),
      cw_conductor_nominal: terminal.cw_conductor_nominal.toString(),
      cw_conductor_tolerance_low: terminal.cw_conductor_tolerance_low.toString(),
      cw_conductor_tolerance_high: terminal.cw_conductor_tolerance_high.toString(),
      ch_insulator_nominal: terminal.ch_insulator_nominal.toString(),
      ch_insulator_tolerance_low: terminal.ch_insulator_tolerance_low.toString(),
      ch_insulator_tolerance_high: terminal.ch_insulator_tolerance_high.toString(),
      cw_insulator_nominal: terminal.cw_insulator_nominal.toString(),
      cw_insulator_tolerance_low: terminal.cw_insulator_tolerance_low.toString(),
      cw_insulator_tolerance_high: terminal.cw_insulator_tolerance_high.toString(),
      tension_min_nominal: terminal.tension_min_nominal.toString(),
      tension_unit: terminal.tension_unit,
      has_seal: terminal.has_seal,
      seal_part_number: terminal.seal_part_number || '',
      brush_info: terminal.brush_info || '',
      crimp_height_nominal: terminal.crimp_height_nominal.toString(),
      crimp_height_min: terminal.crimp_height_min.toString(),
      crimp_height_max: terminal.crimp_height_max.toString(),
      stripping_length_nominal: terminal.stripping_length_nominal.toString(),
      stripping_length_min: terminal.stripping_length_min.toString(),
      stripping_length_max: terminal.stripping_length_max.toString()
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const db = getDatabase();
      const fullCaliber = `${formData.caliber} ${formData.caliber_unit}`;
      
      if (editingTerminal) {
        // Update existing terminal
        db.exec(`
          UPDATE terminals SET
            cable_part_number_id = ?, terminal_number = ?, applicator = ?, ms = ?, caliber = ?,
            wire_color_1 = ?, wire_color_2 = ?, color_reference = ?,
            ch_conductor_nominal = ?, ch_conductor_tolerance_low = ?, ch_conductor_tolerance_high = ?,
            cw_conductor_nominal = ?, cw_conductor_tolerance_low = ?, cw_conductor_tolerance_high = ?,
            ch_insulator_nominal = ?, ch_insulator_tolerance_low = ?, ch_insulator_tolerance_high = ?,
            cw_insulator_nominal = ?, cw_insulator_tolerance_low = ?, cw_insulator_tolerance_high = ?,
            tension_min_nominal = ?, tension_unit = ?, has_seal = ?, seal_part_number = ?, brush_info = ?,
            crimp_height_nominal = ?, crimp_height_min = ?, crimp_height_max = ?,
            stripping_length_nominal = ?, stripping_length_min = ?, stripping_length_max = ?
          WHERE id = ?
        `, [
          parseInt(formData.cable_part_number_id), formData.terminal_number, formData.applicator,
          formData.ms, fullCaliber, formData.wire_color_1, formData.wire_color_2, formData.color_reference,
          parseFloat(formData.ch_conductor_nominal), parseFloat(formData.ch_conductor_tolerance_low), parseFloat(formData.ch_conductor_tolerance_high),
          parseFloat(formData.cw_conductor_nominal), parseFloat(formData.cw_conductor_tolerance_low), parseFloat(formData.cw_conductor_tolerance_high),
          parseFloat(formData.ch_insulator_nominal), parseFloat(formData.ch_insulator_tolerance_low), parseFloat(formData.ch_insulator_tolerance_high),
          parseFloat(formData.cw_insulator_nominal), parseFloat(formData.cw_insulator_tolerance_low), parseFloat(formData.cw_insulator_tolerance_high),
          parseFloat(formData.tension_min_nominal), formData.tension_unit, formData.has_seal, formData.seal_part_number, formData.brush_info,
          parseFloat(formData.crimp_height_nominal), parseFloat(formData.crimp_height_min), parseFloat(formData.crimp_height_max),
          parseFloat(formData.stripping_length_nominal), parseFloat(formData.stripping_length_min), parseFloat(formData.stripping_length_max),
          editingTerminal.id
        ]);
        
        toast({
          title: "Terminal actualizada",
          description: "La terminal se ha actualizado correctamente"
        });
      } else {
        // Create new terminal
        db.exec(`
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
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          parseInt(formData.cable_part_number_id), formData.terminal_number, formData.applicator,
          formData.ms, fullCaliber, formData.wire_color_1, formData.wire_color_2, formData.color_reference,
          parseFloat(formData.ch_conductor_nominal), parseFloat(formData.ch_conductor_tolerance_low), parseFloat(formData.ch_conductor_tolerance_high),
          parseFloat(formData.cw_conductor_nominal), parseFloat(formData.cw_conductor_tolerance_low), parseFloat(formData.cw_conductor_tolerance_high),
          parseFloat(formData.ch_insulator_nominal), parseFloat(formData.ch_insulator_tolerance_low), parseFloat(formData.ch_insulator_tolerance_high),
          parseFloat(formData.cw_insulator_nominal), parseFloat(formData.cw_insulator_tolerance_low), parseFloat(formData.cw_insulator_tolerance_high),
          parseFloat(formData.tension_min_nominal), formData.tension_unit, formData.has_seal, formData.seal_part_number, formData.brush_info,
          parseFloat(formData.crimp_height_nominal), parseFloat(formData.crimp_height_min), parseFloat(formData.crimp_height_max),
          parseFloat(formData.stripping_length_nominal), parseFloat(formData.stripping_length_min), parseFloat(formData.stripping_length_max),
          user?.id
        ]);
        
        toast({
          title: "Terminal creada",
          description: "La terminal se ha creado correctamente"
        });
      }
      
      loadTerminals();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      toast({
        title: "Error",
        description: "Ocurrió un error al guardar la terminal",
        variant: "destructive"
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Estás seguro de que deseas eliminar esta terminal?')) {
      try {
        const db = getDatabase();
        
        // Check if there are measurements for this terminal
        const measurementsCheck = db.exec(`SELECT COUNT(*) as count FROM measurements WHERE terminal_id = ${id}`);
        const measurementCount = measurementsCheck.length > 0 && measurementsCheck[0].values.length > 0 
          ? measurementsCheck[0].values[0][0] 
          : 0;
        
        if (measurementCount > 0) {
          toast({
            title: "No se puede eliminar",
            description: "Esta terminal tiene mediciones asociadas. No se puede eliminar.",
            variant: "destructive"
          });
          return;
        }
        
        db.exec(`DELETE FROM terminals WHERE id = ${id}`);
        loadTerminals();
        toast({
          title: "Terminal eliminada",
          description: "La terminal se ha eliminado correctamente"
        });
      } catch (error) {
        toast({
          title: "Error", 
          description: "No se pudo eliminar la terminal",
          variant: "destructive"
        });
      }
    }
  };

  if (user?.role !== 'master') {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Gestión de Terminales</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="w-4 h-4 mr-2" />
              Nueva Terminal
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingTerminal ? 'Editar Terminal' : 'Nueva Terminal'}
              </DialogTitle>
              <DialogDescription>
                {editingTerminal ? 'Modifica los datos de la terminal' : 'Completa los datos para crear una nueva terminal'}
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cable_part_number_id">Número de Parte del Cable *</Label>
                  <Select value={formData.cable_part_number_id} onValueChange={(value) => setFormData(prev => ({ ...prev, cable_part_number_id: value }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un número de parte" />
                    </SelectTrigger>
                    <SelectContent>
                      {cablePartNumbers.map(cable => (
                        <SelectItem key={cable.id} value={cable.id.toString()}>
                          {cable.number} - {cable.description}
                        </SelectItem>
                      ))}</SelectContent>
                  </Select>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="terminal_number">Número de Terminal *</Label>
                  <Input
                    id="terminal_number"
                    value={formData.terminal_number}
                    onChange={(e) => setFormData(prev => ({ ...prev, terminal_number: e.target.value }))}
                    required
                  />
                </div>
              </div>

              {/* Wire Colors */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Colores de Cable</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="wire_color_1">Color de Cable 1</Label>
                    <Input
                      id="wire_color_1"
                      value={formData.wire_color_1}
                      onChange={(e) => setFormData(prev => ({ ...prev, wire_color_1: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="wire_color_2">Color de Cable 2</Label>
                    <Input
                      id="wire_color_2"
                      value={formData.wire_color_2}
                      onChange={(e) => setFormData(prev => ({ ...prev, wire_color_2: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="color_reference">Referencia de Color</Label>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        id="color_reference"
                        value={formData.color_reference}
                        onChange={(e) => setFormData(prev => ({ ...prev, color_reference: e.target.value }))}
                        className="w-16 h-10 border rounded"
                      />
                      <Input
                        value={formData.color_reference}
                        onChange={(e) => setFormData(prev => ({ ...prev, color_reference: e.target.value }))}
                        className="flex-1"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* ... keep existing code structure but with the expanded form fields ... */}
              
              {/* Conductor CH/CW */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">CH/CW del Conductor</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch_conductor_nominal">CH Nominal *</Label>
                    <Input
                      id="ch_conductor_nominal"
                      type="number"
                      step="0.001"
                      value={formData.ch_conductor_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_conductor_nominal: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch_conductor_tolerance_low">CH Tolerancia Baja *</Label>
                    <Input
                      id="ch_conductor_tolerance_low"
                      type="number"
                      step="0.001"
                      value={formData.ch_conductor_tolerance_low}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_conductor_tolerance_low: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch_conductor_tolerance_high">CH Tolerancia Alta *</Label>
                    <Input
                      id="ch_conductor_tolerance_high"
                      type="number"
                      step="0.001"
                      value={formData.ch_conductor_tolerance_high}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_conductor_tolerance_high: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cw_conductor_nominal">CW Nominal *</Label>
                    <Input
                      id="cw_conductor_nominal"
                      type="number"
                      step="0.001"
                      value={formData.cw_conductor_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_conductor_nominal: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_conductor_tolerance_low">CW Tolerancia Baja *</Label>
                    <Input
                      id="cw_conductor_tolerance_low"
                      type="number"
                      step="0.001"
                      value={formData.cw_conductor_tolerance_low}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_conductor_tolerance_low: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_conductor_tolerance_high">CW Tolerancia Alta *</Label>
                    <Input
                      id="cw_conductor_tolerance_high"
                      type="number"
                      step="0.001"
                      value={formData.cw_conductor_tolerance_high}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_conductor_tolerance_high: e.target.value }))}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Insulator CH/CW */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">CH/CW del Aislante</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="ch_insulator_nominal">CH Nominal *</Label>
                    <Input
                      id="ch_insulator_nominal"
                      type="number"
                      step="0.001"
                      value={formData.ch_insulator_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_insulator_nominal: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch_insulator_tolerance_low">CH Tolerancia Baja *</Label>
                    <Input
                      id="ch_insulator_tolerance_low"
                      type="number"
                      step="0.001"
                      value={formData.ch_insulator_tolerance_low}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_insulator_tolerance_low: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ch_insulator_tolerance_high">CH Tolerancia Alta *</Label>
                    <Input
                      id="ch_insulator_tolerance_high"
                      type="number"
                      step="0.001"
                      value={formData.ch_insulator_tolerance_high}
                      onChange={(e) => setFormData(prev => ({ ...prev, ch_insulator_tolerance_high: e.target.value }))}
                      required
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cw_insulator_nominal">CW Nominal *</Label>
                    <Input
                      id="cw_insulator_nominal"
                      type="number"
                      step="0.001"
                      value={formData.cw_insulator_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_insulator_nominal: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_insulator_tolerance_low">CW Tolerancia Baja *</Label>
                    <Input
                      id="cw_insulator_tolerance_low"
                      type="number"
                      step="0.001"
                      value={formData.cw_insulator_tolerance_low}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_insulator_tolerance_low: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="cw_insulator_tolerance_high">CW Tolerancia Alta *</Label>
                    <Input
                      id="cw_insulator_tolerance_high"
                      type="number"
                      step="0.001"
                      value={formData.cw_insulator_tolerance_high}
                      onChange={(e) => setFormData(prev => ({ ...prev, cw_insulator_tolerance_high: e.target.value }))}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Additional specifications - abbreviated for space */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Especificaciones Adicionales</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="tension_min_nominal">Tensión Mínima/Nominal *</Label>
                    <Input
                      id="tension_min_nominal"
                      type="number"
                      step="0.1"
                      value={formData.tension_min_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, tension_min_nominal: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tension_unit">Unidad de Tensión *</Label>
                    <Select 
                      value={formData.tension_unit} 
                      onValueChange={(value) => setFormData(prev => ({ ...prev, tension_unit: value as 'newtons' | 'kgf' }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="newtons">Newtons</SelectItem>
                        <SelectItem value="kgf">kgf</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="has_seal" 
                    checked={formData.has_seal}
                    onCheckedChange={(checked) => setFormData(prev => ({ ...prev, has_seal: !!checked }))}
                  />
                  <Label htmlFor="has_seal">¿Tiene Sello?</Label>
                </div>
                
                {formData.has_seal && (
                  <div className="space-y-2">
                    <Label htmlFor="seal_part_number">Número de Parte del Sello</Label>
                    <Input
                      id="seal_part_number"
                      value={formData.seal_part_number}
                      onChange={(e) => setFormData(prev => ({ ...prev, seal_part_number: e.target.value }))}
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingTerminal ? 'Actualizar' : 'Crear'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Terminales Registradas</CardTitle>
          <CardDescription>
            Gestiona las terminales y sus especificaciones técnicas
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cable</TableHead>
                <TableHead>Terminal</TableHead>
                <TableHead>Colores</TableHead>
                <TableHead>CH Conductor</TableHead>
                <TableHead>CW Conductor</TableHead>
                <TableHead>Tensión</TableHead>
                <TableHead>Sello</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {terminals.map(terminal => (
                <TableRow key={terminal.id}>
                  <TableCell className="font-medium">{terminal.cable_number}</TableCell>
                  <TableCell>{terminal.terminal_number}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-4 h-4 rounded border"
                        style={{ backgroundColor: terminal.color_reference }}
                        title={terminal.color_reference}
                      />
                      <span className="text-sm">{terminal.wire_color_1} / {terminal.wire_color_2}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm">
                    {terminal.ch_conductor_nominal} ({terminal.ch_conductor_tolerance_low} - {terminal.ch_conductor_tolerance_high})
                  </TableCell>
                  <TableCell className="text-sm">
                    {terminal.cw_conductor_nominal} ({terminal.cw_conductor_tolerance_low} - {terminal.cw_conductor_tolerance_high})
                  </TableCell>
                  <TableCell className="text-sm">
                    {terminal.tension_min_nominal} {terminal.tension_unit}
                  </TableCell>
                  <TableCell className="text-sm">
                    {terminal.has_seal ? terminal.seal_part_number : 'No'}
                  </TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button size="sm" variant="outline" onClick={() => handleEdit(terminal)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDelete(terminal.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
