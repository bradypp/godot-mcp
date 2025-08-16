/**
 * Stop Project Tool
 * Stops the currently running Godot project
 */

import { ToolDefinition, ToolResponse } from '../../server/types';
import { createJsonResponse } from '../BaseToolHandler';
import { createErrorResponse } from '../../utils/ErrorHandler';
import { stopActiveProcess, hasActiveProcess, getProcessStatus } from '../../core/ProcessManager';

export const stopProjectDefinition: ToolDefinition = {
  name: 'stop_project',
  description: 'Stop the currently running Godot project',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const handleStopProject = async (): Promise<ToolResponse> => {
  if (!hasActiveProcess()) {
    return createErrorResponse('No active Godot process to stop.', [
      'Use run_project to start a Godot project first',
      'The process may have already terminated',
    ]);
  }

  try {
    // Get process status before stopping
    const processStatus = getProcessStatus();
    
    const result = await stopActiveProcess();
    if (!result) {
      return createErrorResponse('Failed to stop Godot process', [
        'The process may have already terminated',
        'Check process status for more details',
      ]);
    }

    if (result.success) {
      return createJsonResponse({
        message: 'Godot project stopped successfully',
        finalOutput: result.output,
        finalErrors: result.errors,
        processInfo: {
          stoppedProcesses: processStatus.processCount,
          message: result.message
        }
      });
    } else {
      return createJsonResponse({
        message: 'Godot project stopped with warnings',
        finalOutput: result.output,
        finalErrors: result.errors,
        processInfo: {
          stoppedProcesses: processStatus.processCount,
          message: result.message,
          warning: 'Process termination may not have been completely successful'
        }
      });
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return createErrorResponse(`Failed to stop Godot process: ${errorMessage}`, [
      'The process may still be running',
      'Check system process list for orphaned Godot processes',
      'Manual cleanup may be required',
    ]);
  }
};
