import * as vscode from "vscode";
import { TranslationFile, TranslationPattern } from "../types";

const CONFIG_NAMESPACE = "i18n-intellisense";

type AllowedMissingKeyActions = "add" | "warn" | "ignore";

/** Get the configuration for the extension */
function getConfig(): vscode.WorkspaceConfiguration {
	return vscode.workspace.getConfiguration(CONFIG_NAMESPACE);
}

/** Gets the configured activation patterns */
export function getActivationPatterns(): TranslationPattern[] {
	return getConfig().get<TranslationPattern[]>("activationPatterns", []);
}

/** Get the configured translation files */
export function getTranslationFiles(): TranslationFile[] {
	return getConfig().get<TranslationFile[]>("translationFiles", []);
}

/** Get the configured action on missing key */
export function getMissingKeyAction(): AllowedMissingKeyActions {
	return getConfig().get<AllowedMissingKeyActions>("missingKeyAction", "add");
}

export function getMissingKeyPlaceholder(): string {
	return getConfig().get<string>(
		"missingKeyPlaceholder",
		"--ADD TRANSLATION--"
	);
}

/** Checks if configuration affects this extension */
export function affectsConfiguration(
	e: vscode.ConfigurationChangeEvent
): boolean {
	return e.affectsConfiguration(CONFIG_NAMESPACE);
}
