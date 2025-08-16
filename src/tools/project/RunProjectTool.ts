/**
 * Run Project Tool
 * Handles running Godot projects in debug mode
 */

import { prepareToolArgs, validateBasicArgs } from '../BaseToolHandler';
import { createErrorResponse } from '../../utils/ErrorHandler';
import { isGodotProject } from '../../utils/FileUtils';
import { detectGodotPath } from '../../core/PathManager';
import { runGodotProject } from '../../core/ProcessManager';
import { logDebug } from '../../utils/Logger';
import { ToolResponse, ToolDefinition } from '../../server/types';

export interface RunProjectArgs {
  projectPath: string;
  scene?: string;
}

export const runProjectDefinition: ToolDefinition = {
  name: 'run_project',
  description: 'Run the Godot project and capture output',
  inputSchema: {
    type: 'object',
    properties: {
      projectPath: {
        type: 'string',
        description: 'Path to the Godot project directory',
      },
      scene: {
        type: 'string',
        description: 'Optional: Specific scene to run',
      },
    },
    required: ['projectPath'],
  },
};

/**
 * Handle the run_project tool
 */
export const handleRunProject = async (args: any): Promise<ToolResponse> => {
  // Validate and normalize arguments
  args = prepareToolArgs(args);

  const validationError = validateBasicArgs(args, ['projectPath']);
  if (validationError) {
    return createErrorResponse(validationError, [
      'Provide a valid path to a Godot project directory',
    ]);
  }

  try {
    // Validate project
    if (!isGodotProject(args.projectPath)) {
      return createErrorResponse(`Not a valid Godot project: ${args.projectPath}`, [
        'Ensure the path points to a directory containing a project.godot file',
        'Use list_projects to find valid Godot projects',
      ]);
    }

    // Ensure Godot path is available
    const godotPath = await detectGodotPath();
    if (!godotPath) {
      return createErrorResponse('Could not find a valid Godot executable path', [
        'Ensure Godot is installed correctly',
        'Set GODOT_PATH environment variable to specify the correct path',
      ]);
    }

    logDebug(`Starting Godot project: ${args.projectPath}`);
    
    // Use the centralized ProcessManager to run the project
    const godotProcess = runGodotProject(godotPath, args.projectPath, args.scene);
    
    logDebug(`Godot project started with process ID: ${godotProcess.id}`);

    return {
      content: [
        {
          type: 'text',
          text: `Godot project started in debug mode with process ID: ${godotProcess.id}. Use get_debug_output to see output.`,
        },
      ],
    };
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return createErrorResponse(`Failed to run Godot project: ${errorMessage}`, [
      'Ensure Godot is installed correctly',
      'Check if the GODOT_PATH environment variable is set correctly',
      'Verify the project path is accessible',
    ]);
  }
};
