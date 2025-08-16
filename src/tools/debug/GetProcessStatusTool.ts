/**
 * Get Process Status Tool
 * Retrieves detailed status information about all Godot processes
 */

import { ToolDefinition, ToolResponse } from '../../server/types';
import { createJsonResponse } from '../BaseToolHandler';
import { getProcessStatus, hasActiveProcess } from '../../core/ProcessManager';

export const getProcessStatusDefinition: ToolDefinition = {
  name: 'get_process_status',
  description: 'Get detailed status information about all Godot processes',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
  },
};

export const handleGetProcessStatus = async (): Promise<ToolResponse> => {
  if (!hasActiveProcess()) {
    return createJsonResponse({
      message: 'No active Godot processes',
      processCount: 0,
      processes: []
    });
  }

  const processStatus = getProcessStatus();

  return createJsonResponse({
    message: `Found ${processStatus.processCount} active Godot process(es)`,
    ...processStatus
  });
};



