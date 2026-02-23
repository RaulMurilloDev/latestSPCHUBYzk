import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { CalendarIcon, Eye, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { getDatabase, deleteLegacyMeasurement } from '@/lib/database';
import { usePermissions } from '@/hooks/usePermissions';
import { toast } from 'sonner';

interface MeasurementRecord {
  id: number;
  terminal_id: number;
  sample_number: number;
  ch_conductor_value?: number;
  cw_conductor_value?: number;
  ch_insulator_value?: number;
  cw_insulator_value?: number;
  tension_value: number;
  has_seal?: boolean;
  seal_part_number?: string;
  wire_color?: string;
  ms_validation?: boolean;
  caliber_info?: string;
  caliber_value?: string;
  crimp_height_validation?: boolean;
  spring_gauge_validation?: boolean;
  brush_info?: string;
  stripping_validation?: boolean;
  status: string;
  measured_at: string;
  measured_by: number;
  standard_name: string;
  part_number?: string;
  // Legacy fields
  ch_value?: number;
  cw_value?: number;
  bell_height?: number;
  stripping_length?: number;
  measurement_number?: number;
  // Dimension and spring gauge fields
  dimension_value?: number;
  dimension_status?: string;
  spring_gauge_ok?: boolean | number;
}

export function Registros() {
  const [selectedDate, setSelectedDate] = useState<string>(
    format(new Date(), 'yyyy-MM-dd')
  );
  const [records, setRecords] = useState<MeasurementRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewingRecord, setViewingRecord] = useState<MeasurementRecord | null>(null);
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [recordToDelete, setRecordToDelete] = useState<MeasurementRecord | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  
  const { canDeleteAnyData } = usePermissions();

  const loadRecords = async (date: string) => {
    setLoading(true);
    console.log('🔍 Searching for records on date:', date);
    
    try {
      const db = await getDatabase();
      
      // Query legacy_measurements table
      const legacyQuery = `
        SELECT 
          lm.*,
          s.number as standard_name,
          s.terminal_number as part_number,
          s.caliber as caliber_info,
          s.additional_fields
        FROM legacy_measurements lm
        JOIN standards s ON lm.standard_id = s.id
        WHERE DATE(lm.measured_at) = ?
        ORDER BY lm.measured_at DESC
      `;
      
      const result = db.exec(legacyQuery, [date]);
      console.log('🎯 Query result for date', date, ':', result);
      
      if (result.length > 0) {
        const rows = result[0].values;
        const columns = result[0].columns;
        
        const measurementRecords: MeasurementRecord[] = rows.map(row => {
          const record: any = {};
          columns.forEach((col, index) => {
            record[col] = row[index];
          });
          
          // Map legacy fields to standard interface
          record.ch_conductor_value = record.ch_value;
          record.cw_conductor_value = record.cw_value;
          record.terminal_id = record.standard_id;
          record.sample_number = record.measurement_number || 1;
          
          return record as MeasurementRecord;
        });
        
        console.log('✅ Found', measurementRecords.length, 'records');
        setRecords(measurementRecords);
      } else {
        console.log('❌ No records found for date:', date);
        setRecords([]);
      }
    } catch (error) {
      console.error('💥 Error loading records:', error);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRecords(selectedDate);
  }, [selectedDate]);

  const handleDateChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSelectedDate(event.target.value);
  };

  const handleDeleteRecord = async () => {
    if (!recordToDelete) return;
    
    const success = await deleteLegacyMeasurement(recordToDelete.id);
    
    if (success) {
      toast.success('Registro eliminado correctamente');
      setRecords(records.filter(r => r.id !== recordToDelete.id));
    } else {
      toast.error('Error al eliminar el registro');
    }
    
    setIsDeleteDialogOpen(false);
    setRecordToDelete(null);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'in_tol':
        return <Badge variant="default" className="bg-green-100 text-green-800">En Tolerancia</Badge>;
      case 'out_of_tol':
        return <Badge variant="destructive">Fuera de Tolerancia</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatTime = (timestamp: string) => {
    return format(new Date(timestamp), 'HH:mm:ss', { locale: es });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold tracking-tight">Registros</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            Seleccionar Fecha
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-4">
            <div className="flex flex-col space-y-2">
              <Label htmlFor="date">Fecha</Label>
              <Input
                id="date"
                type="date"
                value={selectedDate}
                onChange={handleDateChange}
                className="w-auto"
              />
            </div>
            <div className="flex flex-col justify-end">
              <Button onClick={() => loadRecords(selectedDate)} disabled={loading}>
                {loading ? 'Cargando...' : 'Buscar'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            Registros del {format(new Date(selectedDate), 'dd/MM/yyyy', { locale: es })}
            {records.length > 0 && (
              <Badge variant="outline" className="ml-2">
                {records.length} registro{records.length !== 1 ? 's' : ''}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Cargando registros...</p>
            </div>
          ) : records.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">
                No se encontraron registros para la fecha seleccionada.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Hora</TableHead>
                    <TableHead>Estándar</TableHead>
                    <TableHead>Medición #</TableHead>
                    <TableHead>Calibre</TableHead>
                    <TableHead>Conductor (CH/CW)</TableHead>
                    <TableHead>Aislante (CH/CW)</TableHead>
                    <TableHead>Tensión</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead>Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {records.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell className="font-mono">
                        {formatTime(record.measured_at)}
                      </TableCell>
                      <TableCell>
                        <div>
                          <p className="font-medium">{record.standard_name}</p>
                          <p className="text-sm text-muted-foreground">
                            {record.part_number}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">
                        #{record.measurement_number || record.sample_number || 1}
                      </TableCell>
                      <TableCell>{record.caliber_info || record.caliber_value}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <p>CH: {(record.ch_conductor_value || record.ch_value)?.toFixed(3)}</p>
                          <p>CW: {(record.cw_conductor_value || record.cw_value)?.toFixed(3)}</p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {record.ch_insulator_value ? (
                            <>
                              <p>CH: {record.ch_insulator_value.toFixed(3)}</p>
                              <p>CW: {record.cw_insulator_value?.toFixed(3)}</p>
                            </>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {record.tension_value} N
                      </TableCell>
                      <TableCell>
                        {getStatusBadge(record.status)}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setViewingRecord(record);
                              setIsViewDialogOpen(true);
                            }}
                            title="Ver detalles completos"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          {canDeleteAnyData && (
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => {
                                setRecordToDelete(record);
                                setIsDeleteDialogOpen(true);
                              }}
                              title="Eliminar registro"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* View Details Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalles de la Medición</DialogTitle>
            <DialogDescription>
              Información completa de la medición del {viewingRecord && format(new Date(viewingRecord.measured_at), 'dd/MM/yyyy HH:mm:ss', { locale: es })}
            </DialogDescription>
          </DialogHeader>
          
          {viewingRecord && (
            <div className="space-y-6">
              {/* Información Básica */}
              <div className="space-y-3">
                <h3 className="text-lg font-semibold border-b pb-2">Información Básica</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Estándar</Label>
                    <p className="font-medium">{viewingRecord.standard_name}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Número de Parte</Label>
                    <p className="font-medium">{viewingRecord.part_number || '-'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Número de Medición</Label>
                    <p className="font-medium">#{viewingRecord.measurement_number || viewingRecord.sample_number || 1}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Calibre</Label>
                    <p className="font-medium">{viewingRecord.caliber_info || viewingRecord.caliber_value || '-'}</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Fecha y Hora</Label>
                    <p className="font-medium">
                      {format(new Date(viewingRecord.measured_at), 'dd/MM/yyyy HH:mm:ss', { locale: es })}
                    </p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Estado</Label>
                    <div className="mt-1">{getStatusBadge(viewingRecord.status)}</div>
                  </div>
                </div>
              </div>

              {/* Color del Cable */}
              {viewingRecord.wire_color && (
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Color del Cable</h3>
                  <div>
                    <p className="font-medium">{viewingRecord.wire_color}</p>
                  </div>
                </div>
              )}

              {/* Mediciones del Conductor */}
              <div className="space-y-3">
                <h3 className="text-lg font-semibold border-b pb-2">Mediciones del Conductor</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Altura de Crimpado (CH)</Label>
                    <p className="font-medium">{(viewingRecord.ch_conductor_value || viewingRecord.ch_value)?.toFixed(3)} mm</p>
                  </div>
                  <div>
                    <Label className="text-muted-foreground">Ancho de Crimpado (CW)</Label>
                    <p className="font-medium">{(viewingRecord.cw_conductor_value || viewingRecord.cw_value)?.toFixed(3)} mm</p>
                  </div>
                </div>
              </div>

              {/* Mediciones del Aislante */}
              {(viewingRecord.ch_insulator_value || viewingRecord.cw_insulator_value) && (
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Mediciones del Aislante</h3>
                  <div className="grid grid-cols-2 gap-4">
                    {viewingRecord.ch_insulator_value && (
                      <div>
                        <Label className="text-muted-foreground">Altura de Crimpado (CH)</Label>
                        <p className="font-medium">{viewingRecord.ch_insulator_value.toFixed(3)} mm</p>
                      </div>
                    )}
                    {viewingRecord.cw_insulator_value && (
                      <div>
                        <Label className="text-muted-foreground">Ancho de Crimpado (CW)</Label>
                        <p className="font-medium">{viewingRecord.cw_insulator_value.toFixed(3)} mm</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tensión */}
              <div className="space-y-3">
                <h3 className="text-lg font-semibold border-b pb-2">Tensión</h3>
                <div>
                  <Label className="text-muted-foreground">Valor de Tensión</Label>
                  <p className="font-medium">{viewingRecord.tension_value} N</p>
                </div>
              </div>

              {/* Información de Escoba */}
              {viewingRecord.brush_info && (
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Información de Escobilla</h3>
                  <div>
                    <p className="font-medium">{viewingRecord.brush_info}</p>
                  </div>
                </div>
              )}

              {/* Otras Mediciones */}
              {(viewingRecord.bell_height || viewingRecord.stripping_length) && (
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Mediciones Adicionales</h3>
                  <div className="grid grid-cols-2 gap-4">
                    {viewingRecord.bell_height && (
                      <div>
                        <Label className="text-muted-foreground">Altura de Campana</Label>
                        <p className="font-medium">{viewingRecord.bell_height} mm</p>
                      </div>
                    )}
                    {viewingRecord.stripping_length && (
                      <div>
                        <Label className="text-muted-foreground">Desforre</Label>
                        <p className="font-medium">{viewingRecord.stripping_length} mm</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Dimensión del Circuito */}
              {viewingRecord.dimension_value !== undefined && viewingRecord.dimension_value !== null && (
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold border-b pb-2">Dimensión del Circuito</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <Label className="text-muted-foreground">Valor de Dimensión</Label>
                      <p className="font-medium">{viewingRecord.dimension_value} mm</p>
                    </div>
                    {viewingRecord.dimension_status && (
                      <div>
                        <Label className="text-muted-foreground">Estado</Label>
                        <p className="font-medium">{viewingRecord.dimension_status === 'in_tol' ? 'En Tolerancia' : 'Fuera de Tolerancia'}</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Spring Gauge */}
              <div className="space-y-3">
                <h3 className="text-lg font-semibold border-b pb-2">Spring Gauge</h3>
                <div>
                  <Label className="text-muted-foreground">Estado</Label>
                  <p className="font-medium">
                    {viewingRecord.spring_gauge_ok ? 'OK' : 'No OK'}
                  </p>
                </div>
              </div>
            </div>
          )}
          
          <div className="flex justify-end pt-4">
            <Button onClick={() => setIsViewDialogOpen(false)}>
              Cerrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este registro?</AlertDialogTitle>
            <AlertDialogDescription>
              {recordToDelete && (
                <div className="space-y-2">
                  <p>Esta acción no se puede deshacer. Se eliminará permanentemente el siguiente registro:</p>
                  <div className="bg-muted p-3 rounded-md mt-2">
                    <p><strong>Estándar:</strong> {recordToDelete.standard_name}</p>
                    <p><strong>Fecha:</strong> {format(new Date(recordToDelete.measured_at), 'dd/MM/yyyy HH:mm:ss', { locale: es })}</p>
                    <p><strong>Estado:</strong> {recordToDelete.status === 'in_tol' ? 'En Tolerancia' : 'Fuera de Tolerancia'}</p>
                  </div>
                </div>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRecord} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}