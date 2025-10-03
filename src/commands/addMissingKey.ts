import * as vscode from "vscode";
import { translationService } from "../services/translationService";

export function registerAddMissingKeyCommand(
	context: vscode.ExtensionContext,
	diagnosticCollection: vscode.DiagnosticCollection
): void {
	// Command to add a missing translation key
	const command = vscode.commands.registerCommand(
		"i18n-intellisense.addMissingKey",
		async (
			translationKey: string,
			defaultValue: string = "--ADD TRANSLATION--"
		) => {
			await translationService.addMissingTranslationKey(
				translationKey,
				defaultValue,
				diagnosticCollection
			);
		}
	);
	context.subscriptions.push(command);
}
