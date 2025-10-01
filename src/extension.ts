import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";

/** Represents an entry in the locale file
 *  @remark Can be a string or a nested object */
interface LocaleEntry {
	[key: string]: string | LocaleEntry;
}

// This function is called when your extension is activated
export function activate(context: vscode.ExtensionContext) {
	console.log("ERP i18n extension is now active!");

	// A simple object to cache the parsed JSON translations
	let translations: LocaleEntry | null = null;

	// Function to find and load the lang.json file
	const loadTranslations = async () => {
		if (!vscode.workspace.workspaceFolders) {
			console.log("No workspace folder found");
			vscode.window.showInformationMessage("No folder or workspace opened");
			return;
		}

		const workspaceRoot = vscode.workspace.workspaceFolders[0].uri.fsPath;
		console.log("Workspace root:", workspaceRoot);

		// Try multiple possible paths for the lang.json file
		const possiblePaths = [
			path.join(workspaceRoot, "data", "locale", "en-US", "lang.json"),
			path.join(workspaceRoot, "locales", "en-US", "lang.json"),
			path.join(workspaceRoot, "src", "locales", "en-US", "lang.json"),
			path.join(workspaceRoot, "public", "locales", "en-US", "lang.json"),
			path.join(workspaceRoot, "lang.json"), // Root level
			path.join(workspaceRoot, "en-US", "lang.json"), // Direct locale folder
		];

		let langFilePath: string | null = null;

		// Find the first existing file
		for (const tryPath of possiblePaths) {
			console.log("Trying path:", tryPath);
			try {
				await fs.promises.access(tryPath, fs.constants.F_OK);
				langFilePath = tryPath;
				console.log("Found lang.json at:", langFilePath);
				break;
			} catch {
				// File doesn't exist, try next path
			}
		}

		if (!langFilePath) {
			const message = `Could not find lang.json in any of the expected locations:\n${possiblePaths.join(
				"\n"
			)}`;
			console.error(message);
			vscode.window.showErrorMessage(
				"Could not find lang.json file. Please check the file path in the extension."
			);
			return;
		}

		try {
			console.log("Loading translations from:", langFilePath);
			const content = await fs.promises.readFile(langFilePath, "utf8");
			translations = JSON.parse(content);
			console.log(
				"Translations loaded successfully. Keys:",
				Object.keys(translations || {})
			);

			vscode.window.showInformationMessage(
				`ERP i18n: Loaded ${
					Object.keys(translations || {}).length
				} translation namespaces`
			);
		} catch (error) {
			translations = null;
			console.error("Failed to load or parse lang.json:", error);
			vscode.window.showErrorMessage(
				`Could not parse translations from ${langFilePath}: ${error}`
			);
		}
	};

	// Load translations on startup
	loadTranslations();

	// Add a command to manually reload translations
	const reloadCommand = vscode.commands.registerCommand(
		"erp-i18n.reload",
		() => {
			console.log("Manually reloading translations...");
			loadTranslations();
		}
	);

	const provider = vscode.languages.registerCompletionItemProvider(
		// The selector defines which files this provider applies to
		["typescript", "typescriptreact", "javascript", "javascriptreact"],
		{
			// The core method that provides the completion items
			provideCompletionItems(
				document: vscode.TextDocument,
				position: vscode.Position
			) {
				console.log("=== Completion provider triggered ===");

				if (!translations) {
					console.log("No translations available");
					return undefined;
				}

				// Get the text on the current line up to the cursor
				const linePrefix = document
					.lineAt(position)
					.text.substring(0, position.character);

				console.log("Line prefix:", JSON.stringify(linePrefix));

				// Start with the original working regex
				const basicMatch = /t\((['"])[^'"]*$/.test(linePrefix);
				console.log("Basic regex match:", basicMatch);

				if (!basicMatch) {
					console.log("No t() function pattern found");
					return undefined;
				}

				// Now extract the current path being typed
				const pathMatch = linePrefix.match(/t\((['"])([^'"]*?)$/);
				console.log("Path extraction match:", pathMatch);

				if (!pathMatch) {
					console.log("Could not extract path");
					return undefined;
				}

				let currentPath = pathMatch[2] || ""; // The path being typed

				// Remove trailing dot if present (when user types "view." we want "view")
				if (currentPath.endsWith(".")) {
					currentPath = currentPath.slice(0, -1);
				}

				console.log("Current path after cleanup:", JSON.stringify(currentPath));

				// Get suggestions for the current path level
				const suggestions = getPathSuggestions(translations, currentPath);
				console.log("Generated suggestions:", suggestions);

				if (suggestions.length === 0) {
					console.log("No suggestions found, falling back to flattened keys");
					// Fallback to original behavior - show all flattened keys
					const allKeys = flattenObject(translations);
					return allKeys.map((key) => {
						const item = new vscode.CompletionItem(
							key,
							vscode.CompletionItemKind.Value
						);
						item.documentation = new vscode.MarkdownString(
							`Value: \`${getObjectValueByPath(translations, key)}\``
						);
						return item;
					});
				}

				const completionItems = suggestions.map((suggestion) => {
					const item = new vscode.CompletionItem(
						suggestion.key,
						suggestion.isComplete
							? vscode.CompletionItemKind.Value
							: vscode.CompletionItemKind.Folder
					);

					if (suggestion.isComplete) {
						// This is a final translation string
						item.documentation = new vscode.MarkdownString(
							`Default Value: \`${suggestion.value}\``
						);
						item.detail = "Translation";
					} else {
						// This is a namespace/folder - show how many items are inside
						item.detail = `Namespace (${suggestion.childCount} items)`;
						item.documentation = new vscode.MarkdownString(
							`Navigate to **${suggestion.fullPath}** namespace`
						);
					}

					return item;
				});

				console.log("Returning completion items:", completionItems.length);
				return completionItems;
			},
		},
		'"', // Trigger completions when the user types a double quote
		"'", // Trigger completions when the user types a single quote
		"." // Trigger completions when the user types a dot
	);

	// Register the provider and command with the extension's context
	context.subscriptions.push(provider, reloadCommand);
}

// This function is called when your extension is deactivated
export function deactivate() {
	console.log("ERP i18n extension is now deactivated");
}

// --- Helper Functions ---

interface PathSuggestion {
	key: string; // The key to show in autocomplete (e.g., "filter")
	fullPath: string; // The full path (e.g., "view.filter")
	isComplete: boolean; // True if this is a final string value
	value?: string; // The translation value (if isComplete)
	childCount?: number; // Number of children (if not isComplete)
}

/**
 * Gets suggestions for the current path level
 */
function getPathSuggestions(
	translations: LocaleEntry,
	currentPath: string
): PathSuggestion[] {
	console.log("Getting path suggestions for:", JSON.stringify(currentPath));

	// If no path is typed yet, show top-level keys
	if (!currentPath || currentPath === "") {
		const topLevelKeys = Object.keys(translations);
		console.log("Returning top-level keys:", topLevelKeys);

		return topLevelKeys.map((key) => {
			const value = translations[key];
			const isString = typeof value === "string";

			return {
				key,
				fullPath: key,
				isComplete: isString,
				value: isString ? value : undefined,
				childCount: isString
					? undefined
					: Object.keys(value as LocaleEntry).length,
			};
		});
	}

	// Navigate to the current path in the translations object
	const pathSegments = currentPath.split(".");
	let current: string | LocaleEntry = translations;

	console.log("Navigating path segments:", pathSegments);

	// Navigate through the path segments
	for (let i = 0; i < pathSegments.length; i++) {
		const segment = pathSegments[i];
		console.log(
			`Processing segment ${i}:`,
			segment,
			"current type:",
			typeof current
		);

		if (typeof current === "string") {
			console.log("Reached string value early");
			return [];
		}

		if (!current || typeof current !== "object" || !current[segment]) {
			console.log("Path segment doesn't exist:", segment);
			return [];
		}

		current = current[segment];
	}

	// If we've reached a string, there are no further suggestions
	if (typeof current === "string") {
		console.log("Reached final string value");
		return [];
	}

	if (typeof current !== "object" || current === null) {
		console.log("Current is not an object:", typeof current);
		return [];
	}

	// Return suggestions for the current level
	const keys = Object.keys(current);
	console.log("Keys at current level:", keys);

	return keys.map((key) => {
		const value = current[key];
		const isString = typeof value === "string";
		const fullPath = currentPath ? `${currentPath}.${key}` : key;

		return {
			key,
			fullPath,
			isComplete: isString,
			value: isString ? value : undefined,
			childCount: isString
				? undefined
				: Object.keys(value as LocaleEntry).length,
		};
	});
}

/**
 * Flattens a nested object into an array of dot-separated paths (fallback method)
 */
function flattenObject(
	obj: LocaleEntry,
	parentKey: string = "",
	result: string[] = []
): string[] {
	for (const key in obj) {
		const newKey = parentKey ? `${parentKey}.${key}` : key;
		if (typeof obj[key] === "object" && obj[key] !== null) {
			flattenObject(obj[key] as LocaleEntry, newKey, result);
		} else {
			result.push(newKey);
		}
	}
	return result;
}

/**
 * Gets a value from a nested object using a dot-separated path.
 */
function getObjectValueByPath(obj: LocaleEntry | null, path: string): string {
	if (!obj) {
		return "";
	}

	const value = path
		.split(".")
		.reduce(
			(acc: string | LocaleEntry | undefined, key) =>
				acc && typeof acc === "object" ? acc[key] : undefined,
			obj
		);

	return typeof value === "string" ? value : "";
}
