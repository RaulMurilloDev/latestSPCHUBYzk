import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Calendar, Archive } from 'lucide-react';
import { format, addMonths, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { getCurrentAvailableMonths, getArchivedMonths } from '@/lib/archive';

interface TimeNavigatorProps {
  currentDate: Date;
  onDateChange: (date: Date) => void;
  onArchiveSelect: (month: string, year: number) => void;
  isArchiveMode: boolean;
}

export default function TimeNavigator({ currentDate, onDateChange, onArchiveSelect, isArchiveMode }: TimeNavigatorProps) {
  const [availableMonths, setAvailableMonths] = useState<Array<{ month: string; year: number; monthNum?: number }>>([]);
  const [archivedMonths, setArchivedMonths] = useState<Array<{ month: string; year: number; count: number }>>([]);

  useEffect(() => {
    loadAvailableMonths();
  }, []);

  const loadAvailableMonths = () => {
    const current = getCurrentAvailableMonths();
    const archived = getArchivedMonths();
    setAvailableMonths(current);
    setArchivedMonths(archived);
  };

  const handlePreviousMonth = () => {
    if (!isArchiveMode) {
      onDateChange(subMonths(currentDate, 1));
    }
  };

  const handleNextMonth = () => {
    if (!isArchiveMode) {
      onDateChange(addMonths(currentDate, 1));
    }
  };

  const handleMonthYearSelect = (value: string) => {
    if (value.startsWith('archive_')) {
      const [, month, year] = value.split('_');
      onArchiveSelect(month, parseInt(year));
    } else {
      const [year, month] = value.split('-');
      const newDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      onDateChange(newDate);
    }
  };

  const getCurrentValue = () => {
    if (isArchiveMode) {
      return ''; // No hay selección específica en modo archivo
    }
    return `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Calendar className="w-5 h-5" />
          Navegación Temporal
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {/* Controles de navegación rápida */}
          <div className="flex items-center justify-between gap-4">
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handlePreviousMonth}
              disabled={isArchiveMode}
              className="text-base"
            >
              <ChevronLeft className="w-4 h-4 mr-1" />
              Mes Anterior
            </Button>
            
            <div className="text-center">
              <p className="font-semibold text-lg">
                {isArchiveMode ? 'Datos Archivados' : format(currentDate, 'MMMM yyyy', { locale: es })}
              </p>
            </div>
            
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleNextMonth}
              disabled={isArchiveMode || currentDate >= new Date()}
              className="text-base"
            >
              Mes Siguiente
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>

          {/* Selector de mes/año específico */}
          <div className="space-y-3">
            <h4 className="font-medium text-base">Seleccionar Período Específico:</h4>
            
            <Select value={getCurrentValue()} onValueChange={handleMonthYearSelect}>
              <SelectTrigger className="w-full text-base">
                <SelectValue placeholder="Seleccionar mes y año" />
              </SelectTrigger>
              <SelectContent className="max-h-[300px]">
                {/* Meses actuales disponibles */}
                {availableMonths.length > 0 && (
                  <>
                    <SelectItem value="section-header-current" disabled className="font-semibold text-base">
                      📊 Datos Actuales
                    </SelectItem>
                    {availableMonths.map((item) => (
                      <SelectItem 
                        key={`${item.year}-${item.monthNum || 1}`} 
                        value={`${item.year}-${item.monthNum || 1}`}
                        className="text-base pl-6"
                      >
                        {item.month} {item.year}
                      </SelectItem>
                    ))}
                  </>
                )}
                
                {/* Meses archivados */}
                {archivedMonths.length > 0 && (
                  <>
                    <SelectItem value="section-header-archived" disabled className="font-semibold text-base mt-2">
                      🗄️ Datos Archivados
                    </SelectItem>
                    {archivedMonths.map((item) => (
                      <SelectItem 
                        key={`archive_${item.month}_${item.year}`} 
                        value={`archive_${item.month}_${item.year}`}
                        className="text-base pl-6"
                      >
                        <div className="flex justify-between w-full">
                          <span>{item.month} {item.year}</span>
                          <span className="text-sm text-muted-foreground">({item.count} registros)</span>
                        </div>
                      </SelectItem>
                    ))}
                  </>
                )}
              </SelectContent>
            </Select>
          </div>

          {/* Indicador del modo actual */}
          <div className="flex items-center gap-2 p-3 rounded-md bg-muted text-base">
            {isArchiveMode ? (
              <>
                <Archive className="w-4 h-4 text-orange-600" />
                <span className="text-muted-foreground">Visualizando datos archivados</span>
              </>
            ) : (
              <>
                <Calendar className="w-4 h-4 text-green-600" />
                <span className="text-muted-foreground">Visualizando datos actuales</span>
              </>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}