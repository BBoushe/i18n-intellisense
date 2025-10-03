import * as vscode from "vscode";
import { registerAddMissingKeyCommand } from "./commands/addMissingKey";
import { registerReloadCommand } from "./commands/reload";
import { affectsConfiguration } from "./config";
import { registerCodeActionsProvider } from "./providers/codeActionProvider";
import { registerCompletionProvider } from "./providers/completionProvider";
import {
	registerUpdateDiagnosticsProvider,
	refreshAllDiagnostics,
} from "./providers/diagnosticProvider";
import { patternService } from "./services/patternService";
import { translationService } from "./services/translationService";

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

	const translationWatcher = vscode.workspace.onDidSaveTextDocument(
		async (document) => {
			const translationFiles = translationService.getTranslationFilePaths();
			if (
				translationFiles.includes(document.fileName) &&
				!translationService.shouldSkipReload()
			) {
				console.log(
					`Translation file ${document.fileName} saved, reloading translations...`
				);
				await translationService.loadTranslations();
				refreshAllDiagnostics(diagnosticCollection);
			}

			// Reset the skip reload flag after handling the save
			setTimeout(() => {
				translationService.resetSkipReloadFlag();
			}, 150);
		}
	);

	context.subscriptions.push(
		configWatcher,
		workspaceWatcher,
		translationWatcher
	);

	console.log("i18n Intellisense extension is now active!");
}

export function deactivate() {
	console.log("i18n Intellisense extension is now deactivated");
}
