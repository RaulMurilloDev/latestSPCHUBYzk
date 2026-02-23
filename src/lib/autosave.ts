// Auto-save and data integrity protection for Tauri desktop app

import { saveDatabase, getDatabase, uint8ArrayToBase64 } from './database';

/**
 * Synchronous version of uint8ArrayToBase64 for emergency saves
 */
function uint8ArrayToBase64Sync(bytes: Uint8Array): string {
  const CHUNK_SIZE = 0x8000; // 32KB chunks
  let result = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    result += String.fromCharCode.apply(null, chunk as unknown as number[]);
  }
  return btoa(result);
}

let autoSaveInterval: ReturnType<typeof setInterval> | null = null;
let lastSaveTime: Date | null = null;
let saveFailures = 0;
const MAX_FAILURES_BEFORE_ALERT = 3;

// Check if we're in Tauri
const checkIsTauri = (): boolean => {
  return typeof window !== 'undefined' && '__TAURI__' in window;
};

/**
 * Initialize auto-save system
 * - Periodic save every 30 seconds
 * - Save on visibility change (user switching apps)
 * - Save on beforeunload (app closing)
 */
export function initAutoSave(): void {
  console.log('🔄 Initializing auto-save system...');
  
  // Clear existing interval if any
  if (autoSaveInterval) {
    clearInterval(autoSaveInterval);
  }
  
  // Periodic save every 30 seconds
  autoSaveInterval = setInterval(async () => {
    await performAutoSave('periodic');
  }, 30000);
  
  // Save when user leaves/switches apps (visibility change)
  document.addEventListener('visibilitychange', handleVisibilityChange);
  
  // Save before app closes
  window.addEventListener('beforeunload', handleBeforeUnload);
  
  // For Tauri, also listen to close events
  if (checkIsTauri()) {
    setupTauriCloseHandler();
  }
  
  console.log('✅ Auto-save system initialized');
}

/**
 * Cleanup auto-save system
 */
export function cleanupAutoSave(): void {
  if (autoSaveInterval) {
    clearInterval(autoSaveInterval);
    autoSaveInterval = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('beforeunload', handleBeforeUnload);
}

/**
 * Perform auto-save with logging and error tracking
 */
async function performAutoSave(trigger: string): Promise<boolean> {
  try {
    const db = getDatabase();
    if (!db) {
      console.warn('⚠️ Auto-save skipped: database not initialized');
      return false;
    }
    
    await saveDatabase();
    lastSaveTime = new Date();
    saveFailures = 0;
    
    console.log(`✅ Auto-save completed (trigger: ${trigger}) at ${lastSaveTime.toLocaleTimeString()}`);
    
    // Store last save timestamp for verification
    localStorage.setItem('spc_last_save_time', lastSaveTime.toISOString());
    
    return true;
  } catch (error) {
    console.error(`❌ Auto-save failed (trigger: ${trigger}):`, error);
    saveFailures++;
    
    if (saveFailures >= MAX_FAILURES_BEFORE_ALERT) {
      // Emit custom event for UI to show warning
      window.dispatchEvent(new CustomEvent('spc-save-failure', { 
        detail: { failures: saveFailures, lastError: error } 
      }));
    }
    
    return false;
  }
}

/**
 * Handle visibility change (user switching apps)
 */
function handleVisibilityChange(): void {
  if (document.visibilityState === 'hidden') {
    console.log('📱 App hidden, saving...');
    performAutoSave('visibility-hidden');
  }
}

/**
 * Handle before unload (app/tab closing)
 */
function handleBeforeUnload(event: BeforeUnloadEvent): void {
  console.log('🚪 App closing, performing final save...');
  
  // Synchronous save for beforeunload
  try {
    const db = getDatabase();
    if (db) {
      const data = db.export();
      // Convert Uint8Array to base64 without stack overflow (chunk-based)
      const base64 = uint8ArrayToBase64Sync(data);
      localStorage.setItem('spc_database', base64);
      localStorage.setItem('spc_last_save_time', new Date().toISOString());
      console.log('✅ Emergency save to localStorage completed');
    }
  } catch (error) {
    console.error('❌ Emergency save failed:', error);
    // Show warning to user
    event.preventDefault();
    event.returnValue = 'Hay cambios sin guardar. ¿Seguro que deseas salir?';
  }
}

/**
 * Setup Tauri-specific close handler
 */
async function setupTauriCloseHandler(): Promise<void> {
  try {
    // @ts-ignore - Tauri API
    if (window.__TAURI__?.event) {
      // @ts-ignore
      const { listen } = window.__TAURI__.event;
      
      await listen('tauri://close-requested', async () => {
        console.log('🚪 Tauri close requested, saving...');
        await performAutoSave('tauri-close');
      });
      
      console.log('✅ Tauri close handler registered');
    }
  } catch (error) {
    console.warn('⚠️ Could not setup Tauri close handler:', error);
  }
}

/**
 * Get last save time
 */
export function getLastSaveTime(): Date | null {
  if (lastSaveTime) return lastSaveTime;
  
  const stored = localStorage.getItem('spc_last_save_time');
  if (stored) {
    return new Date(stored);
  }
  return null;
}

/**
 * Get save failure count
 */
export function getSaveFailures(): number {
  return saveFailures;
}

/**
 * Force an immediate save
 */
export async function forceSave(): Promise<boolean> {
  return performAutoSave('manual');
}

/**
 * Verify database integrity
 */
export async function verifyDatabaseIntegrity(): Promise<{ 
  isValid: boolean; 
  recordCount: number;
  lastSave: Date | null;
}> {
  try {
    const db = getDatabase();
    if (!db) {
      return { isValid: false, recordCount: 0, lastSave: null };
    }
    
    // Check if we can query the database
    const result = db.exec('SELECT COUNT(*) as count FROM legacy_measurements');
    const count = result.length > 0 ? result[0].values[0][0] as number : 0;
    
    return {
      isValid: true,
      recordCount: count,
      lastSave: getLastSaveTime()
    };
  } catch (error) {
    console.error('❌ Database integrity check failed:', error);
    return { isValid: false, recordCount: 0, lastSave: null };
  }
}
