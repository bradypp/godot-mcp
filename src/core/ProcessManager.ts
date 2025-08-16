/**
 * Process management utilities
 * Handles active Godot processes and their lifecycle with proper cross-platform support
 */

import { spawn, ChildProcess } from 'child_process';
import { platform } from 'os';
import { logDebug, logError } from '../utils/Logger';

export interface GodotProcess {
  id: string;
  pid: number;
  process: ChildProcess;
  output: string[];
  errors: string[];
  startTime: Date;
  projectPath: string;
  scene?: string;
  isTerminating: boolean;
}

export interface ProcessTerminationResult {
  success: boolean;
  output: string[];
  errors: string[];
  message: string;
}

// Process registry with unique IDs
const processRegistry = new Map<string, GodotProcess>();

/**
 * Generate a unique process ID
 */
const generateProcessId = (): string => {
  return `godot_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

/**
 * Get the currently active Godot process
 */
export const getActiveProcess = (): GodotProcess | null => {
  // Return the most recently started process
  const processes = Array.from(processRegistry.values());
  return processes.length > 0 ? processes[processes.length - 1] : null;
};

/**
 * Get all active processes
 */
export const getAllActiveProcesses = (): GodotProcess[] => {
  return Array.from(processRegistry.values());
};

/**
 * Get a specific process by ID
 */
export const getProcessById = (id: string): GodotProcess | null => {
  return processRegistry.get(id) || null;
};

/**
 * Check if there's an active Godot process
 */
export const hasActiveProcess = (): boolean => {
  return processRegistry.size > 0;
};

/**
 * Get process count
 */
export const getProcessCount = (): number => {
  return processRegistry.size;
};

/**
 * Cross-platform process termination
 */
const terminateProcessCrossPlatform = async (process: GodotProcess): Promise<boolean> => {
  const { process: childProcess, pid } = process;
  
  try {
    // Mark as terminating to prevent race conditions
    process.isTerminating = true;
    
    // First try graceful termination
    if (platform() === 'win32') {
      // Windows: Use taskkill for more reliable termination
      const { spawn: spawnTaskkill } = require('child_process');
      const taskkill = spawnTaskkill('taskkill', ['/PID', pid.toString(), '/F', '/T'], {
        stdio: 'pipe',
        windowsHide: true
      });
      
      return new Promise((resolve) => {
        taskkill.on('close', (code: number) => {
          resolve(code === 0);
        });
        
        taskkill.on('error', () => {
          resolve(false);
        });
        
        // Fallback timeout
        setTimeout(() => resolve(false), 5000);
      });
    } else {
      // Unix-like systems: Use SIGTERM then SIGKILL
      return new Promise((resolve) => {
        let terminated = false;
        
                 const forceKill = () => {
           if (!terminated) {
             try {
               childProcess.kill('SIGKILL');
               terminated = true;
               resolve(true);
             } catch (err) {
               terminated = true;
               resolve(false);
             }
           }
         };
        
        try {
          childProcess.kill('SIGTERM');
          
          // Wait for graceful termination
          setTimeout(() => {
            if (!terminated) {
              forceKill();
            }
          }, 3000);
          
          childProcess.on('exit', () => {
            if (!terminated) {
              terminated = true;
              resolve(true);
            }
          });
          
          childProcess.on('error', () => {
            if (!terminated) {
              terminated = true;
              resolve(false);
            }
          });
        } catch (err) {
          forceKill();
        }
      });
    }
  } catch (err) {
    logError(`Failed to terminate process ${pid}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    return false;
  }
};

/**
 * Stop a specific Godot process by ID
 */
export const stopProcessById = async (id: string): Promise<ProcessTerminationResult | null> => {
  const process = processRegistry.get(id);
  if (!process) {
    return {
      success: false,
      output: [],
      errors: [],
      message: `Process with ID ${id} not found`
    };
  }
  
  return await stopProcess(process);
};

/**
 * Stop the currently active Godot process
 */
export const stopActiveProcess = async (): Promise<ProcessTerminationResult | null> => {
  const activeProcess = getActiveProcess();
  if (!activeProcess) {
    return {
      success: false,
      output: [],
      errors: [],
      message: 'No active Godot process to stop'
    };
  }
  
  return await stopProcess(activeProcess);
};

/**
 * Stop all active Godot processes
 */
export const stopAllProcesses = async (): Promise<ProcessTerminationResult[]> => {
  const processes = Array.from(processRegistry.values());
  const results: ProcessTerminationResult[] = [];
  
  for (const process of processes) {
    const result = await stopProcess(process);
    results.push(result);
  }
  
  return results;
};

/**
 * Internal process termination function
 */
