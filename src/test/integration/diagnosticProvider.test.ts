import * as assert from "assert";
import * as vscode from "vscode";
import { updateDiagnostics } from "../../providers/diagnosticProvider";
import { translationService } from "../../services/translationService";
import { patternService } from "../../services/patternService";
import * as config from "../../config";
import { CompiledPattern } from "../../types";

/**
 * Sort diagnostics by range for consistent test assertions
 */
function sortDiagnostics(
	diagnostics: readonly vscode.Diagnostic[]
): vscode.Diagnostic[] {
	return [...diagnostics].sort((a, b) => {
		if (a.range.start.line !== b.range.start.line) {
			return a.range.start.line - b.range.start.line;
		}
		return a.range.start.character - b.range.start.character;
	});
}

suite("Diagnostic Provider Integration", () => {
	let diagnosticCollection: vscode.DiagnosticCollection;

	// Store original functions to restore later
	let originalGetMissingKeyAction: typeof config.getMissingKeyAction;
	let originalGetTranslations: typeof translationService.getTranslations;
	let originalKeyExists: typeof translationService.keyExistsInTranslations;
	let originalGetCompiledPatterns: typeof patternService.getCompiledPatterns;

	// Mock translations that exist
	const existingKeys = new Set([
		"common.greeting",
		"common.button.save",
		"common.button.cancel",
	]);

	// Mock patterns matching t() and <T /> syntax
	const mockPatterns: CompiledPattern[] = [
		{
			name: "t() function",
			regex: /\bt\s*\(\s*['"]([^'"]*)/,
			fullRegex: /\bt\s*\(\s*['"]([^'"]*)['"](?:\s*,\s*['"]([^'"]*)['"])?/g,
			captureGroup: 1,
			defaultValueCaptureGroup: 2,
		},
		{
			name: "T component",
			regex: /(?<!\b)<T\s+[^>]*translationKey\s*=\s*['"]([^'"]*)/,
			fullRegex:
				/(?<!\b)<T(?:\s+[^>]*?)?\s+translationKey\s*=\s*['"]([^'"]+)['"](?:(?:\s+[^>]*?)?\s+defaultValue\s*=\s*['"]([^'"]+)['"])?[^>]*?\/?>/g,
			captureGroup: 1,
			defaultValueCaptureGroup: 2,
		},
	];

	suiteSetup(() => {
		diagnosticCollection =
			vscode.languages.createDiagnosticCollection("test-i18n");

		// Store original functions
		originalGetMissingKeyAction = config.getMissingKeyAction;
		originalGetTranslations = translationService.getTranslations;
		originalKeyExists = translationService.keyExistsInTranslations;
		originalGetCompiledPatterns = patternService.getCompiledPatterns;
	});

	setup(() => {
		// Mock config to return "add" by default
		(config as any).getMissingKeyAction = () => "add";

		// Mock translation service
		(translationService as any).getTranslations = () => ({});
		(translationService as any).keyExistsInTranslations = (key: string) =>
			existingKeys.has(key);

		// Mock pattern service
		(patternService as any).getCompiledPatterns = () => mockPatterns;
	});

	teardown(() => {
		diagnosticCollection.clear();

		// Restore original functions
		(config as any).getMissingKeyAction = originalGetMissingKeyAction;
		(translationService as any).getTranslations = originalGetTranslations;
		(translationService as any).keyExistsInTranslations = originalKeyExists;
		(patternService as any).getCompiledPatterns = originalGetCompiledPatterns;
	});

	suiteTeardown(() => {
		diagnosticCollection.dispose();
	});

	test("should create diagnostics for missing translation keys", async () => {
		const content =
			't("missing.key");\n<T translationKey="another.missing.key" />';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(diagnostics.length, 2, "Should find two diagnostics");

		const sorted = sortDiagnostics(diagnostics);

		// First diagnostic: t("missing.key")
		assert.strictEqual(
			sorted[0]!.message,
			"Missing translation key: missing.key"
		);
		assert.deepStrictEqual(sorted[0]!.range, new vscode.Range(0, 3, 0, 14));
		assert.strictEqual(sorted[0]!.severity, vscode.DiagnosticSeverity.Warning);
		assert.strictEqual(sorted[0]!.source, "i18n-intellisense");
		assert.strictEqual((sorted[0] as any).data.translationKey, "missing.key");

		// Second diagnostic: <T translationKey="another.missing.key" />
		assert.strictEqual(
			sorted[1]!.message,
			"Missing translation key: another.missing.key"
		);
		assert.deepStrictEqual(sorted[1]!.range, new vscode.Range(1, 19, 1, 38));
		assert.strictEqual(sorted[1]!.severity, vscode.DiagnosticSeverity.Warning);
		assert.strictEqual(sorted[1]!.source, "i18n-intellisense");
		assert.strictEqual(
			(sorted[1] as any).data.translationKey,
			"another.missing.key"
		);
	});

	test("should not create diagnostics for existing keys", async () => {
		const content =
			't("common.greeting");\n' +
			't("common.button.save");\n' +
			'<T translationKey="common.button.cancel" />';

		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics for existing keys"
		);
	});

	test("should not create diagnostic for partial matches", async () => {
		const content =
			'test("common.greeting", "Default value");\n' +
			't("common.button.save", "Default value");\n' +
			'<T translationKey="common.button.cancel-new" />' +
			'<commonT translationKey="common.button.cancel" />' +
			'"some.key.string".split(".")';

		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			1,
			"Should create diagnostic only for valid pattern match"
		);

		assert.strictEqual(
			diagnostics[0]!.message,
			"Missing translation key: common.button.cancel-new"
		);
	});

	test("should identify missing keys alongside existing ones", async () => {
		const content =
			't("common.greeting");\n' +
			't("missing.key");\n' +
			'<T translationKey="common.button.save" />\n' +
			'<T translationKey="another.missing" />';

		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(diagnostics.length, 2, "Should find only missing keys");

		const sorted = sortDiagnostics(diagnostics);

		assert.strictEqual(
			sorted[0]!.message,
			"Missing translation key: missing.key"
		);
		assert.strictEqual(
			sorted[1]!.message,
			"Missing translation key: another.missing"
		);
	});

	test("should capture default values for missing keys", async () => {
		const content =
			't("missing.default", "My Default Value");\n' +
			'<T translationKey="missing.jsx" defaultValue="JSX Default" />';

		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(diagnostics.length, 2, "Should find two diagnostics");

		const sorted = sortDiagnostics(diagnostics);

		// Check first diagnostic with default value
		const firstData = (sorted[0] as any).data;
		assert.strictEqual(firstData.translationKey, "missing.default");
		assert.strictEqual(firstData.defaultValue, "My Default Value");
		assert.strictEqual(firstData.patternName, "t() function");

		// Check second diagnostic with default value
		const secondData = (sorted[1] as any).data;
		assert.strictEqual(secondData.translationKey, "missing.jsx");
		assert.strictEqual(secondData.defaultValue, "JSX Default");
		assert.strictEqual(secondData.patternName, "T component");
	});

	test("should respect 'info' severity setting", async () => {
		(config as any).getMissingKeyAction = () => "info";

		const content = 't("missing.key");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(diagnostics.length, 1);
		assert.strictEqual(
			diagnostics[0]!.severity,
			vscode.DiagnosticSeverity.Information,
			"Should use Information severity when config is 'info'"
		);
	});

	test("should skip diagnostics when action is 'ignore'", async () => {
		(config as any).getMissingKeyAction = () => "ignore";

		const content = 't("missing.key");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics when action is 'ignore'"
		);
	});

	test("should skip diagnostics when no translations are loaded", async () => {
		(translationService as any).getTranslations = () => null;

		const content = 't("any.key");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics when translations are not loaded"
		);
	});

	test("should skip diagnostics when no patterns are available", async () => {
		(patternService as any).getCompiledPatterns = () => [];

		const content = 't("any.key");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics when no patterns are available"
		);
	});

	test("should handle multiple occurrences of the same missing key", async () => {
		const content =
			't("duplicate.key");\n' +
			't("duplicate.key");\n' +
			'<T translationKey="duplicate.key" />';

		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			3,
			"Should create a diagnostic for each occurrence"
		);

		diagnostics.forEach((diag) => {
			assert.strictEqual(
				diag.message,
				"Missing translation key: duplicate.key"
			);
		});
	});

	test("should handle keys with special characters", async () => {
		const content = 't("special.key-with_chars.123");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(diagnostics.length, 1);
		assert.strictEqual(
			diagnostics[0]!.message,
			"Missing translation key: special.key-with_chars.123"
		);
		assert.strictEqual(
			(diagnostics[0] as any).data.translationKey,
			"special.key-with_chars.123"
		);
	});

	test("should handle empty document", async () => {
		const content = "";
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics for empty document"
		);
	});

	test("should handle document with no translation calls", async () => {
		const content =
			'const x = "hello";\nfunction foo() { return 42; }\nconsole.log("test");';
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content,
		});

		updateDiagnostics(doc, diagnosticCollection);
		const diagnostics = diagnosticCollection.get(doc.uri);

		assert.ok(diagnostics, "Diagnostics should exist");
		assert.strictEqual(
			diagnostics.length,
			0,
			"Should not create diagnostics when no translation calls exist"
		);
	});
});
