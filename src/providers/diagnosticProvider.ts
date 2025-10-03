import * as vscode from "vscode";
import { translationService } from "../services/translationService";
import { patternService } from "../services/patternService";
import { getMissingKeyAction } from "../config";

export function registerUpdateDiagnosticsProvider(
	context: vscode.ExtensionContext
): vscode.DiagnosticCollection {
	const diagnosticCollection =
		vscode.languages.createDiagnosticCollection("i18n-intellisense");

	const provider = vscode.workspace.onDidChangeTextDocument((event) => {
		updateDiagnostics(event.document, diagnosticCollection);
	});

	context.subscriptions.push(provider, diagnosticCollection);

	return diagnosticCollection;
}

export function updateDiagnostics(
	document: vscode.TextDocument,
	diagnosticCollection: vscode.DiagnosticCollection
): void {
	const compiledPatterns = patternService.getCompiledPatterns();
	if (!translationService.getTranslations() || compiledPatterns.length === 0) {
		console.log("Skipping diagnostics: no translations or patterns");
		return;
	}

	const missingKeyAction = getMissingKeyAction();
	console.log("Missing key action:", missingKeyAction);

	if (missingKeyAction === "ignore") {
		console.log("Missing key action is ignore, skipping");
		return;
	}

	const diagnostics: vscode.Diagnostic[] = [];
	const text = document.getText();

	for (const pattern of compiledPatterns) {
		const regexToUse = pattern.fullRegex
			? new RegExp(pattern.fullRegex.source, "gs")
			: new RegExp(pattern.regex.source, "g");

		let match;
		while ((match = regexToUse.exec(text)) !== null) {
			const translationKey = match[pattern.captureGroup];
			const defaultValue = pattern.defaultValueCaptureGroup
				? match[pattern.defaultValueCaptureGroup]
				: undefined;

			if (
				translationKey &&
				!translationService.keyExistsInTranslations(translationKey)
			) {
				// Find the position of the translation key within the full match
				const matchStart = match.index;
				const keyStartInMatch = match[0].indexOf(translationKey);
				const keyStart = matchStart + keyStartInMatch;
				const keyEnd = keyStart + translationKey.length;

				// Convert absolute offsets to positions
				const startPos = document.positionAt(keyStart);
				const endPos = document.positionAt(keyEnd);
				const range = new vscode.Range(startPos, endPos);

				const severity =
					missingKeyAction === "warn"
						? vscode.DiagnosticSeverity.Warning
						: vscode.DiagnosticSeverity.Information;

				const diagnostic = new vscode.Diagnostic(
					range,
					`Missing translation key: ${translationKey}`,
					severity
				);
				diagnostic.source = "i18n-intellisense";
				diagnostic.code = "missing-translation-key";

				(diagnostic as any).data = {
					translationKey,
					defaultValue: defaultValue || undefined,
					patternName: pattern.name,
				};

				diagnostics.push(diagnostic);
				console.log(
					`Added diagnostic for key: ${translationKey}${
						defaultValue ? `, with default value: ${defaultValue}` : ""
					}`
				);
			}
		}
	}

	diagnosticCollection.set(document.uri, diagnostics);
}

export function refreshAllDiagnostics(
	diagnosticCollection: vscode.DiagnosticCollection
) {
	vscode.workspace.textDocuments.forEach((doc) => {
		updateDiagnostics(doc, diagnosticCollection);
	});
}
