import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, UserPlus } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { getDatabase } from '@/lib/database';
import { useToast } from '@/hooks/use-toast';

interface InitialSetupProps {
  onSetupComplete: () => void;
}

export function InitialSetup({ onSetupComplete }: InitialSetupProps) {
  const [username, setUsername] = useState('');
  const [clockNumber, setClockNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();

  const validateClockNumber = (number: string) => {
    return /^\d{8}$/.test(number);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // Validations
    if (!username.trim()) {
      setError('El nombre de usuario es requerido');
      setIsLoading(false);
      return;
    }

    if (!validateClockNumber(clockNumber)) {
      setError('El número de reloj debe tener exactamente 8 dígitos');
      setIsLoading(false);
      return;
    }

    if (password.length < 4) {
      setError('La contraseña debe tener al menos 4 caracteres');
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden');
      setIsLoading(false);
      return;
    }

    try {
      const db = getDatabase();
      
      // Insert the master user
      db.exec(`
        INSERT INTO users (username, clock_number, password, role) 
        VALUES (?, ?, ?, 'master')
      `, [username.trim(), clockNumber, password]);
      
      // Save database after INSERT
      const { saveDatabase } = await import('@/lib/database');
      await saveDatabase();

      toast({
        title: "Usuario Master creado",
        description: "El sistema ha sido configurado correctamente. Ahora puedes iniciar sesión."
      });

      onSetupComplete();
    } catch (err: any) {
      if (err.message.includes('UNIQUE constraint failed: users.username')) {
        setError('Este nombre de usuario ya existe');
      } else if (err.message.includes('UNIQUE constraint failed: users.clock_number')) {
        setError('Este número de reloj ya está registrado');
      } else {
        setError('Error al crear el usuario. Inténtalo de nuevo.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1">
          <CardTitle className="text-2xl text-center flex items-center justify-center space-x-2">
            <UserPlus className="w-6 h-6" />
            <span>Configuración Inicial</span>
          </CardTitle>
          <CardDescription className="text-center">
            Crea el primer usuario Master para comenzar a usar SPC Crimpado
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="username">Nombre de Usuario *</Label>
              <Input
                id="username"
                type="text"
                placeholder="Ingresa tu nombre de usuario"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="clockNumber">Número de Reloj *</Label>
              <Input
                id="clockNumber"
                type="text"
                placeholder="12345678 (8 dígitos)"
                value={clockNumber}
                onChange={(e) => {
                  const value = e.target.value.replace(/\D/g, '').slice(0, 8);
                  setClockNumber(value);
                }}
                maxLength={8}
                required
              />
              <p className="text-xs text-muted-foreground">
                Debe contener exactamente 8 dígitos
              </p>
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña *</Label>
              <Input
                id="password"
                type="password"
                placeholder="Ingresa tu contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar Contraseña *</Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Confirma tu contraseña"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>
            
            <Button 
              type="submit" 
              className="w-full" 
              disabled={isLoading}
            >
              {isLoading ? 'Creando usuario...' : 'Crear Usuario Master'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}