const stopProcess = async (process: GodotProcess): Promise<ProcessTerminationResult> => {
  try {
    logDebug(`Stopping Godot process ${process.id} (PID: ${process.pid})`);
    
    // Prevent multiple termination attempts
    if (process.isTerminating) {
      return {
        success: false,
        output: process.output,
        errors: process.errors,
        message: 'Process is already being terminated'
      };
    }
    
    // Terminate the process
    const terminated = await terminateProcessCrossPlatform(process);
    
    if (terminated) {
      // Remove from registry
      processRegistry.delete(process.id);
      
      logDebug(`Successfully terminated process ${process.id}`);
      
      return {
        success: true,
        output: process.output,
        errors: process.errors,
        message: `Successfully terminated process ${process.id}`
      };
    } else {
      // Force removal even if termination failed
      processRegistry.delete(process.id);
      
      logError(`Failed to terminate process ${process.id}, forcing cleanup`);
      
      return {
        success: false,
        output: process.output,
        errors: process.errors,
        message: `Failed to terminate process ${process.id}, but cleaned up registry`
      };
    }
  } catch (err) {
    logError(`Error stopping process ${process.id}: ${err instanceof Error ? err.message : 'Unknown error'}`);
    
    // Force cleanup on error
    processRegistry.delete(process.id);
    
    return {
      success: false,
      output: process.output,
      errors: process.errors,
      message: `Error stopping process ${process.id}: ${err instanceof Error ? err.message : 'Unknown error'}`
    };
  }
};

/**
 * Launch Godot editor for a specific project
 */
export const launchGodotEditor = (godotPath: string, projectPath: string): void => {
  logDebug(`Launching Godot editor for project: ${projectPath}`);

  const process = spawn(godotPath, ['-e', '--path', projectPath], {
    stdio: 'pipe',
  });

  process.on('error', (err: Error) => {
    logError(`Failed to start Godot editor: ${err.message}`);
  });
};

/**
 * Run a Godot project in debug mode
 */
export const runGodotProject = (
  godotPath: string,
  projectPath: string,
  scene?: string,
): GodotProcess => {
  // Stop any existing processes for the same project
  const existingProcesses = Array.from(processRegistry.values())
    .filter(p => p.projectPath === projectPath);
  
  for (const existingProcess of existingProcesses) {
    logDebug(`Stopping existing process for project: ${projectPath}`);
    stopProcess(existingProcess).catch(err => 
      logError(`Failed to stop existing process: ${err instanceof Error ? err.message : 'Unknown error'}`)
    );
  }

  const cmdArgs = ['-d', '--path', projectPath];
  if (scene) {
    logDebug(`Adding scene parameter: ${scene}`);
    cmdArgs.push(scene);
  }

  logDebug(`Running Godot project: ${projectPath}`);
  const childProcess = spawn(godotPath, cmdArgs, { stdio: 'pipe' });
  const output: string[] = [];
  const errors: string[] = [];
  
  // Generate unique ID for this process
  const id = generateProcessId();
  
  // Create process object
  const godotProcess: GodotProcess = {
    id,
    pid: childProcess.pid || 0,
    process: childProcess,
    output,
    errors,
    startTime: new Date(),
    projectPath,
    scene,
    isTerminating: false
  };

  // Set up output capture
  childProcess.stdout?.on('data', (data: Buffer) => {
    const lines = data.toString().split('\n');
    output.push(...lines);
    lines.forEach((line: string) => {
      if (line.trim()) logDebug(`[Godot ${id}] ${line}`);
    });
  });

  childProcess.stderr?.on('data', (data: Buffer) => {
    const lines = data.toString().split('\n');
    errors.push(...lines);
    lines.forEach((line: string) => {
      if (line.trim()) logDebug(`[Godot ${id}] ${line}`);
    });
  });

  // Handle process exit
  childProcess.on('exit', (code: number | null) => {
    logDebug(`Godot process ${id} exited with code ${code}`);
    
    // Only cleanup if not already being terminated
    if (processRegistry.has(id) && !godotProcess.isTerminating) {
      processRegistry.delete(id);
      logDebug(`Cleaned up exited process ${id}`);
    }
  });

  childProcess.on('error', (err: Error) => {
    logError(`Godot process ${id} error: ${err.message}`);
    
    // Only cleanup if not already being terminated
    if (processRegistry.has(id) && !godotProcess.isTerminating) {
      processRegistry.delete(id);
      logDebug(`Cleaned up errored process ${id}`);
    }
  });

  // Add to registry
  processRegistry.set(id, godotProcess);
  logDebug(`Registered new Godot process ${id} (PID: ${godotProcess.pid})`);

  return godotProcess;
};

/**
 * Get process status information
 */
export const getProcessStatus = (): {
  processCount: number;
  processes: Array<{
    id: string;
    pid: number;
    projectPath: string;
    scene?: string;
    startTime: Date;
    isTerminating: boolean;
    outputLines: number;
    errorLines: number;
  }>;
} => {
  const processes = Array.from(processRegistry.values()).map(p => ({
    id: p.id,
    pid: p.pid,
    projectPath: p.projectPath,
    scene: p.scene,
    startTime: p.startTime,
    isTerminating: p.isTerminating,
    outputLines: p.output.length,
    errorLines: p.errors.length
  }));
  
  return {
    processCount: processes.length,
    processes
  };
};

/**
 * Cleanup all processes when shutting down
 */
export const cleanup = async (): Promise<void> => {
  logDebug('Cleaning up all processes');
  
  if (processRegistry.size === 0) {
    logDebug('No processes to clean up');
    return;
  }
  
  const results = await stopAllProcesses();
  const successCount = results.filter(r => r.success).length;
  const totalCount = results.length;
  
  logDebug(`Cleanup completed: ${successCount}/${totalCount} processes terminated successfully`);
};
