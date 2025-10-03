// test/integration/completionProvider.test.ts
import * as assert from "assert";
import * as vscode from "vscode";

suite("Completion Provider Integration", () => {
	test("should provide completions in t() function", async () => {
		// Create a test document
		const doc = await vscode.workspace.openTextDocument({
			language: "typescript",
			content: 't("common.',
		});

		const position = new vscode.Position(0, 10); // After the dot
		const completions =
			await vscode.commands.executeCommand<vscode.CompletionList>(
				"vscode.executeCompletionItemProvider",
				doc.uri,
				position
			);

		assert.ok(completions);
		assert.ok(completions.items.length > 0);
	});

	test("should provide completions in <T /> component", async () => {
		// Create a test document
		const doc = await vscode.workspace.openTextDocument({
			language: "typescriptreact",
			content: '<T translationKey="common.',
		});

		const position = new vscode.Position(0, 26); // After the dot
		const completions =
			await vscode.commands.executeCommand<vscode.CompletionList>(
				"vscode.executeCompletionItemProvider",
				doc.uri,
				position
			);

		assert.ok(completions);
		assert.ok(completions.items.length > 0);
	});
});
