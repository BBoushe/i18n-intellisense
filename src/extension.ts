import * as vscode from "vscode";
import { CompiledPattern } from "./types";

import { patternService } from "./services/patternService";
import { translationService } from "./services/translationService";

// let translations: LocaleEntry | null = null;
// let translationFilePaths: string[] = [];

// This function is called when your extension is activated
export function activate(context: vscode.ExtensionContext) {
	console.log("ERP i18n extension is now active!");

	patternService.loadFromConfig();
	translationService.loadTranslations();

	const diagnosticCollection =
		vscode.languages.createDiagnosticCollection("i18n-intellisense");

	// Watch for configuration changes
	const configWatcher = vscode.workspace.onDidChangeConfiguration((e) => {
		if (e.affectsConfiguration("i18n-intellisense")) {
			console.log("Configuration changed, reloading...");
			patternService.loadFromConfig();
			translationService.loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	});

	// Add a command to manually reload translations
	const reloadCommand = vscode.commands.registerCommand(
		"i18n-intellisense.reload",
		() => {
			console.log("Manually reloading translations...");
			patternService.loadFromConfig();
			translationService.loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	);

	const addMissingKeyCommand = vscode.commands.registerCommand(
		"i18n-intellisense.addMissingKey",
		async (
			translationKey: string,
			defaultValue: string = "--ADD TRANSLATION--"
		) => {
			await translationService.addMissingTranslationKey(
				translationKey,
				defaultValue
			);
		}
	);

	const completionProvider = vscode.languages.registerCompletionItemProvider(
		// The selector defines which files this provider applies to
		["typescript", "typescriptreact", "javascript", "javascriptreact"],
		{
			// The core method that provides the completion items
			provideCompletionItems(
				document: vscode.TextDocument,
				position: vscode.Position
			) {
				return provideCompletions(document, position);
			},
		},
		'"', // Trigger completions when the user types a double quote
		"'", // Trigger completions when the user types a single quote
		"." // Trigger completions when the user types a dot
	);

	const diagnosticProvider = vscode.workspace.onDidChangeTextDocument(
		(event) => {
			updateDiagnostics(event.document, diagnosticCollection);
		}
	);

	const codeActionProvider = vscode.languages.registerCodeActionsProvider(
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

	refreshAllDiagnostics(diagnosticCollection);

	// Register disposables to clean up on deactivation
	context.subscriptions.push(
		configWatcher,
		completionProvider,
		reloadCommand,
		diagnosticProvider,
		diagnosticCollection,
		addMissingKeyCommand,
		codeActionProvider
	);
}

// This function is called when your extension is deactivated
export function deactivate() {
	console.log("ERP i18n extension is now deactivated");
}

function refreshAllDiagnostics(
	diagnosticCollection: vscode.DiagnosticCollection
) {
	vscode.workspace.textDocuments.forEach((doc) => {
		updateDiagnostics(doc, diagnosticCollection);
	});
}

function provideCompletions(
	document: vscode.TextDocument,
	position: vscode.Position
): vscode.CompletionItem[] | undefined {
	console.log("=== Completion provider triggered ===");
	const compiledPatterns = patternService.getCompiledPatterns();

	if (!translationService.getTranslations() || compiledPatterns.length === 0) {
		return undefined;
	}

	// Get the text on the current line up to the cursor
	const linePrefix = document
		.lineAt(position)
		.text.substring(0, position.character);

	console.log("Line prefix:", JSON.stringify(linePrefix));

	// Try each compiled pattern
	let currentPath: string = "";
	let matchedPattern: CompiledPattern | null = null;

	for (const pattern of compiledPatterns) {
		const match = linePrefix.match(pattern.regex);

		if (match && match[pattern.captureGroup] !== undefined) {
			currentPath = match[pattern.captureGroup] || "";
			matchedPattern = pattern;
			break;
		}
	}

	if (!matchedPattern) {
		console.log("No matching pattern found");
		return undefined;
	}

	if (currentPath.endsWith(".")) {
		currentPath = currentPath.slice(0, -1);
	}

	console.log(
		`Matched pattern: ${matchedPattern.name}, currentPath:`,
		currentPath
	);

	// get suggestions for the current path
	const suggestions = translationService.getPathSuggestions(currentPath);

	return suggestions.map((suggestion) => {
		const item = new vscode.CompletionItem(
			suggestion.key,
			suggestion.isComplete
				? vscode.CompletionItemKind.Value
				: vscode.CompletionItemKind.Module
		);

		if (suggestion.isComplete) {
			item.documentation = new vscode.MarkdownString(
				`**Value:** ${suggestion.value}`
			);
			item.detail = "Translation Key (Complete)";
		} else {
			item.detail = `Namespace (${suggestion.childCount} item/s)`;
			item.documentation = new vscode.MarkdownString(
				`Navigate to **${suggestion.fullPath}** namespace`
			);
		}

		return item;
	});
}

function updateDiagnostics(
	document: vscode.TextDocument,
	collection: vscode.DiagnosticCollection
) {
	const compiledPatterns = patternService.getCompiledPatterns();
	if (!translationService.getTranslations() || compiledPatterns.length === 0) {
		console.log("Skipping diagnostics: no translations or patterns");
		return;
	}

	const config = vscode.workspace.getConfiguration("i18n-intellisense");
	const missingKeyAction = config.get("missingKeyAction");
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

	collection.set(document.uri, diagnostics);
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
