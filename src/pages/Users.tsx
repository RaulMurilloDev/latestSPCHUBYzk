import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { getDatabase, User } from '@/lib/database';
import { Plus, Edit, Trash2, UserPlus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

export default function Users() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formData, setFormData] = useState({
    username: '',
    clockNumber: '',
    password: '',
    role: 'inspector' as 'master' | 'supervisor' | 'inspector'
  });

  const loadUsers = useCallback(() => {
    if (!user || !['master', 'supervisor'].includes(user.role)) {
      return;
    }
    
    try {
      const db = getDatabase();
      
      // Supervisor solo ve inspectores, master ve todos
      const roleFilter = user.role === 'supervisor' 
        ? "WHERE role = 'inspector'" 
        : "";
      
      const result = db.exec(`
        SELECT id, username, clock_number, role, created_at
        FROM users 
        ${roleFilter}
        ORDER BY created_at DESC
      `);

      if (result.length > 0) {
        const usersData = result[0].values.map(row => ({
          id: row[0] as number,
          username: row[1] as string,
          clock_number: row[2] as string,
          role: row[3] as 'master' | 'supervisor' | 'inspector',
          created_at: row[4] as string,
        })) as User[];
        setUsers(usersData);
      } else {
        setUsers([]);
      }
    } catch (error) {
      console.error('Error loading users:', error);
      toast({
        title: "Error",
        description: "No se pudieron cargar los usuarios",
        variant: "destructive"
      });
    }
  }, [user?.role, toast]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const resetForm = () => {
    setFormData({
      username: '',
      clockNumber: '',
      password: '',
      role: 'inspector'
    });
    setEditingUser(null);
  };

  const handleEdit = (userToEdit: User) => {
    setEditingUser(userToEdit);
    setFormData({
      username: userToEdit.username,
      clockNumber: userToEdit.clock_number,
      password: '',
      role: userToEdit.role
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    try {
      const db = getDatabase();
      
      if (editingUser) {
        // Update existing user
        if (formData.password) {
          db.exec(`
            UPDATE users SET username = ?, password = ?, role = ? WHERE id = ?
          `, [formData.username, formData.password, formData.role, editingUser.id]);
        } else {
          db.exec(`
            UPDATE users SET username = ?, role = ? WHERE id = ?
          `, [formData.username, formData.role, editingUser.id]);
        }
        
        // Save database after UPDATE
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        toast({
          title: "Usuario actualizado",
          description: "El usuario se ha actualizado correctamente"
        });
      } else {
        // Create new user - check permissions
        if (user?.role === 'supervisor' && (formData.role === 'master' || formData.role === 'supervisor')) {
          toast({
            title: "Error",
            description: "Los supervisores no pueden crear usuarios Master o Supervisor",
            variant: "destructive"
          });
          return;
        }
        
        // Check if username or clock number already exists
        const existingUser = db.exec(`SELECT id FROM users WHERE username = ? OR clock_number = ?`, [formData.username, formData.clockNumber]);
        if (existingUser.length > 0 && existingUser[0].values.length > 0) {
          toast({
            title: "Error",
            description: "Ya existe un usuario con ese nombre o número de reloj",
            variant: "destructive"
          });
          return;
        }

        // Validate clock number format
        if (!/^\d{8}$/.test(formData.clockNumber)) {
          toast({
            title: "Error",
            description: "El número de reloj debe tener exactamente 8 dígitos",
            variant: "destructive"
          });
          return;
        }

        db.exec(`
          INSERT INTO users (username, clock_number, password, role) VALUES (?, ?, ?, ?)
        `, [formData.username, formData.clockNumber, formData.password, formData.role]);
        
        // Save database after INSERT
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        toast({
          title: "Usuario creado",
          description: "El usuario se ha creado correctamente"
        });
      }
      
      loadUsers();
      setIsDialogOpen(false);
      resetForm();
    } catch (error) {
      toast({
        title: "Error",
        description: "Ocurrió un error al guardar el usuario",
        variant: "destructive"
      });
    }
  };

  const handleDelete = async (id: number) => {
    if (id === user?.id) {
      toast({
        title: "Error",
        description: "No puedes eliminar tu propio usuario",
        variant: "destructive"
      });
      return;
    }

    if (confirm('¿Estás seguro de que deseas eliminar este usuario?')) {
      try {
        const db = getDatabase();
        db.exec('DELETE FROM users WHERE id = ?', [id]);
        
        // Save database after DELETE
        const { saveDatabase } = await import('@/lib/database');
        await saveDatabase();
        
        loadUsers();
        toast({
          title: "Usuario eliminado",
          description: "El usuario se ha eliminado correctamente"
        });
      } catch (error) {
        toast({
          title: "Error",
          description: "No se pudo eliminar el usuario",
          variant: "destructive"
        });
      }
    }
  };

  if (!user || !['master', 'supervisor'].includes(user.role)) {
    return null;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-foreground">Gestión de Usuarios</h1>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button onClick={resetForm} className="bg-primary hover:bg-primary/90">
              <UserPlus className="w-4 h-4 mr-2" />
              Nuevo Usuario
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}
              </DialogTitle>
              <DialogDescription>
                {editingUser ? 'Modifica los datos del usuario' : 'Completa los datos para crear un nuevo usuario'}
              </DialogDescription>
            </DialogHeader>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Nombre de Usuario *</Label>
                <Input
                  id="username"
                  value={formData.username}
                  onChange={(e) => setFormData(prev => ({ ...prev, username: e.target.value }))}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="clockNumber">Número de Reloj *</Label>
                <Input
                  id="clockNumber"
                  type="text"
                  value={formData.clockNumber}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, '').slice(0, 8);
                    setFormData(prev => ({ ...prev, clockNumber: value }));
                  }}
                  maxLength={8}
                  placeholder="12345678 (8 dígitos)"
                  required={!editingUser}
                  disabled={!!editingUser} // No permitir cambiar el número de reloj en edición
                />
                {editingUser && (
                  <p className="text-xs text-muted-foreground">
                    El número de reloj no se puede modificar
                  </p>
                )}
                {!editingUser && (
                  <p className="text-xs text-muted-foreground">
                    Debe contener exactamente 8 dígitos
                  </p>
                )}
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password">
                  {editingUser ? 'Nueva Contraseña (dejar vacío para mantener actual)' : 'Contraseña *'}
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  required={!editingUser}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="role">Rol *</Label>
                <Select 
                  value={formData.role} 
                  onValueChange={(value) => setFormData(prev => ({ ...prev, role: value as 'master' | 'supervisor' | 'inspector' }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {user?.role === 'master' && <SelectItem value="master">Master</SelectItem>}
                    {user?.role === 'master' && <SelectItem value="supervisor">Supervisor</SelectItem>}
                    <SelectItem value="inspector">Inspector</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit">
                  {editingUser ? 'Actualizar' : 'Crear'} Usuario
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Card className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-foreground">Usuarios Registrados</CardTitle>
          <CardDescription className="text-muted-foreground">
            Lista de todos los usuarios del sistema
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-foreground">Usuario</TableHead>
                <TableHead className="text-foreground">Número de Reloj</TableHead>
                <TableHead className="text-foreground">Rol</TableHead>
                <TableHead className="text-foreground">Fecha de Creación</TableHead>
                <TableHead className="text-foreground">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((userItem) => (
                <TableRow key={userItem.id}>
                  <TableCell className="font-medium text-foreground">{userItem.username}</TableCell>
                  <TableCell className="text-muted-foreground">{userItem.clock_number}</TableCell>
                  <TableCell>
                    <Badge variant={
                      userItem.role === 'master' ? 'default' : 
                      userItem.role === 'supervisor' ? 'outline' : 'secondary'
                    }>
                      {userItem.role === 'master' ? 'Master' : 
                       userItem.role === 'supervisor' ? 'Supervisor' : 'Inspector'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {format(new Date(userItem.created_at), 'dd/MM/yyyy HH:mm', { locale: es })}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(userItem)}
                      >
                        <Edit className="w-4 h-4" />
                      </Button>
                      {userItem.id !== user?.id && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(userItem.id)}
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
        </CardContent>
      </Card>
    </div>
  );
}