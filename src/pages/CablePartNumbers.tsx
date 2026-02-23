import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getDatabase, CablePartNumber, Terminal } from '@/lib/database';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export default function CablePartNumbers() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [cablePartNumbers, setCablePartNumbers] = useState<(CablePartNumber & { terminal_count?: number })[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCable, setEditingCable] = useState<CablePartNumber | null>(null);
  const [formData, setFormData] = useState({
    number: '',
    description: ''
  });

  useEffect(() => {
    if (user?.role !== 'master') {
      return;
    }
    loadCablePartNumbers();
  }, [user]);

  const loadCablePartNumbers = () => {
    const db = getDatabase();
    const result = db.exec(`
      SELECT c.*, COUNT(t.id) as terminal_count
      FROM cable_part_numbers c
      LEFT JOIN terminals t ON c.id = t.cable_part_number_id
      GROUP BY c.id
      ORDER BY c.number ASC
    `);

    if (result.length > 0) {
      const cableData = result[0].values.map(row => ({
        id: row[0] as number,
        number: row[1] as string,
        description: row[2] as string,
        created_at: row[3] as string,
        terminal_count: row[4] as number,
      }));
      setCablePartNumbers(cableData);
    }
  };

  const resetForm = () => {
    setFormData({
      number: '',
      description: ''
    });
    setEditingCable(null);
  };

  const handleEdit = (cable: CablePartNumber) => {
    setEditingCable(cable);
    setFormData({
      number: cable.number,
      description: cable.description || ''
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const db = getDatabase();
      
      if (editingCable) {
        // Update existing cable part number
        db.exec(`
          UPDATE cable_part_numbers SET
            number = ?, description = ?
          WHERE id = ?
        `, [formData.number, formData.description, editingCable.id]);
        
        toast({
          title: "Número de parte actualizado",
          description: "El número de parte del cable se ha actualizado correctamente"
        });
      } else {
        // Create new cable part number
        db.exec(`
          INSERT INTO cable_part_numbers (number, description)
          VALUES (?, ?)
        `, [formData.number, formData.description]);
        
        toast({
          title: "Número de parte creado",
          description: "El número de parte del cable se ha creado correctamente"
        });
      }
      
      loadCablePartNumbers();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      toast({
        title: "Error",
        description: "Ocurrió un error al guardar el número de parte",
        variant: "destructive"
      });
    }
  };

  const handleDelete = (id: number) => {
    if (confirm('¿Estás seguro de que deseas eliminar este número de parte?')) {
      try {
        const db = getDatabase();
        
        // Check if there are terminals for this cable part number
        const terminalCheck = db.exec(`SELECT COUNT(*) as count FROM terminals WHERE cable_part_number_id = ${id}`);
        const terminalCount = terminalCheck.length > 0 && terminalCheck[0].values.length > 0 
          ? terminalCheck[0].values[0][0] 
          : 0;
        
        if (terminalCount > 0) {
          toast({
            title: "No se puede eliminar",
            description: "Este número de parte tiene terminales asociadas. No se puede eliminar.",
            variant: "destructive"
          });
          return;
        }
        
        db.exec(`DELETE FROM cable_part_numbers WHERE id = ${id}`);
        loadCablePartNumbers();
        toast({
          title: "Número de parte eliminado",
          description: "El número de parte se ha eliminado correctamente"
        });
      } catch (error) {
        toast({
          title: "Error", 
          description: "No se pudo eliminar el número de parte",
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
        <h1 className="text-3xl font-bold">Números de Parte de Cable</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm}>
              <Plus className="w-4 h-4 mr-2" />
              Nuevo Número de Parte
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>
                {editingCable ? 'Editar Número de Parte' : 'Nuevo Número de Parte'}
              </DialogTitle>
              <DialogDescription>
                {editingCable ? 'Modifica los datos del número de parte' : 'Completa los datos para crear un nuevo número de parte de cable'}
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="number">Número de Parte del Cable *</Label>
                <Input
                  id="number"
                  value={formData.number}
                  onChange={(e) => setFormData(prev => ({ ...prev, number: e.target.value }))}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="description">Descripción</Label>
                <Input
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                />
              </div>

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingCable ? 'Actualizar' : 'Crear'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Números de Parte Registrados</CardTitle>
          <CardDescription>
            Gestiona los números de parte de cables y sus terminales asociadas
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Número de Parte</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Terminales</TableHead>
                <TableHead>Fecha de Creación</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cablePartNumbers.map(cable => (
                <TableRow key={cable.id}>
                  <TableCell className="font-medium">{cable.number}</TableCell>
                  <TableCell>{cable.description}</TableCell>
                  <TableCell>{cable.terminal_count} terminal(es)</TableCell>
                  <TableCell>{new Date(cable.created_at).toLocaleDateString()}</TableCell>
                  <TableCell>
                    <div className="flex space-x-2">
                      <Button size="sm" variant="outline" onClick={() => handleEdit(cable)}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDelete(cable.id)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}