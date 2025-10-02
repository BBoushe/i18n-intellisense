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
	patternService.loadFromConfig();
	await translationService.loadTranslations();

	// Providers
	registerCompletionProvider(context);
	registerCodeActionsProvider(context);
	const diagnosticCollection = registerUpdateDiagnosticsProvider(context);

	// Commands
	registerReloadCommand(context, diagnosticCollection);
	registerAddMissingKeyCommand(context, diagnosticCollection);

	// Watch for configuration changes
	const configWatcher = vscode.workspace.onDidChangeConfiguration((e) => {
		if (affectsConfiguration(e)) {
			console.log("Configuration changed, reloading...");
			patternService.loadFromConfig();
			translationService.loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	});

	context.subscriptions.push(configWatcher);

	console.log("ERP i18n extension is now active!");
}

export function deactivate() {
	console.log("ERP i18n extension is now deactivated");
}
