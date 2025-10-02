import * as vscode from "vscode";

export function registerCodeActionsProvider(
	context: vscode.ExtensionContext
): void {
	const provider = vscode.languages.registerCodeActionsProvider(
		["typescript", "typescriptreact", "javascript", "javascriptreact"],
		{
			provideCodeActions(
				document: vscode.TextDocument,
				range: vscode.Range | vscode.Selection,
				context: vscode.CodeActionContext
			) {
				return provideCodeActions(document, range, context);
			},
		}
	);

	context.subscriptions.push(provider);
}

function provideCodeActions(
	document: vscode.TextDocument,
	range: vscode.Range | vscode.Selection,
	context: vscode.CodeActionContext
): vscode.CodeAction[] {
	const codeActions: vscode.CodeAction[] = [];

	// Find diagnostics for missing translation keys
	const missingKeyDiagnostics = context.diagnostics.filter(
		(diagnostic) =>
			diagnostic.source === "i18n-intellisense" &&
			diagnostic.code === "missing-translation-key"
	);

	for (const diagnostic of missingKeyDiagnostics) {
		const diagnosticData = (diagnostic as any).data;

		const translationKey =
			diagnosticData?.translationKey || document.getText(diagnostic.range);
		const defaultValue = diagnosticData?.defaultValue;
		const patternName = diagnosticData?.patternName || "unknown";

		const actionTitle: string = defaultValue
			? `Add missing key: ${translationKey} with value: "${defaultValue}" (${patternName})`
			: `Add missing key: ${translationKey} (${patternName})`;

		const action = new vscode.CodeAction(
			actionTitle,
			vscode.CodeActionKind.QuickFix
		);

		action.command = {
			title: "Add Missing Translation Key",
			command: "i18n-intellisense.addMissingKey",
			arguments: [translationKey, defaultValue],
		};

		action.diagnostics = [diagnostic];
		codeActions.push(action);
	}

	return codeActions;
}
