import React, { useState, useEffect } from 'react';
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogFooter, 
  DialogHeader, 
  DialogTitle 
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useToast } from '@/hooks/use-toast';
import { 
  AlertTriangle, 
  Download, 
  FileText, 
  Calendar,
  Database,
  X,
  CheckCircle2,
  Upload,
  HardDrive
} from 'lucide-react';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { 
  exportToCSV, 
  exportToPDF, 
  downloadFile, 
  markBackupCompleted, 
  dismissReminder,
  type BackupStatus 
} from '@/lib/backupManager';
import { 
  exportDatabaseToJSON, 
  importDatabaseFromJSON, 
  isTauriApp,
  getDatabasePath 
} from '@/lib/backupTauri';
import { getDatabase, saveDatabase } from '@/lib/database';

interface BackupDialogProps {
  isOpen: boolean;
  onClose: () => void;
  backupStatus: BackupStatus;
  onStatusUpdate: () => void;
}

export function BackupDialog({ isOpen, onClose, backupStatus, onStatusUpdate }: BackupDialogProps) {
  const { toast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [isTauri, setIsTauri] = useState(false);
  const [dbPath, setDbPath] = useState<string | null>(null);

  useEffect(() => {
    const checkTauri = async () => {
      const tauriDetected = isTauriApp();
      setIsTauri(tauriDetected);
      
      if (tauriDetected) {
        const path = await getDatabasePath();
        setDbPath(path);
      }
    };
    
    checkTauri();
  }, []);

  const handleExportCSV = async () => {
    setIsExporting(true);
    setExportProgress(25);
    
    try {
      const csvContent = await exportToCSV();
      setExportProgress(75);
      
      const filename = `backup_mediciones_${format(new Date(), 'yyyy-MM-dd', { locale: es })}.csv`;
      downloadFile(csvContent, filename, 'text/csv;charset=utf-8;');
      
      setExportProgress(100);
      markBackupCompleted();
      onStatusUpdate();
      
      toast({
        title: "Respaldo CSV creado",
        description: `Archivo ${filename} descargado exitosamente`,
      });
      
      setTimeout(() => {
        setExportProgress(0);
        setIsExporting(false);
        onClose();
      }, 1000);
      
    } catch (error) {
      setExportProgress(0);
      setIsExporting(false);
      toast({
        title: "Error al exportar",
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive"
      });
    }
  };

  const handleExportPDF = async () => {
    setIsExporting(true);
    setExportProgress(25);
    
    try {
      const pdfContent = await exportToPDF();
      setExportProgress(75);
      
      const filename = `backup_mediciones_${format(new Date(), 'yyyy-MM-dd', { locale: es })}.pdf`;
      downloadFile(pdfContent, filename, 'application/pdf');
      
      setExportProgress(100);
      markBackupCompleted();
      onStatusUpdate();
      
      toast({
        title: "Respaldo PDF creado",
        description: `Archivo ${filename} descargado exitosamente`,
      });
      
      setTimeout(() => {
        setExportProgress(0);
        setIsExporting(false);
        onClose();
      }, 1000);
      
    } catch (error) {
      setExportProgress(0);
      setIsExporting(false);
      toast({
        title: "Error al exportar",
        description: error instanceof Error ? error.message : "Error desconocido",
        variant: "destructive"
      });
    }
  };

  const handleDismiss = () => {
    if (!backupStatus.isMandatory) {
      dismissReminder();
      onStatusUpdate();
      onClose();
      
      toast({
        title: "Recordatorio pospuesto",
        description: "Se te recordará nuevamente el próximo mes",
      });
    }
  };

  const handleExportJSON = async () => {
    if (!isTauri) {
      toast({
        title: "No disponible",
        description: "Esta función solo está disponible en la app de escritorio",
        variant: "destructive"
      });
      return;
    }

    setIsExporting(true);
    try {
      const db = getDatabase();
      await exportDatabaseToJSON(db);
      
      markBackupCompleted();
      onStatusUpdate();
      
      toast({
        title: "Base de datos exportada",
        description: "Archivo JSON guardado exitosamente",
      });
    } catch (error) {
      if (error instanceof Error && !error.message.includes('User')) {
        toast({
          title: "Error al exportar",
          description: error.message,
          variant: "destructive"
        });
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportJSON = async () => {
    if (!isTauri) {
      toast({
        title: "No disponible",
        description: "Esta función solo está disponible en la app de escritorio",
        variant: "destructive"
      });
      return;
    }

    setIsExporting(true);
    try {
      const db = getDatabase();
      await importDatabaseFromJSON(db);
      await saveDatabase();
      
      toast({
        title: "Base de datos importada",
        description: "Datos restaurados exitosamente. Recarga la página para ver los cambios.",
      });
      
      // Reload page after 2 seconds
      setTimeout(() => {
        window.location.reload();
      }, 2000);
    } catch (error) {
      if (error instanceof Error && !error.message.includes('User')) {
        toast({
          title: "Error al importar",
          description: error.message,
          variant: "destructive"
        });
      }
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={!backupStatus.isMandatory ? onClose : undefined}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {backupStatus.isMandatory ? (
              <AlertTriangle className="h-5 w-5 text-destructive" />
            ) : (
              <Database className="h-5 w-5 text-primary" />
            )}
            {backupStatus.isMandatory ? 'Respaldo Obligatorio' : 'Respaldo Sugerido'}
          </DialogTitle>
          <DialogDescription>
            {backupStatus.isMandatory 
              ? 'Tienes datos de más de 3.5 años que deben ser respaldados inmediatamente.'
              : 'Se recomienda crear un respaldo de los datos antiguos para optimizar el rendimiento.'
            }
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Estado actual */}
          <div className="bg-muted p-4 rounded-lg space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Datos antiguos (&gt;3 años):</span>
              <Badge variant={backupStatus.recordsOlderThan3Years > 0 ? "destructive" : "secondary"}>
                {backupStatus.recordsOlderThan3Years} registros
              </Badge>
            </div>
            
            {backupStatus.isMandatory && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Críticos (&gt;3.5 años):</span>
                <Badge variant="destructive">
                  {backupStatus.recordsOlderThan3Point5Years} registros
                </Badge>
              </div>
            )}
            
            {backupStatus.oldestDataDate && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Dato más antiguo:</span>
                <span className="text-sm font-medium">
                  {format(backupStatus.oldestDataDate, 'dd/MM/yyyy', { locale: es })}
                </span>
              </div>
            )}
            
            {backupStatus.lastBackupDate && (
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Último respaldo:</span>
                <span className="text-sm">
                  {format(new Date(backupStatus.lastBackupDate), 'dd/MM/yyyy', { locale: es })}
                </span>
              </div>
            )}
          </div>

          {/* Progreso de exportación */}
          {isExporting && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span className="text-sm">Exportando datos...</span>
              </div>
              <Progress value={exportProgress} className="w-full" />
            </div>
          )}

          {/* Opciones de respaldo */}
          <div className="space-y-2">
            <p className="text-sm font-medium">Selecciona el formato de respaldo:</p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                onClick={handleExportCSV}
                disabled={isExporting}
                className="flex items-center gap-2"
              >
                <FileText className="h-4 w-4" />
                CSV
              </Button>
              <Button
                variant="outline"
                onClick={handleExportPDF}
                disabled={isExporting}
                className="flex items-center gap-2"
              >
                <Download className="h-4 w-4" />
                PDF
              </Button>
            </div>
            
            {/* Tauri-specific options */}
            {isTauri && (
              <>
                <p className="text-sm font-medium mt-4">Backup completo de base de datos (App Desktop):</p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="outline"
                    onClick={handleExportJSON}
                    disabled={isExporting}
                    className="flex items-center gap-2"
                  >
                    <HardDrive className="h-4 w-4" />
                    Exportar DB
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleImportJSON}
                    disabled={isExporting}
                    className="flex items-center gap-2"
                  >
                    <Upload className="h-4 w-4" />
                    Importar DB
                  </Button>
                </div>
                {dbPath && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Ubicación DB: {dbPath}
                  </p>
                )}
              </>
            )}
          </div>

          {/* Información adicional */}
          <div className="text-xs text-muted-foreground bg-muted/50 p-3 rounded">
            <p className="mb-1">
              <strong>CSV:</strong> Ideal para análisis posterior en Excel o herramientas de datos.
            </p>
            <p>
              <strong>PDF:</strong> Formato visual para archivo físico (limitado a 1000 registros).
            </p>
          </div>
        </div>

        <DialogFooter className="flex justify-between">
          {!backupStatus.isMandatory && (
            <Button variant="ghost" onClick={handleDismiss} disabled={isExporting}>
              <Calendar className="h-4 w-4 mr-2" />
              Recordar el próximo mes
            </Button>
          )}
          
          {!backupStatus.isMandatory && (
            <Button variant="outline" onClick={onClose} disabled={isExporting}>
              <X className="h-4 w-4 mr-2" />
              Cerrar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}