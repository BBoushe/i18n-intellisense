import * as vscode from "vscode";

import { patternService } from "./services/patternService";
import { translationService } from "./services/translationService";
import { registerCompletionProvider } from "./providers/completionProvider";
import {
	refreshAllDiagnostics,
	registerUpdateDiagnosticsProvider,
} from "./providers/diagnosticProvider";
import { registerCodeActionsProvider } from "./providers/codeActionProvider";
import { registerReloadCommand } from "./commands/addMissingKey";
import { registerAddMissingKeyCommand } from "./commands/reload";
import { affectsConfiguration } from "./config";

export async function activate(context: vscode.ExtensionContext) {
	// Initialize services
	const initServices = async () => {
		patternService.loadFromConfig();
		await translationService.loadTranslations();
	};

	if (vscode.workspace.workspaceFolders) {
		await initServices();
	}

	// Providers
	registerCompletionProvider(context);
	registerCodeActionsProvider(context);
	const diagnosticCollection = registerUpdateDiagnosticsProvider(context);

	// Commands
	registerReloadCommand(context, diagnosticCollection);
	registerAddMissingKeyCommand(context, diagnosticCollection);

	// Reinitialize on new workspace folder
	const workspaceWatcher = vscode.workspace.onDidChangeWorkspaceFolders(
		async () => {
			console.log("Workspace folders changed, reinitializing...");
			await initServices();
			refreshAllDiagnostics(diagnosticCollection);
		}
	);

	// Watch for configuration changes
	const configWatcher = vscode.workspace.onDidChangeConfiguration(async (e) => {
		if (affectsConfiguration(e)) {
			console.log("Configuration changed, reloading...");
			await initServices();
			refreshAllDiagnostics(diagnosticCollection);
		}
	});

	context.subscriptions.push(configWatcher, workspaceWatcher);

	console.log("i18n Intellisense extension is now active!");
}

export function deactivate() {
	console.log("i18n Intellisense extension is now deactivated");
}
