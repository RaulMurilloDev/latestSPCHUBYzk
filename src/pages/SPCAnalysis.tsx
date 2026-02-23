import React, { useState, useEffect, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  ReferenceLine,
  Legend
} from 'recharts';
import { getDatabase, Standard, LegacyMeasurement as Measurement, CorrectiveAction, calculateStatistics } from '@/lib/database';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { es } from 'date-fns/locale';
import { RotateCcw, BarChart3, Download, Search } from 'lucide-react';
import { generatePDFReport } from '@/lib/pdfExport';
import { toast } from 'sonner';

export default function SPCAnalysis() {
  const [standards, setStandards] = useState<Standard[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [selectedStandardId, setSelectedStandardId] = useState<number | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [chartData, setChartData] = useState<any[]>([]);
  const [standardMeasurements, setStandardMeasurements] = useState<Measurement[]>([]);
  const [correctiveActions, setCorrectiveActions] = useState<any[]>([]);
  const [selectedStandard, setSelectedStandard] = useState<Standard | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [hasGeneratedChart, setHasGeneratedChart] = useState(false);

  // Generar opciones de meses (últimos 12 meses)
  const generateMonthOptions = () => {
    const months = [];
    const currentDate = new Date();
    
    for (let i = 0; i < 12; i++) {
      const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
      const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const label = format(date, 'MMMM yyyy', { locale: es });
      months.push({ value, label });
    }
    
    return months;
  };

  const monthOptions = generateMonthOptions();

  useEffect(() => {
    loadStandards();
  }, []);

  const loadStandards = () => {
    const db = getDatabase();
    
    const standardsResult = db.exec(`
      SELECT id, number, terminal_number, applicator, ms, caliber, ch_nominal, ch_tolerance_low, ch_tolerance_high,
             cw_nominal, cw_tolerance_low, cw_tolerance_high, tension_min_nominal, tension_unit, created_at
      FROM standards ORDER BY number
    `);
    
    if (standardsResult.length > 0) {
      const standardsData = standardsResult[0].values.map(row => ({
        id: row[0] as number,
        number: row[1] as string,
        terminal_number: row[2] as string,
        applicator: row[3] as string,
        ms: row[4] as string,
        caliber: row[5] as string,
        ch_nominal: row[6] as number,
        ch_tolerance_low: row[7] as number,
        ch_tolerance_high: row[8] as number,
        cw_nominal: row[9] as number,
        cw_tolerance_low: row[10] as number,
        cw_tolerance_high: row[11] as number,
        tension_min_nominal: row[12] as number,
        tension_unit: row[13] as 'newtons' | 'kgf',
        created_at: row[14] as string,
      })) as Standard[];
      setStandards(standardsData);
    }
  };

  // Filtrar estándares basado en la búsqueda
  const filteredStandards = useMemo(() => {
    if (!searchTerm.trim()) return standards;
    
    const search = searchTerm.toLowerCase();
    return standards.filter(standard => 
      standard.number.toLowerCase().includes(search) ||
      standard.terminal_number.toLowerCase().includes(search) ||
      standard.applicator.toLowerCase().includes(search) ||
      standard.ms.toLowerCase().includes(search) ||
      standard.caliber.toLowerCase().includes(search) ||
      standard.ch_nominal.toString().includes(search) ||
      standard.cw_nominal.toString().includes(search) ||
      standard.tension_min_nominal.toString().includes(search) ||
      standard.tension_unit.toLowerCase().includes(search)
    );
  }, [standards, searchTerm]);

  const generateAnalysis = async () => {
    if (!selectedStandardId || !selectedMonth) {
      toast.error('Selecciona un estándar y un mes');
      return;
    }

    setIsLoading(true);

    try {
      const db = getDatabase();
      const standard = standards.find(s => s.id === selectedStandardId);
      if (!standard) return;

      setSelectedStandard(standard);

      // Calcular fechas del mes seleccionado
      const [year, month] = selectedMonth.split('-');
      const startDate = new Date(parseInt(year), parseInt(month) - 1, 1);
      const endDate = endOfMonth(startDate);

      const monthStart = startDate.toISOString();
      const monthEnd = endDate.toISOString();

      // Cargar mediciones del mes seleccionado (try new table first, then legacy)
      let measurementsResult = db.exec(`
        SELECT m.id, m.terminal_id as standard_id, m.ch_conductor_value as ch_value, 
               m.cw_conductor_value as cw_value, m.tension_value, 
               m.status, m.measured_at, m.measured_by
        FROM measurements m
        WHERE m.terminal_id = ${selectedStandardId}
          AND m.measured_at >= '${monthStart}' 
          AND m.measured_at <= '${monthEnd}'
        ORDER BY m.measured_at ASC
      `);
      
      // If no results in new table, try legacy measurements
      if (measurementsResult.length === 0) {
        measurementsResult = db.exec(`
          SELECT m.id, m.standard_id, m.ch_value, m.cw_value, m.tension_value, 
                 m.status, m.measured_at, m.measured_by
          FROM legacy_measurements m
          WHERE m.standard_id = ${selectedStandardId}
            AND m.measured_at >= '${monthStart}' 
            AND m.measured_at <= '${monthEnd}'
          ORDER BY m.measured_at ASC
        `);
      }

      let measurements: Measurement[] = [];
      if (measurementsResult.length > 0) {
        measurements = measurementsResult[0].values.map(row => ({
          id: row[0] as number,
          standard_id: row[1] as number,
          ch_value: row[2] as number,
          cw_value: row[3] as number,
          tension_value: row[4] as number,
          status: row[5] as string,
          measured_at: row[6] as string,
          measured_by: row[7] as number,
        }));
      }

      setStandardMeasurements(measurements);

      // Preparar datos para el gráfico
      const chartData = measurements.map((m, index) => ({
        key: `measurement-${m.id}-${index}`, // Add unique key
        index: index + 1,
        date: format(new Date(m.measured_at), 'dd/MM'),
        ch_value: m.ch_value,
        cw_value: m.cw_value,
        tension_value: m.tension_value,
        status: m.status
      }));

      setChartData(chartData);

      // Cargar acciones correctivas del período (try both new and legacy tables)
      let actionsResult = db.exec(`
        SELECT ca.id, ca.measurement_id, ca.description, ca.created_at, ca.triggered_by_rule, ca.rule_description, 
               ca.created_by, u.clock_number, u.username as user_name, 'measurements' as source_table
        FROM corrective_actions ca
        JOIN measurements m ON ca.measurement_id = m.id
        LEFT JOIN users u ON ca.created_by = u.id
        WHERE m.terminal_id = ${selectedStandardId}
          AND ca.created_at >= '${monthStart}' 
          AND ca.created_at <= '${monthEnd}'
        
        UNION ALL
        
        SELECT ca.id, ca.measurement_id, ca.description, ca.created_at, ca.triggered_by_rule, ca.rule_description, 
               ca.created_by, u.clock_number, u.username as user_name, 'legacy_measurements' as source_table
        FROM corrective_actions ca
        JOIN legacy_measurements m ON ca.measurement_id = m.id
        LEFT JOIN users u ON ca.created_by = u.id
        WHERE m.standard_id = ${selectedStandardId}
          AND ca.created_at >= '${monthStart}' 
          AND ca.created_at <= '${monthEnd}'
        
        ORDER BY 4 ASC
      `);
      
      let actions: any[] = [];
      if (actionsResult.length > 0) {
        actions = actionsResult[0].values.map(row => ({
          id: row[0] as number,
          measurement_id: row[1] as number,
          description: row[2] as string,
          created_at: row[3] as string,
          triggered_by_rule: row[4] as string,
          rule_description: row[5] as string,
          created_by: row[6] as number,
          clock_number: row[7] as string,
          user_name: row[8] as string,
          source_table: row[9] as string
        }));
      }

      setCorrectiveActions(actions);
      setHasGeneratedChart(true);

      toast.success(`Análisis generado: ${measurements.length} mediciones encontradas`);

    } catch (error) {
      console.error('Error generating analysis:', error);
      toast.error('Error al generar el análisis');
    } finally {
      setIsLoading(false);
    }
  };

  const resetAnalysis = () => {
    setSelectedStandardId(null);
    setSelectedMonth('');
    setSearchTerm('');
    setChartData([]);
    setStandardMeasurements([]);
    setCorrectiveActions([]);
    setSelectedStandard(null);
    setHasGeneratedChart(false);
  };

  const handleExportPDF = async () => {
    if (!selectedStandardId || !selectedMonth) return;

    setIsExporting(true);
    try {
      const [year, month] = selectedMonth.split('-');
      const monthName = monthOptions.find(m => m.value === selectedMonth)?.label || selectedMonth;
      
      await generatePDFReport(selectedStandardId, monthName.split(' ')[0], parseInt(year), 'spc-chart');
      toast.success('Reporte PDF generado exitosamente');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Error generando el reporte PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const getChartDomain = (data: any[], standard: Standard | null) => {
    if (data.length === 0 || !standard) return [0, 10];
    
    const values = data.map(d => d.ch_value);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    
    // Calculate range between tolerance limits
    const toleranceRange = standard.ch_tolerance_high - standard.ch_tolerance_low;
    
    // Total domain should be 2x the tolerance range (so limits cover 50% of visible area)
    const totalRange = toleranceRange * 2;
    
    // Center the domain around the nominal value
    const center = standard.ch_nominal;
    const domainMin = center - totalRange / 2;
    const domainMax = center + totalRange / 2;
    
    // Ensure all data points are visible with some padding
    const adjustedMin = Math.min(domainMin, minValue - 0.2);
    const adjustedMax = Math.max(domainMax, maxValue + 0.2);
    
    return [adjustedMin, adjustedMax];
  };

  const getTensionChartDomain = (data: any[], standard: Standard | null) => {
    if (data.length === 0 || !standard) return [0, 100];
    
    const values = data.map(d => d.tension_value);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    
    // Calculate a range that makes the data visible and provides context
    const dataRange = maxValue - minValue;
    
    // If there's minimal variation, use a fixed range
    const effectiveRange = dataRange < 5 ? 10 : dataRange;
    
    // Total domain should be 2x the data range (so data covers 50% of visible area)
    const totalRange = effectiveRange * 2;
    
    // Center around the middle of the data, but ensure minimum is visible
    const center = (maxValue + Math.max(minValue, standard.tension_min_nominal)) / 2;
    const domainMin = Math.max(0, center - totalRange / 2);
    const domainMax = center + totalRange / 2;
    
    // Ensure minimum reference line and all data points are visible
    const adjustedMin = Math.max(0, Math.min(domainMin, standard.tension_min_nominal - 5, minValue - 5));
    const adjustedMax = Math.max(domainMax, maxValue + 10);
    
    return [adjustedMin, adjustedMax];
  };

  const getStatusBadge = (triggeredByRule?: string) => {
    if (!triggeredByRule) {
      return <Badge variant="secondary">Manual</Badge>;
    }
    
    if (triggeredByRule.includes('AIAG')) {
      return <Badge variant="destructive">Regla AIAG/WECO</Badge>;
    }
    
    if (triggeredByRule.includes('USCAR21')) {
      return <Badge variant="destructive">Capacidad USCAR21</Badge>;
    }
    
    if (triggeredByRule.includes('TOLERANCE')) {
      return <Badge variant="destructive">Fuera de Tolerancia</Badge>;
    }
    
    return <Badge variant="secondary">{triggeredByRule}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Análisis SPC</h1>
          <p className="text-muted-foreground">Selecciona un estándar y período para generar el análisis completo</p>
        </div>
        
        {hasGeneratedChart && (
          <div className="flex gap-2">
            <Button 
              onClick={handleExportPDF} 
              disabled={isExporting}
              variant="outline"
            >
              <Download className="w-4 h-4 mr-2" />
              {isExporting ? 'Generando...' : 'Exportar PDF'}
            </Button>
            <Button onClick={resetAnalysis} variant="outline">
              <RotateCcw className="w-4 h-4 mr-2" />
              Reiniciar
            </Button>
          </div>
        )}
      </div>

      {!hasGeneratedChart ? (
        // Formulario de selección
        <Card className="max-w-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5" />
              Configurar Análisis
            </CardTitle>
            <CardDescription>
              Selecciona el estándar y el período para generar el gráfico de control
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="search">Buscar Terminal/Estándar</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="search"
                    placeholder="Buscar por número, terminal, aplicador, MS, calibre..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-10"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Puedes buscar por cualquier campo: número de estándar, terminal, aplicador, MS, calibre, etc.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="standard">Seleccionar Estándar</Label>
                <Select 
                  value={selectedStandardId?.toString() || ""} 
                  onValueChange={(value) => setSelectedStandardId(parseInt(value))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={
                      filteredStandards.length === 0 && searchTerm ? 
                      "No se encontraron resultados" : 
                      "Selecciona un estándar"
                    } />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredStandards.map(standard => (
                      <SelectItem key={standard.id} value={standard.id.toString()}>
                        <div className="flex flex-col space-y-1">
                          <div className="font-medium">
                            {standard.number} - {standard.terminal_number}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {standard.applicator} | {standard.ms} | {standard.caliber}
                          </div>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {searchTerm && (
                  <p className="text-xs text-muted-foreground">
                    {filteredStandards.length} resultado(s) encontrado(s)
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="month">Período (Mes)</Label>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un mes" />
                </SelectTrigger>
                <SelectContent>
                  {monthOptions.map(option => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Button 
              onClick={generateAnalysis} 
              disabled={!selectedStandardId || !selectedMonth || isLoading}
              className="w-full"
            >
              {isLoading ? 'Generando Análisis...' : 'Generar Análisis SPC'}
            </Button>
          </CardContent>
        </Card>
      ) : (
        // Resultados del análisis
        <div className="space-y-6">
          {/* Información del análisis */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-xl">
                    {selectedStandard?.number} - {selectedStandard?.terminal_number}
                  </CardTitle>
                  <CardDescription>
                    Período: {monthOptions.find(m => m.value === selectedMonth)?.label} | {standardMeasurements.length} mediciones
                  </CardDescription>
                </div>
                <Badge variant="secondary" className="text-base">
                  Análisis Completo
                </Badge>
              </div>
            </CardHeader>
          </Card>

          {/* SPC Charts - Full Width Stacked */}
          <div className="space-y-6">
            {/* CH Conductor Chart */}
            <Card>
              <CardHeader>
                <CardTitle>Control Estadístico - Altura de Crimpado (CH) Conductor</CardTitle>
              </CardHeader>
              <CardContent>
              <div id="spc-chart-ch" className="h-64 mb-6">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ right: 30 }}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" fontSize={12} />
                      <YAxis 
                        fontSize={12} 
                        domain={getChartDomain(chartData, selectedStandard)}
                        tickFormatter={(value) => value.toFixed(2)}
                      />
                      <Tooltip 
                        formatter={(value, name) => [
                          typeof value === 'number' ? value.toFixed(2) : value, 
                          name === 'ch_value' ? 'CH Value' : name
                        ]}
                      />
                      <Legend 
                        align="right" 
                        verticalAlign="middle" 
                        layout="vertical"
                        wrapperStyle={{ paddingLeft: '10px' }}
                      />
                      {selectedStandard && (
                        <>
                          <ReferenceLine
                          y={selectedStandard.ch_tolerance_high} 
                          stroke="red" 
                          strokeDasharray="5 5" 
                          label="LSC"
                        />
                        <ReferenceLine 
                          y={selectedStandard.ch_tolerance_low} 
                          stroke="red" 
                          strokeDasharray="5 5" 
                          label="LIC"
                        />
                        <ReferenceLine 
                          y={selectedStandard.ch_nominal} 
                          stroke="green" 
                          strokeDasharray="3 3" 
                          label="Nominal"
                        />
                      </>
                    )}
                    <Line 
                      key="ch-measurements-line"
                      type="monotone" 
                      dataKey="ch_value"
                      name="CH Conductor"
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2}
                      dot={(props: any) => {
                        const { cx, cy, payload, index } = props;
                        const isOutOfTol = payload.status === 'out_of_tol';
                        return (
                          <circle
                            key={`dot-${payload.key || index}`}
                            cx={cx}
                            cy={cy}
                            r={4}
                            fill={isOutOfTol ? 'red' : 'hsl(var(--primary))'}
                            strokeWidth={2}
                            stroke={isOutOfTol ? 'darkred' : 'hsl(var(--primary))'}
                          />
                        );
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              
              {/* Estadísticas */}
              {standardMeasurements.length > 0 && (
                <div className="grid grid-cols-4 gap-4 text-base border-t pt-4">
                  {(() => {
                    const stats = calculateStatistics(standardMeasurements);
                    return (
                      <>
                        <div>
                          <Label className="text-muted-foreground">Cp</Label>
                          <p className="font-semibold text-lg">{stats.cp.toFixed(2)}</p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground">Cpk</Label>
                          <p className="font-semibold text-lg">{stats.cpk.toFixed(2)}</p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground">Pp</Label>
                          <p className="font-semibold text-lg">{stats.pp.toFixed(2)}</p>
                        </div>
                        <div>
                          <Label className="text-muted-foreground">Ppk</Label>
                          <p className="font-semibold text-lg">{stats.ppk.toFixed(2)}</p>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Tension Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Control Estadístico - Tensión</CardTitle>
            </CardHeader>
            <CardContent>
              <div id="spc-chart-tension" className="h-64 mb-6">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ right: 30 }}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" fontSize={12} />
                    <YAxis 
                      fontSize={12}
                      domain={getTensionChartDomain(chartData, selectedStandard)}
                      tickFormatter={(value) => value.toFixed(1)}
                    />
                    <Tooltip 
                      formatter={(value, name) => [
                        typeof value === 'number' ? value.toFixed(1) : value, 
                        'Tensión'
                      ]}
                    />
                    <Legend 
                      align="right" 
                      verticalAlign="middle" 
                      layout="vertical"
                      wrapperStyle={{ paddingLeft: '10px' }}
                    />
                    {selectedStandard && (
                      <ReferenceLine 
                        y={selectedStandard.tension_min_nominal} 
                        stroke="#22c55e" 
                        strokeWidth={2}
                        strokeDasharray="5 5" 
                        label={{ value: 'Mínimo', position: 'right', fill: '#22c55e', fontSize: 12 }}
                      />
                    )}
                    <Line 
                      key="tension-measurements-line"
                      type="monotone" 
                      dataKey="tension_value"
                      name="Tensión"
                      stroke="hsl(var(--primary))" 
                      strokeWidth={2}
                      dot={(props: any) => {
                        const { cx, cy, payload, index } = props;
                        return (
                          <circle
                            key={`tension-dot-${payload.key || index}`}
                            cx={cx}
                            cy={cy}
                            r={4}
                            fill="hsl(var(--primary))"
                            strokeWidth={2}
                            stroke="hsl(var(--primary))"
                          />
                        );
                      }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Acciones Correctivas */}
          <Card>
            <CardHeader>
              <CardTitle>Acciones Correctivas del Período</CardTitle>
              <CardDescription>
                {correctiveActions.length > 0 
                  ? `${correctiveActions.length} acciones registradas en este período`
                  : 'No hay acciones correctivas registradas en este período'
                }
              </CardDescription>
            </CardHeader>
            <CardContent>
              {correctiveActions.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <BarChart3 className="w-12 h-12 mx-auto mb-4 opacity-50" />
                  <p>No se registraron acciones correctivas en este período</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {correctiveActions.map((action, index) => (
                    <div key={action.id} className="flex items-start space-x-4 p-4 bg-muted rounded-md">
                      <div className="flex-shrink-0">
                        <div className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-sm font-semibold">
                          {index + 1}
                        </div>
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="font-semibold">Acción Correctiva #{action.id}</p>
                          {getStatusBadge(action.triggered_by_rule)}
                        </div>
                        <p className="text-foreground">{action.description}</p>
                        {action.rule_description && (
                          <p className="text-sm text-muted-foreground italic">
                            Regla: {action.rule_description}
                          </p>
                        )}
                        <div className="text-sm text-muted-foreground space-y-1">
                          <p>
                            Registrada: {format(new Date(action.created_at), 'dd/MM/yyyy HH:mm', { locale: es })}
                          </p>
                          {(action.clock_number || action.user_name) && (
                            <p>
                              Operador: {action.clock_number ? `#${action.clock_number}` : ''} {action.user_name || 'Usuario desconocido'}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}