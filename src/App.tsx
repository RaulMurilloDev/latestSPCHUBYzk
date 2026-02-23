import React, { useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { initDatabase } from "./lib/database";
import { initAutoSave, cleanupAutoSave } from "./lib/autosave";
import { Login } from "./components/Login";
import { Layout } from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Standards from "./pages/Standards";
import CablePartNumbers from "./pages/CablePartNumbers";
import Terminals from "./pages/Terminals";
import Measurements from "./pages/Measurements";
import { Registros } from "./pages/Registros";
import Users from "./pages/Users";
import Settings from "./pages/Settings";
import SPCAnalysis from "./pages/SPCAnalysis";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function AppContent() {
  const { user, isLoading } = useAuth();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg">Cargando...</div>
      </div>
    );
  }

  if (!user) {
    return <Login />;
  }

  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="spc-analysis" element={<SPCAnalysis />} />
        <Route path="standards" element={<Standards />} />
        <Route path="cable-part-numbers" element={<CablePartNumbers />} />
        <Route path="terminals" element={<Terminals />} />
        <Route path="measurements" element={<Measurements />} />
        <Route path="registros" element={<Registros />} />
        <Route path="users" element={<Users />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}


function App() {
  const [dbInitialized, setDbInitialized] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    const initDB = async () => {
      try {
        await initDatabase();
        // Initialize auto-save system after database is ready
        initAutoSave();
        setDbInitialized(true);
      } catch (error) {
        console.error('Database initialization error:', error);
        setDbError('Error al inicializar la base de datos');
      }
    };
    
    initDB();
    
    // Cleanup on unmount
    return () => {
      cleanupAutoSave();
    };
  }, []);

  if (dbError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="text-red-500 mb-4">❌</div>
          <p className="text-muted-foreground">{dbError}</p>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded"
          >
            Recargar
          </button>
        </div>
      </div>
    );
  }

  if (!dbInitialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Inicializando base de datos...</p>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <AuthProvider>
            <BrowserRouter>
              <AppContent />
            </BrowserRouter>
          </AuthProvider>
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
