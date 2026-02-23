import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, getDatabase } from '@/lib/database';

interface AuthContextType {
  user: User | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for stored user session
    try {
      const storedUser = localStorage.getItem('spc_user');
      if (storedUser) {
        const parsedUser = JSON.parse(storedUser);
        // Validate user object structure
        if (parsedUser && parsedUser.id && parsedUser.username) {
          setUser(parsedUser);
        } else {
          localStorage.removeItem('spc_user');
        }
      }
    } catch (error) {
      console.error('Error parsing stored user:', error);
      localStorage.removeItem('spc_user');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const db = getDatabase();
      const result = db.exec(
        `SELECT id, username, clock_number, role, created_at FROM users WHERE username = ? AND password = ?`,
        [username, password]
      );

      if (result.length > 0 && result[0].values.length > 0) {
        const userData = result[0].values[0];
        const loggedUser: User = {
          id: userData[0] as number,
          username: userData[1] as string,
          clock_number: userData[2] as string,
          role: userData[3] as 'master' | 'supervisor' | 'inspector',
          created_at: userData[4] as string,
        };

        setUser(loggedUser);
        localStorage.setItem('spc_user', JSON.stringify(loggedUser));
        return true;
      }
      return false;
    } catch (error) {
      console.error('Login error:', error);
      return false;
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('spc_user');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}