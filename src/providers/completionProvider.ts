import * as vscode from "vscode";
import { patternService } from "../services/patternService";
import { translationService } from "../services/translationService";
import { CompiledPattern } from "../types";

export function registerCompletionProvider(
	context: vscode.ExtensionContext
): void {
	const provider = vscode.languages.registerCompletionItemProvider(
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
		'"',
		"'",
		"."
	);

	context.subscriptions.push(provider);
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
