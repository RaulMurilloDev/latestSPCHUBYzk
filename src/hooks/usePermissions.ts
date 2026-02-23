import { useAuth } from '@/contexts/AuthContext';

export function usePermissions() {
  const { user } = useAuth();

  const permissions = {
    // Configuration access
    canAccessSettings: user?.role === 'master',
    canAccessSPCConfiguration: user?.role === 'master',
    
    // User management
    canManageUsers: user?.role === 'master' || user?.role === 'supervisor',
    canCreateMasterUsers: user?.role === 'master',
    canCreateSupervisorUsers: user?.role === 'master',
    
    // Standards management
    canAccessStandards: user?.role === 'master' || user?.role === 'supervisor',
    
    // Data management
    canDeleteOutOfSpecData: user?.role === 'supervisor',
    canDeleteAnyData: user?.role === 'master',
    
    // General access
    canAccessMeasurements: true, // All roles
    canAccessDashboard: true, // All roles
    canAccessSPCAnalysis: true, // All roles
    canAccessRegistros: true, // All roles
  };

  return permissions;
}