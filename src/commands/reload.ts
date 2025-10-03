import * as vscode from "vscode";
import { refreshAllDiagnostics } from "../providers/diagnosticProvider";
import { translationService } from "../services/translationService";
import { patternService } from "../services/patternService";

export function registerReloadCommand(
	context: vscode.ExtensionContext,
	diagnosticCollection: vscode.DiagnosticCollection
): void {
	// Add a command to manually reload translations
	const command = vscode.commands.registerCommand(
		"i18n-intellisense.reload",
		() => {
			console.log("Manually reloading translations...");
			patternService.loadFromConfig();
			translationService.loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	);

	context.subscriptions.push(command);
}
