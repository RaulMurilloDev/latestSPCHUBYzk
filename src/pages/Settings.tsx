import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { 
  Settings as SettingsIcon, 
  Database, 
  FileText, 
  Gauge, 
  Palette,
  Save,
  RotateCcw,
  User,
  MessageCircle,
  AlertTriangle,
  HardDrive,
  Download,
  Upload,
  Calendar
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { BackupDialog } from '@/components/BackupDialog';
import { getBackupStatus, type BackupStatus } from '@/lib/backupManager';
import { useAuth } from '@/contexts/AuthContext';
import { exportDatabaseToCSV, importDatabaseFromCSV, exportMeasurementsByDateRange } from '@/lib/databaseCSV';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { format, subMonths } from 'date-fns';

export default function Settings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [settings, setSettings] = useState({
    defaultTensionUnit: 'newtons',
    pdfStoragePath: '/app/pdfs',
    controlLimitsFactor: '3',
    sampleSizeMin: '3',
    sampleSizeMax: '30',
    autoCalculateStats: true,
    themeMode: 'light',
    language: 'es'
  });

  const [originalSettings, setOriginalSettings] = useState(settings);
  const [backupStatus, setBackupStatus] = useState<BackupStatus | null>(null);
  const [showBackupDialog, setShowBackupDialog] = useState(false);
  const [showImportConfirm, setShowImportConfirm] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Date range for measurements export
  const [exportStartDate, setExportStartDate] = useState(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));
  const [exportEndDate, setExportEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  useEffect(() => {
    // Load settings from localStorage or database
    const savedSettings = localStorage.getItem('spc_settings');
    if (savedSettings) {
      const parsed = JSON.parse(savedSettings);
      setSettings(parsed);
      setOriginalSettings(parsed);
    }
    
    // Check backup status
    updateBackupStatus();
  }, []);

  const updateBackupStatus = () => {
    const status = getBackupStatus();
    setBackupStatus(status);
    
    // Auto-show dialog if needed
    if (status.shouldShowReminder || status.isMandatory) {
      setShowBackupDialog(true);
    }
  };

  const handleSave = () => {
    try {
      localStorage.setItem('spc_settings', JSON.stringify(settings));
      setOriginalSettings(settings);
      toast({
        title: "Configuración guardada",
        description: "Los cambios se han guardado correctamente"
      });
    } catch (error) {
      toast({
        title: "Error",
        description: "No se pudo guardar la configuración",
        variant: "destructive"
      });
    }
  };

  const handleReset = () => {
    setSettings(originalSettings);
    toast({
      title: "Cambios revertidos",
      description: "Se han revertido los cambios no guardados"
    });
  };

  const hasChanges = JSON.stringify(settings) !== JSON.stringify(originalSettings);

  const handleExportCSV = async () => {
    try {
      await exportDatabaseToCSV();
    } catch (error) {
      console.error('Export error:', error);
    }
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && file.name.endsWith('.csv')) {
      setSelectedFile(file);
      setShowImportConfirm(true);
    } else {
      toast({
        title: 'Archivo inválido',
        description: 'Por favor selecciona un archivo CSV válido.',
        variant: 'destructive',
      });
    }
    // Reset input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!selectedFile) return;
    
    try {
      await importDatabaseFromCSV(selectedFile);
      setShowImportConfirm(false);
      setSelectedFile(null);
    } catch (error) {
      console.error('Import error:', error);
    }
  };

  const handleExportMeasurements = async () => {
    try {
      await exportMeasurementsByDateRange(new Date(exportStartDate), new Date(exportEndDate));
    } catch (error) {
      console.error('Export measurements error:', error);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-foreground">Configuración</h1>
        <div className="flex space-x-2">
          {hasChanges && (
            <Button variant="outline" onClick={handleReset}>
              <RotateCcw className="w-4 h-4 mr-2" />
              Revertir
            </Button>
          )}
          <Button onClick={handleSave} disabled={!hasChanges}>
            <Save className="w-4 h-4 mr-2" />
            Guardar Cambios
          </Button>
        </div>
      </div>

      {hasChanges && (
        <div className="p-4 bg-status-warning/10 border border-status-warning/20 rounded-md">
          <p className="text-sm text-status-warning-foreground">
            Tienes cambios sin guardar. No olvides guardar tu configuración.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* General Settings */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-foreground">
              <SettingsIcon className="w-5 h-5" />
              <span>Configuración General</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Configuraciones básicas del sistema
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tensionUnit" className="text-foreground">Unidad de Tensión por Defecto</Label>
              <Select 
                value={settings.defaultTensionUnit} 
                onValueChange={(value) => setSettings(prev => ({ ...prev, defaultTensionUnit: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newtons">Newtons (N)</SelectItem>
                  <SelectItem value="kgf">Kilogramo-fuerza (kgf)</SelectItem>
                </SelectContent>
              </Select>
            </div>

          </CardContent>
        </Card>

        {/* SPC Configuration - Only for Master users */}
        {user?.role === 'master' && (
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-foreground">
              <Gauge className="w-5 h-5" />
              <span>Configuración SPC</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Parámetros del control estadístico de proceso
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="controlLimits" className="text-foreground">Factor de Límites de Control</Label>
              <Select 
                value={settings.controlLimitsFactor} 
                onValueChange={(value) => setSettings(prev => ({ ...prev, controlLimitsFactor: value }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2">2 Sigma (95.45%)</SelectItem>
                  <SelectItem value="3">3 Sigma (99.73%)</SelectItem>
                  <SelectItem value="6">6 Sigma (99.9997%)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sampleMin" className="text-foreground">Tamaño Mínimo de Muestra</Label>
              <Input
                id="sampleMin"
                type="number"
                min="1"
                max="100"
                value={settings.sampleSizeMin}
                onChange={(e) => setSettings(prev => ({ ...prev, sampleSizeMin: e.target.value }))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="sampleMax" className="text-foreground">Tamaño Máximo de Muestra</Label>
              <Input
                id="sampleMax"
                type="number"
                min="1"
                max="1000"
                value={settings.sampleSizeMax}
                onChange={(e) => setSettings(prev => ({ ...prev, sampleSizeMax: e.target.value }))}
              />
            </div>
          </CardContent>
        </Card>
        )}

        {/* Storage Settings */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-foreground">
              <Database className="w-5 h-5" />
              <span>Almacenamiento</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Configuración de rutas, almacenamiento y respaldos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pdfPath" className="text-foreground">Ruta de Archivos PDF</Label>
              <Input
                id="pdfPath"
                value={settings.pdfStoragePath}
                onChange={(e) => setSettings(prev => ({ ...prev, pdfStoragePath: e.target.value }))}
                placeholder="/app/pdfs"
              />
              <p className="text-xs text-muted-foreground">
                Ruta relativa donde se almacenarán los PDFs de estándares
              </p>
            </div>

            <div className="flex items-center justify-between p-3 bg-muted rounded-md">
              <div>
                <p className="text-sm font-medium text-foreground">Cálculo Automático de Estadísticas</p>
                <p className="text-xs text-muted-foreground">
                  Calcular Cp, Cpk, Pp, Ppk automáticamente
                </p>
              </div>
              <Button
                variant={settings.autoCalculateStats ? "default" : "outline"}
                size="sm"
                onClick={() => setSettings(prev => ({ ...prev, autoCalculateStats: !prev.autoCalculateStats }))}
              >
                {settings.autoCalculateStats ? 'Activado' : 'Desactivado'}
              </Button>
            </div>

            <Separator />

            {/* CSV Import/Export */}
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium text-foreground mb-1">Exportar/Importar Base de Datos</p>
                <p className="text-xs text-muted-foreground mb-3">
                  Exporta todos los datos a CSV o importa desde un archivo CSV
                </p>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  className="w-full"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Exportar CSV
                </Button>
                
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleImportClick}
                  className="w-full"
                >
                  <Upload className="w-4 h-4 mr-2" />
                  Importar CSV
                </Button>
              </div>
              
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv"
                onChange={handleFileSelect}
                className="hidden"
              />
            </div>

            <Separator />

            {/* Export Measurements by Date Range */}
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium text-foreground mb-1">Exportar Registros por Fecha</p>
                <p className="text-xs text-muted-foreground mb-3">
                  Exporta únicamente los registros de mediciones en un rango de fechas
                </p>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="startDate" className="text-xs text-muted-foreground">Fecha Inicio</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={exportStartDate}
                    onChange={(e) => setExportStartDate(e.target.value)}
                    className="text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="endDate" className="text-xs text-muted-foreground">Fecha Fin</Label>
                  <Input
                    id="endDate"
                    type="date"
                    value={exportEndDate}
                    onChange={(e) => setExportEndDate(e.target.value)}
                    className="text-sm"
                  />
                </div>
              </div>
              
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportMeasurements}
                className="w-full"
              >
                <Calendar className="w-4 h-4 mr-2" />
                Exportar Registros
              </Button>
            </div>

            {/* Backup Status */}
            {backupStatus && backupStatus.hasOldData && (
              <div className={`p-3 rounded-md border ${
                backupStatus.isMandatory 
                  ? 'bg-destructive/10 border-destructive/20' 
                  : 'bg-status-warning/10 border-status-warning/20'
              }`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {backupStatus.isMandatory ? (
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                    ) : (
                      <HardDrive className="h-4 w-4 text-status-warning" />
                    )}
                    <p className="text-sm font-medium text-foreground">
                      {backupStatus.isMandatory ? 'Respaldo Obligatorio' : 'Respaldo Sugerido'}
                    </p>
                  </div>
                  <Badge variant={backupStatus.isMandatory ? "destructive" : "secondary"}>
                    {backupStatus.recordsOlderThan3Years} registros antiguos
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mb-3">
                  {backupStatus.isMandatory 
                    ? `Tienes ${backupStatus.recordsOlderThan3Point5Years} registros de más de 3.5 años que deben ser respaldados.`
                    : 'Se recomienda crear un respaldo de los datos antiguos para optimizar el rendimiento.'
                  }
                </p>
                <Button
                  size="sm"
                  variant={backupStatus.isMandatory ? "destructive" : "default"}
                  onClick={() => setShowBackupDialog(true)}
                  className="w-full"
                >
                  {backupStatus.isMandatory ? 'Respaldar Ahora (Obligatorio)' : 'Crear Respaldo'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* System Info */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-foreground">
              <FileText className="w-5 h-5" />
              <span>Información del Sistema</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Detalles de la aplicación y estado actual
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Versión:</span>
                <Badge variant="outline">v2.1.1</Badge>
              </div>
              
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Base de Datos:</span>
                <Badge variant="default">SQL.js</Badge>
              </div>
              
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Estado:</span>
                <Badge variant="default" className="bg-status-ok text-status-ok-foreground">
                  Operativo
                </Badge>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Última actualización:</span>
                <span className="text-xs text-muted-foreground">
                  {new Date().toLocaleDateString('es-ES')}
                </span>
              </div>
            </div>

            <Separator />
            
            <div className="space-y-2">
              <h4 className="text-sm font-medium text-foreground">Funcionalidades Activas</h4>
              <div className="grid grid-cols-2 gap-2">
                <Badge variant="outline" className="justify-center">
                  Mediciones SPC
                </Badge>
                <Badge variant="outline" className="justify-center">
                  Acciones Correctivas
                </Badge>
                <Badge variant="outline" className="justify-center">
                  Gestión de Estándares
                </Badge>
                <Badge variant="outline" className="justify-center">
                  Control de Usuarios
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Developer Information */}
        <Card className="border-border bg-card lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-foreground">
              <User className="w-5 h-5" />
              <span>Información del Desarrollador</span>
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Concepto y desarrollo
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-2">Desarrollado por:</h4>
                  <p className="text-lg font-semibold text-primary">Jesús Raúl Murillo Rodríguez</p>
                </div>
                
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-1">Ubicación:</h4>
                  <p className="text-sm text-muted-foreground">Ciudad Juárez, Chihuahua, México</p>
                </div>
                
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-2">Contacto:</h4>
                  <div className="flex items-start space-x-4">
                    <div className="flex flex-col items-center">
                      <a 
                        href="https://wa.me/526561065579" 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="block hover:opacity-80 transition-opacity"
                      >
                        <img 
                          src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=https://wa.me/526561065579" 
                          alt="WhatsApp QR Code"
                          className="w-24 h-24 rounded-md border border-border"
                        />
                      </a>
                      <span className="text-xs text-muted-foreground mt-1">Escanea para abrir</span>
                    </div>
                    <div className="flex flex-col justify-center space-y-1">
                      <div className="flex items-center space-x-2">
                        <MessageCircle className="w-4 h-4 text-green-600" />
                        <span className="text-sm font-medium text-foreground">WhatsApp</span>
                      </div>
                      <span className="text-sm text-muted-foreground">+52 656 106 5579</span>
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-2">Estado del Proyecto:</h4>
                  <Badge variant="secondary" className="bg-green-100 text-green-800">
                    Producción - v2.2.1
                  </Badge>
                </div>
                
                <div className="p-3 bg-muted rounded-md max-h-48 overflow-y-auto">
                  <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
                    <div>
                      <p><strong>Notas de la Versión 2.2.1:</strong></p>
                      <ul className="list-disc list-inside mt-2 space-y-1 pl-4">
                        <li>Corrección en exportación de registros por rango de fechas</li>
                        <li>Validación de Spring Gauge añadida al proceso de medición</li>
                        <li>Validación dimensional con tolerancias (nominal, bajo, alto) integrada</li>
                        <li>Soporte para valores decimales en mediciones de tensión</li>
                        <li>Mejoras en la interfaz de validaciones adicionales</li>
                        <li>Correcciones de estabilidad en persistencia de datos</li>
                      </ul>
                    </div>
                    
                    <div>
                      <p><strong>Notas de la Versión 2.0.2:</strong></p>
                      <ul className="list-disc list-inside mt-2 space-y-1 pl-4">
                        <li>Implementación de botones de medición que se deshabilitan automáticamente al completarse</li>
                        <li>Sistema de validación con opción de reintento cuando hay errores en las mediciones</li>
                        <li>Captura de fotos de condición de terminales con cámara web integrada</li>
                        <li>Almacenamiento optimizado de imágenes con referencias en base de datos</li>
                        <li>Interfaz mejorada para toma de fotos: frontal, lateral, trasera y lateral izquierdo</li>
                        <li>Control inteligente de estado de mediciones con indicadores visuales</li>
                        <li>Sistema de contramedidas con reactivación automática en casos de error</li>
                      </ul>
                    </div>
                    
                    <div>
                      <p><strong>Notas de la Versión 2.0.1:</strong></p>
                      <ul className="list-disc list-inside mt-2 space-y-1 pl-4">
                        <li>Sistema de respaldo automático implementado</li>
                        <li>Control de acceso por roles (Master/Supervisor/Inspector)</li>
                        <li>Optimización de rendimiento para manejo de datos históricos</li>
                        <li>Mejoras en la interfaz de usuario</li>
                        <li>Preparación para despliegue como aplicación de escritorio con Tauri</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Import Confirmation Dialog */}
      <AlertDialog open={showImportConfirm} onOpenChange={setShowImportConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar Importación</AlertDialogTitle>
            <AlertDialogDescription>
              ¿Estás seguro de que deseas importar datos desde el archivo CSV seleccionado?
              <br /><br />
              <strong className="text-foreground">Archivo: {selectedFile?.name}</strong>
              <br /><br />
              Esta acción reemplazará los datos existentes con la información del archivo CSV.
              Los campos faltantes se llenarán automáticamente con valores predeterminados (TBD, 0, etc.).
              <br /><br />
              La página se recargará automáticamente después de la importación.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setShowImportConfirm(false);
              setSelectedFile(null);
            }}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmImport}>
              Confirmar Importación
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Backup Dialog */}
      {backupStatus && (
        <BackupDialog
          isOpen={showBackupDialog}
          onClose={() => setShowBackupDialog(false)}
          backupStatus={backupStatus}
          onStatusUpdate={updateBackupStatus}
        />
      )}
    </div>
  );
}