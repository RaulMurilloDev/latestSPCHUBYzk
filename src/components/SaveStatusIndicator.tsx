import React, { useState, useEffect } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { 
  Tooltip, 
  TooltipContent, 
  TooltipProvider, 
  TooltipTrigger 
} from '@/components/ui/tooltip';
import { Save, AlertTriangle, CheckCircle, RefreshCw } from 'lucide-react';
import { getLastSaveTime, getSaveFailures, forceSave } from '@/lib/autosave';
import { formatDistanceToNow } from 'date-fns';
import { es } from 'date-fns/locale';

export function SaveStatusIndicator() {
  const [lastSave, setLastSave] = useState<Date | null>(null);
  const [failures, setFailures] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  
  useEffect(() => {
    // Update status every 10 seconds
    const updateStatus = () => {
      setLastSave(getLastSaveTime());
      setFailures(getSaveFailures());
    };
    
    updateStatus();
    const interval = setInterval(updateStatus, 10000);
    
    // Listen for save failures
    const handleSaveFailure = () => {
      setFailures(getSaveFailures());
    };
    
    window.addEventListener('spc-save-failure', handleSaveFailure);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('spc-save-failure', handleSaveFailure);
    };
  }, []);
  
  const handleManualSave = async () => {
    setIsSaving(true);
    await forceSave();
    setLastSave(getLastSaveTime());
    setFailures(getSaveFailures());
    setIsSaving(false);
  };
  
  const hasFailures = failures >= 3;
  
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className={`gap-2 ${hasFailures ? 'text-destructive bg-destructive/20' : 'text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10'}`}
            onClick={handleManualSave}
            disabled={isSaving}
          >
            {isSaving ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : hasFailures ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <CheckCircle className="h-4 w-4" />
            )}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          <div className="text-sm">
            {hasFailures ? (
              <p className="text-destructive font-medium">
                ⚠️ {failures} errores de guardado. Click para reintentar.
              </p>
            ) : (
              <p>
                Último guardado: {lastSave 
                  ? lastSave.toLocaleString('es-MX')
                  : 'Nunca'
                }
              </p>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              Auto-guardado cada 30 segundos. Click para guardar ahora.
            </p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
