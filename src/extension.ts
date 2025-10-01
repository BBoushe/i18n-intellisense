import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";

/** Represents an entry in the locale file
 *  @remark Can be a string or a nested object */
interface LocaleEntry {
	[key: string]: string | LocaleEntry;
}

/** Configuration interface for translation patterns */
interface TranslationPattern {
	name: string;
	pattern: string;
	captureGroup: number;
	fullPattern?: string;
	defaultValueCaptureGroup?: number;
	enabled: boolean;
}

/** Configuration interface for translation files */
interface TranslationFile {
	name: string;
	pattern?: string;
	path?: string;
}

/** Represents a compiled pattern for matching */
interface CompiledPattern {
	name: string;
	regex: RegExp;
	captureGroup: number;
	fullRegex?: RegExp;
	defaultValueCaptureGroup?: number;
}

let translations: LocaleEntry | null = null;
let translationFilePaths: string[] = [];
let compiledPatterns: CompiledPattern[] = [];

// This function is called when your extension is activated
export function activate(context: vscode.ExtensionContext) {
	console.log("ERP i18n extension is now active!");

	loadConfiguration();
	loadTranslations();

	const diagnosticCollection =
		vscode.languages.createDiagnosticCollection("i18n-intellisense");

	// Watch for configuration changes
	const configWatcher = vscode.workspace.onDidChangeConfiguration((e) => {
		if (e.affectsConfiguration("i18n-intellisense")) {
			console.log("Configuration changed, reloading...");
			loadConfiguration();
			loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	});

	// Add a command to manually reload translations
	const reloadCommand = vscode.commands.registerCommand(
		"i18n-intellisense.reload",
		() => {
			console.log("Manually reloading translations...");
			loadConfiguration();
			loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);
		}
	);

	const addMissingKeyCommand = vscode.commands.registerCommand(
		"i18n-intellisense.addMissingKey",
		async (
			translationKey: string,
			defaultValue: string = "--ADD TRANSLATION--"
		) => {
			await addMissingTranslationKey(
				translationKey,
				defaultValue,
				diagnosticCollection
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

// --- Helper Functions ---
function loadConfiguration() {
	const config = vscode.workspace.getConfiguration("i18n-intellisense");

	// Load and compile patterns
	const patterns: TranslationPattern[] = config.get("activationPatterns") || [];
	compiledPatterns = patterns
		.filter((p) => p.enabled)
		.map((pattern) => ({
			name: pattern.name,
			regex: new RegExp(pattern.pattern),
			captureGroup: pattern.captureGroup || 1,
			fullRegex: pattern.fullPattern
				? new RegExp(pattern.fullPattern, "gs")
				: undefined,
			defaultValueCaptureGroup: pattern.defaultValueCaptureGroup || 2,
		}));

	console.log(
		"Compiled patterns:",
		compiledPatterns.map((p) => p.name)
	);
}

// Function to find and load the lang.json file
// TODO: Update translation function
async function loadTranslations() {
	if (!vscode.workspace.workspaceFolders) {
		console.log("No workspace folder found");
		vscode.window.showInformationMessage("No folder or workspace opened");
		return;
	}

	const config = vscode.workspace.getConfiguration("i18n-intellisense");
	const translationFiles: TranslationFile[] =
		config.get("translationFiles") || [];

	translationFilePaths = [];
	let allTranslations: LocaleEntry = {};

	if (translationFiles.length === 0) {
		vscode.window.showErrorMessage(
			"i18n Intellisense: No translation files configured"
		);
		translations = null;
		return;
	}

	for (const fileConfig of translationFiles) {
		try {
			let filePaths: string[] = [];

			if (fileConfig.pattern) {
				const files = await vscode.workspace.findFiles(fileConfig.pattern);
				filePaths = files.map((uri) => uri.fsPath);
				console.log(
					`Found ${filePaths.length} files for ${fileConfig.name}`,
					filePaths
				);
			} else if (fileConfig.path) {
				const workspaceRoot = vscode.workspace.workspaceFolders![0].uri.fsPath;
				const fullPath = path.resolve(workspaceRoot, fileConfig.path);
				filePaths = [fullPath];
				console.log("Using direct path: ", fullPath);
			}

			for (const filePath of filePaths) {
				try {
					await fs.promises.access(filePath, fs.constants.R_OK);
					const content = await fs.promises.readFile(filePath, "utf8");
					const fileTranslations = JSON.parse(content);

					// Merge translations for one fileConfig
					allTranslations = { ...allTranslations, ...fileTranslations };
					translationFilePaths.push(filePath);

					console.log(`Loaded translations from ${filePath}`);
				} catch (err) {
					console.error(`Failed to load ${filePath}:`, err);
					vscode.window.showWarningMessage(
						`Failed to load translation file: ${path.basename(filePath)}`
					);
				}
			}
		} catch (err) {
			console.error(`Error finding files for ${fileConfig.name}:`, err);
		}
	}

	if (Object.keys(allTranslations).length > 0) {
		translations = allTranslations;
		console.log("Total translations loaded:", Object.keys(translations).length);

		vscode.window.showInformationMessage(
			`i18n Intellisense: Loaded ${
				Object.keys(translations).length
			} translation keys from ${translationFilePaths.length} file(s).`
		);
	} else {
		translations = null;
		vscode.window.showErrorMessage(
			"i18n Intellisense: No translation files found"
		);
	}
}

function refreshAllDiagnostics(
	diagnosticCollection: vscode.DiagnosticCollection
) {
	vscode.workspace.textDocuments.forEach((doc) => {
		updateDiagnostics(doc, diagnosticCollection);
	});
}

async function addMissingTranslationKey(
	translationKey: string,
	defaultValue: string,
	diagnosticCollection: vscode.DiagnosticCollection
) {
	if (!translationFilePaths.length) {
		vscode.window.showErrorMessage("No translation file paths configured.");
		return;
	}

	const config = vscode.workspace.getConfiguration("i18n-intellisense");
	const placeholder = config.get(
		"missingKeyPlaceholder",
		"--ADD TRANSLATION--"
	);
	const valueToAdd = defaultValue || placeholder;

	// Use the first configured translation file path for adding missing keys
	// * This should be noted in the readme/documentation
	const filePath = translationFilePaths[0];

	try {
		// Add key to translations object in memory
		setNestedProperty(translations, translationKey, valueToAdd);

		const updatedContent = JSON.stringify(translations, null, 2);
		await fs.promises.writeFile(filePath, updatedContent, "utf8");

		const message = defaultValue
			? `Added "${translationKey}" with value "${defaultValue}"`
			: `Added "${translationKey}" with placeholder value`;

		vscode.window.showInformationMessage(
			`${message} to ${path.basename(filePath)}`
		);

		await loadTranslations();
		refreshAllDiagnostics(diagnosticCollection);
	} catch (err) {
		console.error("Error adding missing translation key:", err);
		vscode.window.showErrorMessage(
			`Failed to add missing translation key: ${err}`
		);
		return;
	}
}

function keyExistsInTranslations(key: string): boolean {
	if (!translations) {
		console.log("No translations loaded, treating key as missing: ", key);
		return false;
	}
	const value = getObjectValueByPath(translations, key);
	const exists = value !== "";
	console.log(`Key "${key}" exists:`, value);
	return exists;
}

function setNestedProperty(
	obj: LocaleEntry | null,
	path: string,
	value: string
): void {
	if (!obj || path === "") {
		return;
	}

	const keys = path.split(".");
	let current: any = obj;

	for (let i = 0; i < keys.length - 1; i++) {
		const key = keys[i];

		if (!current[key] || typeof current[key] !== "object") {
			current[key] = {}; // set intermediate object
		}
		current = current[key]; // move to the new object

		// Previous more complex logic, simplified above

		// if (current.hasOwnProperty(key) && typeof current[key] === "object") {
		// 	current = current[key];
		// } else if (!current[key] && typeof current[key] !== "object") {
		// 	current[key] = {}; // set intermediate object
		// 	current = current[key]; // move to the new object
		// }
	}

	current[keys[keys.length - 1]] = value; // set final value
}

function provideCompletions(
	document: vscode.TextDocument,
	position: vscode.Position
): vscode.CompletionItem[] | undefined {
	console.log("=== Completion provider triggered ===");

	if (!translations || compiledPatterns.length === 0) {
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
	const suggestions = getPathSuggestions(translations, currentPath);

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
	if (!translations || compiledPatterns.length === 0) {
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
			? new RegExp(pattern.fullRegex.source, "g")
			: new RegExp(pattern.regex.source, "g");

		let match;
		while ((match = regexToUse.exec(text)) !== null) {
			const translationKey = match[pattern.captureGroup];
			const defaultValue = pattern.defaultValueCaptureGroup
				? match[pattern.defaultValueCaptureGroup]
				: undefined;

			if (translationKey && !keyExistsInTranslations(translationKey)) {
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
