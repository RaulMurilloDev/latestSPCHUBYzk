import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getDatabase, Standard } from '@/lib/database';
import { Plus, Edit, Trash2, FileText, Eye, Search } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
export default function Standards() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [standards, setStandards] = useState<Standard[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingStandard, setEditingStandard] = useState<Standard | null>(null);
  const [viewingStandard, setViewingStandard] = useState<Standard | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [formData, setFormData] = useState({
    // Basic info
    number: '',
    terminal_number: '',
    applicator: '',
    ms: '',
    caliber: '',
    caliber_unit: 'sq mm' as 'sq mm' | 'AWG',
    // Cable info
    cable_part_number: '',
    wire_color_1: '',
    wire_color_2: '',
    color_reference: '',
    color_reference_2: '',
    // Conductor CH/CW
    ch_conductor_nominal: '',
    ch_conductor_tolerance_low: '',
    ch_conductor_tolerance_high: '',
    cw_conductor_nominal: '',
    cw_conductor_tolerance_low: '',
    cw_conductor_tolerance_high: '',
    // Insulator CH/CW
    ch_insulator_nominal: '',
    ch_insulator_tolerance_low: '',
    ch_insulator_tolerance_high: '',
    cw_insulator_nominal: '',
    cw_insulator_tolerance_low: '',
    cw_insulator_tolerance_high: '',
    // Tension and seal
    tension_min_nominal: '',
    tension_unit: 'newtons' as 'newtons' | 'kgf',
    has_seal: false,
    seal_part_number: '',
      // Additional measurements
      brush_info_min: '',
      brush_info_max: '',
    crimp_height_nominal: '',
    crimp_height_min: '',
    crimp_height_max: '',
    stripping_length_nominal: '',
    stripping_length_min: '',
    stripping_length_max: '',
    // Dimension tolerances
    dimension_nominal: '',
    dimension_tolerance_low: '',
    dimension_tolerance_high: '',
    // Legacy fields
    ch_nominal: '',
    ch_tolerance_low: '',
    ch_tolerance_high: '',
    cw_nominal: '',
    cw_tolerance_low: '',
    cw_tolerance_high: '',
    pdf_file: null as File | null,
    additional_fields: ''
  });

  useEffect(() => {
    if (user?.role !== 'master' && user?.role !== 'supervisor') {
      return;
    }
    loadStandards();
  }, [user]);

  const loadStandards = () => {
    const db = getDatabase();
    const result = db.exec(`
      SELECT s.*, u.username as created_by_username
      FROM standards s
      LEFT JOIN users u ON s.created_by = u.id
      ORDER BY s.created_at DESC
    `);

    if (result.length > 0) {
      // Get column names from result to map by name instead of index
      const columns = result[0].columns;
      const standardsData = result[0].values.map(row => {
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
          created_by_username: rowObj.created_by_username as string,
        };
      }) as (Standard & { created_by_username: string })[];
      setStandards(standardsData);
    }
  };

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
      (standard.tension_min_nominal && standard.tension_min_nominal.toString().includes(search))
    );
  }, [standards, searchTerm]);

  const resetForm = () => {
    setFormData({
      // Basic info
      number: '',
      terminal_number: '',
      applicator: '',
      ms: '',
      caliber: '',
      caliber_unit: 'sq mm',
      // Cable info
      cable_part_number: '',
      wire_color_1: '',
      wire_color_2: 'none',
      color_reference: '',
      color_reference_2: '',
      // Conductor CH/CW
      ch_conductor_nominal: '',
      ch_conductor_tolerance_low: '',
      ch_conductor_tolerance_high: '',
      cw_conductor_nominal: '',
      cw_conductor_tolerance_low: '',
      cw_conductor_tolerance_high: '',
      // Insulator CH/CW
      ch_insulator_nominal: '',
      ch_insulator_tolerance_low: '',
      ch_insulator_tolerance_high: '',
      cw_insulator_nominal: '',
      cw_insulator_tolerance_low: '',
      cw_insulator_tolerance_high: '',
      // Tension and seal
      tension_min_nominal: '',
      tension_unit: 'newtons',
      has_seal: false,
      seal_part_number: '',
      // Additional measurements
      brush_info_min: '',
      brush_info_max: '',
      crimp_height_nominal: '',
      crimp_height_min: '',
      crimp_height_max: '',
      stripping_length_nominal: '',
      stripping_length_min: '',
      stripping_length_max: '',
      // Dimension tolerances
      dimension_nominal: '',
      dimension_tolerance_low: '',
      dimension_tolerance_high: '',
      // Legacy fields
      ch_nominal: '',
      ch_tolerance_low: '',
      ch_tolerance_high: '',
      cw_nominal: '',
      cw_tolerance_low: '',
      cw_tolerance_high: '',
      pdf_file: null,
      additional_fields: ''
    });
    setEditingStandard(null);
  };

  const handleEdit = (standard: Standard) => {
    setEditingStandard(standard);
    
    // Separar el calibre en número y unidad
    const caliberMatch = standard.caliber.match(/^(\d*\.?\d+)\s*(sq mm|AWG|mm²)?$/i);
    const caliberNumber = caliberMatch ? caliberMatch[1] : standard.caliber;
    const caliberUnit = caliberMatch && caliberMatch[2] 
      ? (caliberMatch[2].toLowerCase().includes('awg') ? 'AWG' : 'sq mm')
      : 'sq mm';
    
    // Extract additional fields if available
    const additionalFields = standard.additional_fields ? JSON.parse(standard.additional_fields) : {};
    
    setFormData({
      number: standard.number,
      terminal_number: standard.terminal_number,
      applicator: standard.applicator,
      ms: standard.ms,
      caliber: caliberNumber,
      caliber_unit: caliberUnit,
      // Cable info - extract from additional_fields if available
      cable_part_number: additionalFields.cable_part_number || '',
      wire_color_1: additionalFields.wire_color_1 || '',
      wire_color_2: additionalFields.wire_color_2 || 'none',
      color_reference: additionalFields.color_reference || '',
      color_reference_2: additionalFields.color_reference_2 || '',
      // Set conductor values equal to legacy values for backward compatibility
      ch_conductor_nominal: standard.ch_nominal.toString(),
      ch_conductor_tolerance_low: standard.ch_tolerance_low.toString(),
      ch_conductor_tolerance_high: standard.ch_tolerance_high.toString(),
      cw_conductor_nominal: standard.cw_nominal.toString(),
      cw_conductor_tolerance_low: standard.cw_tolerance_low.toString(),
      cw_conductor_tolerance_high: standard.cw_tolerance_high.toString(),
      // Set insulator values from additional_fields or default to conductor values
      ch_insulator_nominal: additionalFields.ch_insulator_nominal || standard.ch_nominal.toString(),
      ch_insulator_tolerance_low: additionalFields.ch_insulator_tolerance_low || standard.ch_tolerance_low.toString(),
      ch_insulator_tolerance_high: additionalFields.ch_insulator_tolerance_high || standard.ch_tolerance_high.toString(),
      cw_insulator_nominal: additionalFields.cw_insulator_nominal || standard.cw_nominal.toString(),
      cw_insulator_tolerance_low: additionalFields.cw_insulator_tolerance_low || standard.cw_tolerance_low.toString(),
      cw_insulator_tolerance_high: additionalFields.cw_insulator_tolerance_high || standard.cw_tolerance_high.toString(),
      // Other fields
      tension_min_nominal: standard.tension_min_nominal.toString(),
      tension_unit: standard.tension_unit,
      has_seal: additionalFields.has_seal || false,
      seal_part_number: additionalFields.seal_part_number || '',
      brush_info_min: additionalFields.brush_info_min || '',
      brush_info_max: additionalFields.brush_info_max || '',
      crimp_height_nominal: additionalFields.crimp_height_nominal || '',
      crimp_height_min: additionalFields.crimp_height_min || '',
      crimp_height_max: additionalFields.crimp_height_max || '',
      stripping_length_nominal: additionalFields.stripping_length_nominal || '',
      stripping_length_min: additionalFields.stripping_length_min || '',
      stripping_length_max: additionalFields.stripping_length_max || '',
      // Dimension tolerances
      dimension_nominal: standard.dimension_nominal?.toString() || '',
      dimension_tolerance_low: standard.dimension_tolerance_low?.toString() || '',
      dimension_tolerance_high: standard.dimension_tolerance_high?.toString() || '',
      // Legacy values
      ch_nominal: standard.ch_nominal.toString(),
      ch_tolerance_low: standard.ch_tolerance_low.toString(),
      ch_tolerance_high: standard.ch_tolerance_high.toString(),
      cw_nominal: standard.cw_nominal.toString(),
      cw_tolerance_low: standard.cw_tolerance_low.toString(),
      cw_tolerance_high: standard.cw_tolerance_high.toString(),
      pdf_file: null,
      additional_fields: standard.additional_fields || ''
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const db = getDatabase();
      const fullCaliber = `${formData.caliber} ${formData.caliber_unit}`;
      
      // Convert "none" values to empty strings for storage
      const wire_color_2 = formData.wire_color_2 === 'none' ? '' : formData.wire_color_2;
      
      if (editingStandard) {
        // Update existing standard - Use conductor values from form and store additional fields
        const updatedAdditionalFields = JSON.stringify({
          cable_part_number: formData.cable_part_number,
          wire_color_1: formData.wire_color_1,
          wire_color_2: formData.wire_color_2 === 'none' ? '' : formData.wire_color_2,
          color_reference: formData.color_reference,
          color_reference_2: formData.color_reference_2,
          // Insulator measurements
          ch_insulator_nominal: formData.ch_insulator_nominal,
          ch_insulator_tolerance_low: formData.ch_insulator_tolerance_low,
          ch_insulator_tolerance_high: formData.ch_insulator_tolerance_high,
          cw_insulator_nominal: formData.cw_insulator_nominal,
          cw_insulator_tolerance_low: formData.cw_insulator_tolerance_low,
          cw_insulator_tolerance_high: formData.cw_insulator_tolerance_high,
          // Seal info
          has_seal: formData.has_seal,
          seal_part_number: formData.seal_part_number,
          // Additional measurements
          brush_info_min: formData.brush_info_min,
          brush_info_max: formData.brush_info_max,
          crimp_height_nominal: formData.crimp_height_nominal,
          crimp_height_min: formData.crimp_height_min,
          crimp_height_max: formData.crimp_height_max,
          stripping_length_nominal: formData.stripping_length_nominal,
          stripping_length_min: formData.stripping_length_min,
          stripping_length_max: formData.stripping_length_max
        });
        
        db.exec(`
          UPDATE standards SET
            number = ?, terminal_number = ?, applicator = ?, ms = ?, caliber = ?,
            ch_nominal = ?, ch_tolerance_low = ?, ch_tolerance_high = ?,
            cw_nominal = ?, cw_tolerance_low = ?, cw_tolerance_high = ?,
            tension_min_nominal = ?, tension_unit = ?,
            dimension_nominal = ?, dimension_tolerance_low = ?, dimension_tolerance_high = ?,
            additional_fields = ?
          WHERE id = ?
        `, [
          formData.number, formData.terminal_number, formData.applicator,
          formData.ms, fullCaliber, parseFloat(formData.ch_conductor_nominal),
          parseFloat(formData.ch_conductor_tolerance_low), parseFloat(formData.ch_conductor_tolerance_high),
          parseFloat(formData.cw_conductor_nominal), parseFloat(formData.cw_conductor_tolerance_low),
          parseFloat(formData.cw_conductor_tolerance_high), parseFloat(formData.tension_min_nominal),
          formData.tension_unit,
          formData.dimension_nominal ? parseFloat(formData.dimension_nominal) : null,
          formData.dimension_tolerance_low ? parseFloat(formData.dimension_tolerance_low) : null,
          formData.dimension_tolerance_high ? parseFloat(formData.dimension_tolerance_high) : null,
          updatedAdditionalFields, editingStandard.id
        ]);
        
        // Save database after UPDATE
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        toast({
          title: "Estándar actualizado",
          description: "El estándar se ha actualizado correctamente"
        });
      } else {
        // Create new standard - Use conductor values from form and store additional fields
        const newAdditionalFields = JSON.stringify({
          cable_part_number: formData.cable_part_number,
          wire_color_1: formData.wire_color_1,
          wire_color_2: formData.wire_color_2 === 'none' ? '' : formData.wire_color_2,
          color_reference: formData.color_reference,
          color_reference_2: formData.color_reference_2,
          // Insulator measurements
          ch_insulator_nominal: formData.ch_insulator_nominal,
          ch_insulator_tolerance_low: formData.ch_insulator_tolerance_low,
          ch_insulator_tolerance_high: formData.ch_insulator_tolerance_high,
          cw_insulator_nominal: formData.cw_insulator_nominal,
          cw_insulator_tolerance_low: formData.cw_insulator_tolerance_low,
          cw_insulator_tolerance_high: formData.cw_insulator_tolerance_high,
          // Seal info
          has_seal: formData.has_seal,
          seal_part_number: formData.seal_part_number,
          // Additional measurements
          brush_info_min: formData.brush_info_min,
          brush_info_max: formData.brush_info_max,
          crimp_height_nominal: formData.crimp_height_nominal,
          crimp_height_min: formData.crimp_height_min,
          crimp_height_max: formData.crimp_height_max,
          stripping_length_nominal: formData.stripping_length_nominal,
          stripping_length_min: formData.stripping_length_min,
          stripping_length_max: formData.stripping_length_max
        });
        
        db.exec(`
          INSERT INTO standards (
            number, terminal_number, applicator, ms, caliber,
            ch_nominal, ch_tolerance_low, ch_tolerance_high,
            cw_nominal, cw_tolerance_low, cw_tolerance_high,
            tension_min_nominal, tension_unit,
            dimension_nominal, dimension_tolerance_low, dimension_tolerance_high,
            additional_fields, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          formData.number, formData.terminal_number, formData.applicator,
          formData.ms, fullCaliber, parseFloat(formData.ch_conductor_nominal),
          parseFloat(formData.ch_conductor_tolerance_low), parseFloat(formData.ch_conductor_tolerance_high),
          parseFloat(formData.cw_conductor_nominal), parseFloat(formData.cw_conductor_tolerance_low),
          parseFloat(formData.cw_conductor_tolerance_high), parseFloat(formData.tension_min_nominal),
          formData.tension_unit,
          formData.dimension_nominal ? parseFloat(formData.dimension_nominal) : null,
          formData.dimension_tolerance_low ? parseFloat(formData.dimension_tolerance_low) : null,
          formData.dimension_tolerance_high ? parseFloat(formData.dimension_tolerance_high) : null,
          newAdditionalFields, user?.id
        ]);
        
        // Save database after INSERT
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        toast({
          title: "Estándar creado",
          description: "El estándar se ha creado correctamente"
        });
      }
      
      loadStandards();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      toast({
        title: "Error",
        description: "Ocurrió un error al guardar el estándar",
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('¿Estás seguro de que deseas eliminar este estándar?')) {
      try {
        const db = getDatabase();
        
        // First check if there are any legacy measurements for this standard
        const legacyMeasurementsCheck = db.exec('SELECT COUNT(*) as count FROM legacy_measurements WHERE standard_id = ?', [id]);
        const legacyMeasurementCount = legacyMeasurementsCheck.length > 0 && legacyMeasurementsCheck[0].values.length > 0 
          ? legacyMeasurementsCheck[0].values[0][0] 
          : 0;
        
        if (legacyMeasurementCount > 0) {
          toast({
            title: "No se puede eliminar",
            description: "Este estándar tiene mediciones asociadas. No se puede eliminar.",
            variant: "destructive"
          });
          return;
        }
        
        // If no measurements, proceed with deletion using parameterized query
        db.exec('DELETE FROM standards WHERE id = ?', [id]);
        
        // Save database after DELETE
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        // Reload standards after successful deletion
        loadStandards();
        
        toast({
          title: "Estándar eliminado",
          description: "El estándar se ha eliminado correctamente"
        });
      } catch (error) {
        console.error('Error deleting standard:', error);
        toast({
          title: "Error", 
          description: "No se pudo eliminar el estándar",
          variant: "destructive"
        });
      }
    }
  };

  if (user?.role !== 'master' && user?.role !== 'supervisor') {
    return null;
  }

  const canEdit = user?.role === 'master';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Gestión de Estándares</h1>
        {canEdit && (
          <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={resetForm}>
                <Plus className="w-4 h-4 mr-2" />
                Nuevo Estándar
              </Button>
            </DialogTrigger>
          <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingStandard ? 'Editar Estándar' : 'Nuevo Estándar'}
              </DialogTitle>
              <DialogDescription>
                {editingStandard ? 'Modifica los datos del estándar' : 'Completa los datos para crear un nuevo estándar'}
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="number">Número de Estándar *</Label>
                  <Input
                    id="number"
                    value={formData.number}
                    onChange={(e) => setFormData(prev => ({ ...prev, number: e.target.value }))}
                    required
                  />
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

                <div className="space-y-2">
                  <Label htmlFor="applicator">Aplicador *</Label>
                  <Input
                    id="applicator"
                    value={formData.applicator}
                    onChange={(e) => setFormData(prev => ({ ...prev, applicator: e.target.value }))}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="ms">MS *</Label>
                  <Input
                    id="ms"
                    value={formData.ms}
                    onChange={(e) => setFormData(prev => ({ ...prev, ms: e.target.value }))}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="caliber">Calibre *</Label>
                  <div className="flex space-x-2">
                    <div className="flex-1">
                      <Input
                        id="caliber"
                        type="number"
                        step="0.01"
                        placeholder="Ej: 1.5, 0.35, 16"
                        value={formData.caliber}
                        onChange={(e) => setFormData(prev => ({ ...prev, caliber: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="w-24">
                      <Select 
                        value={formData.caliber_unit} 
                        onValueChange={(value) => setFormData(prev => ({ ...prev, caliber_unit: value as 'sq mm' | 'AWG' }))}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-background border shadow-md z-50">
                          <SelectItem value="sq mm">mm²</SelectItem>
                          <SelectItem value="AWG">AWG</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Ingresa el valor numérico y selecciona la unidad (mm² es predeterminado)
                  </p>
                </div>

                {/* Empty space - Tension unit moved next to tension field */}
                <div></div>
              </div>

              {/* Cable Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Información del Cable</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="cable_part_number">Número de Parte del Cable</Label>
                    <Input
                      id="cable_part_number"
                      value={formData.cable_part_number}
                      onChange={(e) => setFormData(prev => ({ ...prev, cable_part_number: e.target.value }))}
                      placeholder="Ej: CABLE-001"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="wire_color_1">Color Cable 1</Label>
                    <Input
                      id="wire_color_1"
                      value={formData.wire_color_1}
                      onChange={(e) => setFormData(prev => ({ ...prev, wire_color_1: e.target.value }))}
                      placeholder="Ej: G/Y, R/B"
                      className="w-20"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="wire_color_2">Color Cable 2</Label>
                    <Input
                      id="wire_color_2"
                      value={formData.wire_color_2 === 'none' ? '' : formData.wire_color_2}
                      onChange={(e) => setFormData(prev => ({ ...prev, wire_color_2: e.target.value || 'none' }))}
                      placeholder="Ej: G/O, B/W"
                      className="w-20"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <Label>Referencia de Color</Label>
                    <div className="flex space-x-4">
                      <div className="space-y-2">
                        <Label htmlFor="color_reference_1">Color 1</Label>
                        <Input
                          id="color_reference_1"
                          type="color"
                          value={formData.color_reference || '#000000'}
                          onChange={(e) => setFormData(prev => ({ ...prev, color_reference: e.target.value }))}
                          className="h-12 w-20"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="color_reference_2">Color 2</Label>
                        <Input
                          id="color_reference_2"
                          type="color"
                          value={formData.color_reference_2 || '#FFFF00'}
                          onChange={(e) => setFormData(prev => ({ ...prev, color_reference_2: e.target.value }))}
                          className="h-12 w-20"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Conductor Measurements */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Mediciones del Conductor</h3>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-medium">Altura de Crimpado (CH) - Conductor</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="ch_conductor_nominal">Nominal *</Label>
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
                        <Label htmlFor="ch_conductor_tolerance_low">Tolerancia Baja *</Label>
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
                        <Label htmlFor="ch_conductor_tolerance_high">Tolerancia Alta *</Label>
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
                  </div>
                  
                  <div className="space-y-4">
                    <h4 className="font-medium">Ancho de Crimpado (CW) - Conductor</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="cw_conductor_nominal">Nominal *</Label>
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
                        <Label htmlFor="cw_conductor_tolerance_low">Tolerancia Baja *</Label>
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
                        <Label htmlFor="cw_conductor_tolerance_high">Tolerancia Alta *</Label>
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
                </div>
              </div>

              {/* Insulator Measurements */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Mediciones del Aislante</h3>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-medium">Altura de Crimpado (CH) - Aislante</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="ch_insulator_nominal">Nominal *</Label>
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
                        <Label htmlFor="ch_insulator_tolerance_low">Tolerancia Baja *</Label>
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
                        <Label htmlFor="ch_insulator_tolerance_high">Tolerancia Alta *</Label>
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
                  </div>
                  
                  <div className="space-y-4">
                    <h4 className="font-medium">Ancho de Crimpado (CW) - Aislante</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="cw_insulator_nominal">Nominal *</Label>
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
                        <Label htmlFor="cw_insulator_tolerance_low">Tolerancia Baja *</Label>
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
                        <Label htmlFor="cw_insulator_tolerance_high">Tolerancia Alta *</Label>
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
                </div>
              </div>

              {/* Seal Information */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Información del Sello</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="has_seal"
                      checked={formData.has_seal}
                      onChange={(e) => setFormData(prev => ({ ...prev, has_seal: e.target.checked }))}
                      className="rounded"
                    />
                    <Label htmlFor="has_seal">Terminal tiene sello</Label>
                  </div>
                  {formData.has_seal && (
                    <div className="space-y-2">
                      <Label htmlFor="seal_part_number">Número de Parte del Sello</Label>
                      <Input
                        id="seal_part_number"
                        value={formData.seal_part_number}
                        onChange={(e) => setFormData(prev => ({ ...prev, seal_part_number: e.target.value }))}
                        placeholder="Ej: SEAL-001"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Additional Measurements */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Mediciones Adicionales</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="brush_info_min">Información de Escobilla - Mínima</Label>
                    <Input
                      id="brush_info_min"
                      type="number"
                      step="0.01"
                      value={formData.brush_info_min}
                      onChange={(e) => setFormData(prev => ({ ...prev, brush_info_min: e.target.value }))}
                      placeholder="Valor mínimo"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="brush_info_max">Información de Escobilla - Máxima</Label>
                    <Input
                      id="brush_info_max"
                      type="number"
                      step="0.01"
                      value={formData.brush_info_max}
                      onChange={(e) => setFormData(prev => ({ ...prev, brush_info_max: e.target.value }))}
                      placeholder="Valor máximo"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tension_min_nominal">Tensión Mínima/Nominal *</Label>
                    <div className="flex space-x-2">
                      <div className="flex-1">
                        <Input
                          id="tension_min_nominal"
                          type="number"
                          step="0.1"
                          value={formData.tension_min_nominal}
                          onChange={(e) => setFormData(prev => ({ ...prev, tension_min_nominal: e.target.value }))}
                          required
                        />
                      </div>
                      <div className="w-24">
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
                  </div>
                </div>
                
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="crimp_height_nominal">Altura de Campana - Nominal</Label>
                    <Input
                      id="crimp_height_nominal"
                      type="number"
                      step="0.01"
                      value={formData.crimp_height_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, crimp_height_nominal: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="crimp_height_min">Altura de Campana - Mínima</Label>
                    <Input
                      id="crimp_height_min"
                      type="number"
                      step="0.01"
                      value={formData.crimp_height_min}
                      onChange={(e) => setFormData(prev => ({ ...prev, crimp_height_min: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="crimp_height_max">Altura de Campana - Máxima</Label>
                    <Input
                      id="crimp_height_max"
                      type="number"
                      step="0.01"
                      value={formData.crimp_height_max}
                      onChange={(e) => setFormData(prev => ({ ...prev, crimp_height_max: e.target.value }))}
                    />
                  </div>
                </div>
                
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="stripping_length_nominal">Desforre - Nominal</Label>
                    <Input
                      id="stripping_length_nominal"
                      type="number"
                      step="0.1"
                      value={formData.stripping_length_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, stripping_length_nominal: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stripping_length_min">Desforre - Mínimo</Label>
                    <Input
                      id="stripping_length_min"
                      type="number"
                      step="0.1"
                      value={formData.stripping_length_min}
                      onChange={(e) => setFormData(prev => ({ ...prev, stripping_length_min: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="stripping_length_max">Desforre - Máximo</Label>
                    <Input
                      id="stripping_length_max"
                      type="number"
                      step="0.1"
                      value={formData.stripping_length_max}
                      onChange={(e) => setFormData(prev => ({ ...prev, stripping_length_max: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              {/* Dimension Tolerances */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Dimensión (Validación)</h3>
                <p className="text-sm text-muted-foreground">
                  Tolerancias para validación de dimensión durante la medición
                </p>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="dimension_nominal">Nominal</Label>
                    <Input
                      id="dimension_nominal"
                      type="number"
                      step="0.001"
                      value={formData.dimension_nominal}
                      onChange={(e) => setFormData(prev => ({ ...prev, dimension_nominal: e.target.value }))}
                      placeholder="Ej: 1.500"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dimension_tolerance_low">Tolerancia Baja</Label>
                    <Input
                      id="dimension_tolerance_low"
                      type="number"
                      step="0.001"
                      value={formData.dimension_tolerance_low}
                      onChange={(e) => setFormData(prev => ({ ...prev, dimension_tolerance_low: e.target.value }))}
                      placeholder="Ej: 1.400"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dimension_tolerance_high">Tolerancia Alta</Label>
                    <Input
                      id="dimension_tolerance_high"
                      type="number"
                      step="0.001"
                      value={formData.dimension_tolerance_high}
                      onChange={(e) => setFormData(prev => ({ ...prev, dimension_tolerance_high: e.target.value }))}
                      placeholder="Ej: 1.600"
                    />
                  </div>
                </div>
              </div>

              {/* Legacy CH/CW (for backward compatibility) */}
              <div className="space-y-4">
                <h3 className="text-lg font-semibold">Mediciones Legadas (Compatibilidad)</h3>
                <div className="grid grid-cols-2 gap-6">
                  <div className="space-y-4">
                    <h4 className="font-medium">Altura de Crimpado (CH) - Legacy</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="ch_nominal">Nominal</Label>
                        <Input
                          id="ch_nominal"
                          type="number"
                          step="0.001"
                          value={formData.ch_nominal}
                          onChange={(e) => setFormData(prev => ({ ...prev, ch_nominal: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ch_tolerance_low">Tolerancia Baja</Label>
                        <Input
                          id="ch_tolerance_low"
                          type="number"
                          step="0.001"
                          value={formData.ch_tolerance_low}
                          onChange={(e) => setFormData(prev => ({ ...prev, ch_tolerance_low: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="ch_tolerance_high">Tolerancia Alta</Label>
                        <Input
                          id="ch_tolerance_high"
                          type="number"
                          step="0.001"
                          value={formData.ch_tolerance_high}
                          onChange={(e) => setFormData(prev => ({ ...prev, ch_tolerance_high: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="font-medium">Ancho de Crimpado (CW) - Legacy</h4>
                    <div className="grid grid-cols-3 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="cw_nominal">Nominal</Label>
                        <Input
                          id="cw_nominal"
                          type="number"
                          step="0.001"
                          value={formData.cw_nominal}
                          onChange={(e) => setFormData(prev => ({ ...prev, cw_nominal: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="cw_tolerance_low">Tolerancia Baja</Label>
                        <Input
                          id="cw_tolerance_low"
                          type="number"
                          step="0.001"
                          value={formData.cw_tolerance_low}
                          onChange={(e) => setFormData(prev => ({ ...prev, cw_tolerance_low: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="cw_tolerance_high">Tolerancia Alta</Label>
                        <Input
                          id="cw_tolerance_high"
                          type="number"
                          step="0.001"
                          value={formData.cw_tolerance_high}
                          onChange={(e) => setFormData(prev => ({ ...prev, cw_tolerance_high: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="pdf_file">Archivo PDF del Estándar</Label>
                <Input
                  id="pdf_file"
                  type="file"
                  accept=".pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setFormData(prev => ({ ...prev, pdf_file: file }));
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Subir documento PDF con especificaciones del estándar (opcional)
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="additional_fields">Campos Adicionales</Label>
                <Input
                  id="additional_fields"
                  value={formData.additional_fields}
                  onChange={(e) => setFormData(prev => ({ ...prev, additional_fields: e.target.value }))}
                  placeholder="Información adicional opcional"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingStandard ? 'Actualizar' : 'Crear'} Estándar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        )}
      </div>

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

      <Card>
        <CardHeader>
          <CardTitle>Estándares Registrados</CardTitle>
          <CardDescription>
            Lista de todos los estándares de crimpado configurados
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número</TableHead>
                <TableHead>Terminal</TableHead>
                <TableHead>Aplicador</TableHead>
                <TableHead>Calibre</TableHead>
                <TableHead>CH Nominal</TableHead>
                <TableHead>CW Nominal</TableHead>
                <TableHead>Tensión</TableHead>
                <TableHead>PDF</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredStandards.map((standard) => (
                <TableRow key={standard.id}>
                  <TableCell className="font-medium">{standard.number}</TableCell>
                  <TableCell>{standard.terminal_number}</TableCell>
                  <TableCell>{standard.applicator}</TableCell>
                  <TableCell>{standard.caliber}</TableCell>
                  <TableCell>
                    {standard.ch_nominal} 
                    <span className="text-muted-foreground text-xs ml-1">
                      ({standard.ch_tolerance_low} - {standard.ch_tolerance_high})
                    </span>
                  </TableCell>
                  <TableCell>
                    {standard.cw_nominal}
                    <span className="text-muted-foreground text-xs ml-1">
                      ({standard.cw_tolerance_low} - {standard.cw_tolerance_high})
                    </span>
                  </TableCell>
                  <TableCell>
                    {standard.tension_min_nominal} {standard.tension_unit}
                  </TableCell>
                  <TableCell>
                    {standard.pdf_path ? (
                      <Button
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          toast({
                            title: "PDF del Estándar",
                            description: `Archivo: ${standard.pdf_path.split('/').pop() || 'documento.pdf'}`,
                          });
                        }}
                      >
                        <FileText className="w-4 h-4" />
                      </Button>
                    ) : (
                      <span className="text-muted-foreground">-</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setViewingStandard(standard);
                          setIsViewDialogOpen(true);
                        }}
                        title="Ver detalles completos"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                      {canEdit && (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleEdit(standard)}
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleDelete(standard.id)}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* View Details Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalles del Estándar</DialogTitle>
            <DialogDescription>
              Información completa del estándar {viewingStandard?.number}
            </DialogDescription>
          </DialogHeader>
          
          {viewingStandard && (() => {
            const additionalFields = viewingStandard.additional_fields 
              ? JSON.parse(viewingStandard.additional_fields) 
              : {};
            
            return (
              <div className="space-y-6">
                {/* Información Básica */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información Básica</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Número de Estándar</Label>
                      <p className="font-medium">{viewingStandard.number}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Número de Terminal</Label>
                      <p className="font-medium">{viewingStandard.terminal_number}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Aplicador</Label>
                      <p className="font-medium">{viewingStandard.applicator}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">MS</Label>
                      <p className="font-medium">{viewingStandard.ms}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Calibre</Label>
                      <p className="font-medium">{viewingStandard.caliber}</p>
                    </div>
                  </div>
                </div>

                {/* Información del Cable */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información del Cable</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Número de Parte del Cable</Label>
                      <p className="font-medium">{additionalFields.cable_part_number || '(No configurado)'}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Color de Cable 1</Label>
                      <p className="font-medium">{additionalFields.wire_color_1 || '(No configurado)'}</p>
                    </div>
                    {additionalFields.wire_color_2 && (
                      <div>
                        <Label className="text-muted-foreground">Color de Cable 2</Label>
                        <p className="font-medium">{additionalFields.wire_color_2}</p>
                      </div>
                    )}
                    {additionalFields.color_reference && (
                      <div>
                        <Label className="text-muted-foreground">Referencia de Color 1</Label>
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block w-8 h-8 rounded border-2 border-border shadow-sm"
                            style={{ backgroundColor: additionalFields.color_reference }}
                          />
                          <p className="font-medium">{additionalFields.color_reference}</p>
                        </div>
                      </div>
                    )}
                    {additionalFields.color_reference_2 && (
                      <div>
                        <Label className="text-muted-foreground">Referencia de Color 2</Label>
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block w-8 h-8 rounded border-2 border-border shadow-sm"
                            style={{ backgroundColor: additionalFields.color_reference_2 }}
                          />
                          <p className="font-medium">{additionalFields.color_reference_2}</p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Mediciones CH/CW */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Mediciones de Crimpado - Conductor</h3>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-medium mb-2">Altura de Crimpado (CH)</h4>
                      <div className="space-y-2">
                        <div>
                          <Label className="text-muted-foreground text-xs">Nominal</Label>
                          <p className="font-medium">{viewingStandard.ch_nominal} mm</p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground text-xs">Tolerancia</Label>
                          <p className="font-medium">
                            {viewingStandard.ch_tolerance_low} - {viewingStandard.ch_tolerance_high} mm
                          </p>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">Ancho de Crimpado (CW)</h4>
                      <div className="space-y-2">
                        <div>
                          <Label className="text-muted-foreground text-xs">Nominal</Label>
                          <p className="font-medium">{viewingStandard.cw_nominal} mm</p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground text-xs">Tolerancia</Label>
                          <p className="font-medium">
                            {viewingStandard.cw_tolerance_low} - {viewingStandard.cw_tolerance_high} mm
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Mediciones del Aislante - desde additional_fields */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Mediciones de Crimpado - Aislante</h3>
                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <h4 className="font-medium mb-2">Altura de Crimpado (CH)</h4>
                      <div className="space-y-2">
                        <div>
                          <Label className="text-muted-foreground text-xs">Nominal</Label>
                          <p className="font-medium">
                            {additionalFields.ch_insulator_nominal ? `${additionalFields.ch_insulator_nominal} mm` : '(No configurado)'}
                          </p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground text-xs">Tolerancia</Label>
                          <p className="font-medium">
                            {(additionalFields.ch_insulator_tolerance_low && additionalFields.ch_insulator_tolerance_high)
                              ? `${additionalFields.ch_insulator_tolerance_low} - ${additionalFields.ch_insulator_tolerance_high} mm`
                              : '(No configurado)'}
                          </p>
                        </div>
                      </div>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">Ancho de Crimpado (CW)</h4>
                      <div className="space-y-2">
                        <div>
                          <Label className="text-muted-foreground text-xs">Nominal</Label>
                          <p className="font-medium">
                            {additionalFields.cw_insulator_nominal ? `${additionalFields.cw_insulator_nominal} mm` : '(No configurado)'}
                          </p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground text-xs">Tolerancia</Label>
                          <p className="font-medium">
                            {(additionalFields.cw_insulator_tolerance_low && additionalFields.cw_insulator_tolerance_high)
                              ? `${additionalFields.cw_insulator_tolerance_low} - ${additionalFields.cw_insulator_tolerance_high} mm`
                              : '(No configurado)'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tensión */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Tensión</h3>
                  <div>
                    <Label className="text-muted-foreground">Tensión Mínima</Label>
                    <p className="font-medium">
                      {viewingStandard.tension_min_nominal} {viewingStandard.tension_unit}
                    </p>
                  </div>
                </div>

                {/* Información del Sello */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información del Sello</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Tiene Sello</Label>
                      <p className="font-medium">{additionalFields.has_seal ? 'Sí' : 'No'}</p>
                    </div>
                    {additionalFields.has_seal && additionalFields.seal_part_number && (
                      <div>
                        <Label className="text-muted-foreground">Número de Parte del Sello</Label>
                        <p className="font-medium">{additionalFields.seal_part_number}</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Información de Escobilla */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información de Escobilla</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Mínimo</Label>
                      <p className="font-medium">{additionalFields.brush_info_min || '(No configurado)'}</p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Máximo</Label>
                      <p className="font-medium">{additionalFields.brush_info_max || '(No configurado)'}</p>
                    </div>
                  </div>
                </div>

                {/* Altura de Campana */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Altura de Campana</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Nominal</Label>
                      <p className="font-medium">
                        {additionalFields.crimp_height_nominal ? `${additionalFields.crimp_height_nominal} mm` : '(No configurado)'}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Mínimo</Label>
                      <p className="font-medium">
                        {additionalFields.crimp_height_min ? `${additionalFields.crimp_height_min} mm` : '(No configurado)'}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Máximo</Label>
                      <p className="font-medium">
                        {additionalFields.crimp_height_max ? `${additionalFields.crimp_height_max} mm` : '(No configurado)'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Desforre */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Desforre</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Nominal</Label>
                      <p className="font-medium">
                        {additionalFields.stripping_length_nominal ? `${additionalFields.stripping_length_nominal} mm` : '(No configurado)'}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Mínimo</Label>
                      <p className="font-medium">
                        {additionalFields.stripping_length_min ? `${additionalFields.stripping_length_min} mm` : '(No configurado)'}
                      </p>
                    </div>
                    <div>
                      <Label className="text-muted-foreground">Máximo</Label>
                      <p className="font-medium">
                        {additionalFields.stripping_length_max ? `${additionalFields.stripping_length_max} mm` : '(No configurado)'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* PDF */}
                {viewingStandard.pdf_path && typeof viewingStandard.pdf_path === 'string' && (
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold border-b pb-2">Documentación</h3>
                    <div>
                      <Label className="text-muted-foreground">Archivo PDF</Label>
                      <p className="font-medium">{viewingStandard.pdf_path.split('/').pop()}</p>
                    </div>
                  </div>
                )}

                {/* Campos Adicionales */}
                {viewingStandard.additional_fields && (
                  <div className="space-y-3">
                    <h3 className="text-lg font-semibold border-b pb-2">Información Adicional</h3>
                    <div className="p-3 bg-muted rounded-md">
                      <pre className="text-sm whitespace-pre-wrap">
                        {JSON.stringify(additionalFields, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}

                {/* Metadata */}
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información del Sistema</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Fecha de Creación</Label>
                      <p className="font-medium">
                        {new Date(viewingStandard.created_at).toLocaleString('es-MX')}
                      </p>
                    </div>
                    {(viewingStandard as any).created_by_username && (
                      <div>
                        <Label className="text-muted-foreground">Creado Por</Label>
                        <p className="font-medium">{(viewingStandard as any).created_by_username}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
          
          <div className="flex justify-end pt-4">
            <Button onClick={() => setIsViewDialogOpen(false)}>
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}