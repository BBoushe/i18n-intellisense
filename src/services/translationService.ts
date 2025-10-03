import { LocaleEntry, PathSuggestion, TranslationFile } from "../types";
import * as vscode from "vscode";
import * as fs from "fs";
import * as path from "path";
import {
	getObjectValueByPath,
	setNestedProperty,
} from "../utils/translationHelpers";
import { getMissingKeyPlaceholder, getTranslationFiles } from "../config";
import { refreshAllDiagnostics } from "../providers/diagnosticProvider";

class TranslationService {
	private translations: LocaleEntry | null = null;
	private translationFilePaths: string[] = [];
	private isSavingFromServiceSideEffect = false;

	// TODO: Update translation function
	async loadTranslations(): Promise<void> {
		if (!vscode.workspace.workspaceFolders) {
			console.log("No workspace folder found");
			vscode.window.showInformationMessage("No folder or workspace opened");
			return;
		}

		const translationFiles: TranslationFile[] = getTranslationFiles();

		this.translationFilePaths = [];
		let allTranslations: LocaleEntry = {};

		if (translationFiles.length === 0) {
			vscode.window.showErrorMessage(
				"i18n Intellisense: No translation files configured"
			);
			this.translations = null;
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
					const workspaceRoot =
						vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;

					if (!workspaceRoot) {
						return;
					}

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
						this.translationFilePaths.push(filePath);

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
			this.translations = allTranslations;
			console.log(
				"Total translations loaded:",
				Object.keys(this.translations).length
			);

			vscode.window.showInformationMessage(
				`i18n Intellisense: Loaded ${
					Object.keys(this.translations).length
				} translation keys from ${this.translationFilePaths.length} file(s).`
			);
		} else {
			this.translations = null;
			vscode.window.showErrorMessage(
				"i18n Intellisense: No translation files found"
			);
		}
	}

	keyExistsInTranslations(key: string): boolean {
		if (!this.translations) {
			console.log("No translations loaded, treating key as missing: ", key);
			return false;
		}
		const value = getObjectValueByPath(this.translations, key);
		const exists = value !== "";
		console.log(`Key "${key}" exists:`, value);
		return exists;
	}

	getTranslations(): LocaleEntry | null {
		return this.translations;
	}

	getTranslationFilePaths(): string[] {
		return this.translationFilePaths;
	}

	getPathSuggestions(currentPath: string): PathSuggestion[] {
		console.log("Getting path suggestions for:", JSON.stringify(currentPath));

		if (
			this.translations === null ||
			Object.keys(this.translations || {}).length === 0
		) {
			console.log("No translations loaded");
			return [];
		}
		// Make TypesScript happy
		// and make sure translations cannot change during this function
		const translations = this.translations;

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

		if (current === null || Object.keys(current).length === 0) {
			console.log("No translations available for suggestions.");
			return [];
		}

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

	async addMissingTranslationKey(
		key: string,
		defaultValue: string = "",
		diagnosticCollection: vscode.DiagnosticCollection
	): Promise<void> {
		if (!this.translationFilePaths.length) {
			vscode.window.showErrorMessage("No translation file paths configured.");
			return;
		}

		const placeholder = getMissingKeyPlaceholder();
		const valueToAdd = defaultValue || placeholder;

		// Use the first configured translation file path for adding missing keys
		// * This should be noted in the readme/documentation
		const filePath = this.translationFilePaths[0];

		try {
			// Add key to translations object in memory
			setNestedProperty(this.translations, key, valueToAdd);

			const updatedContent = JSON.stringify(this.translations, null, 2);

			this.isSavingFromServiceSideEffect = true;
			await fs.promises.writeFile(filePath, updatedContent, "utf8");

			const message = defaultValue
				? `Added "${key}" with value "${defaultValue}"`
				: `Added "${key}" with placeholder value`;

			vscode.window.showInformationMessage(
				`${message} to ${path.basename(filePath)}`
			);

			// await this.loadTranslations();
			refreshAllDiagnostics(diagnosticCollection);

			setTimeout(() => {
				this.isSavingFromServiceSideEffect = false;
			}, 150);
		} catch (err) {
			this.isSavingFromServiceSideEffect = false;
			console.error("Error adding missing translation key:", err);
			vscode.window.showErrorMessage(
				`Failed to add missing translation key: ${err}`
			);
			return;
		}
	}

	shouldSkipReload(): boolean {
		return this.isSavingFromServiceSideEffect;
	}

	resetSkipReloadFlag(): void {
		this.isSavingFromServiceSideEffect = false;
	}
}

export const translationService = new TranslationService();
