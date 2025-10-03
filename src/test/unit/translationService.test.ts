// test/unit/translationService.test.ts
import * as assert from "assert";
import { LocaleEntry } from "../../types";

// Mock the translation service's core logic
suite("Translation Service Logic", () => {
	suite("getPathSuggestions", () => {
		const mockTranslations: LocaleEntry = {
			common: {
				button: {
					save: "Save",
					cancel: "Cancel",
				},
				label: {
					name: "Name",
				},
			},
			auth: {
				login: "Login",
			},
		};

		// Extract the logic into a testable function
		function getPathSuggestions(
			translations: LocaleEntry,
			currentPath: string
		) {
			// Copy your logic here for testing
			if (!currentPath) {
				return Object.keys(translations).map((key) => ({
					key,
					fullPath: key,
					isComplete: typeof translations[key] === "string",
				}));
			}

			const segments = currentPath.split(".");
			let current: LocaleEntry | string = translations;

			for (const segment of segments) {
				if (typeof current === "string") {
					return [];
				}
				if (!current[segment]) {
					return [];
				}
				current = current[segment];
			}

			if (typeof current === "string") {
				return [];
			}

			return Object.keys(current).map((key) => ({
				key,
				fullPath: `${currentPath}.${key}`,
				isComplete: typeof current[key] === "string",
			}));
		}

		test("should return top-level keys for empty path", () => {
			const result = getPathSuggestions(mockTranslations, "");
			assert.strictEqual(result.length, 2);
			assert.ok(result.some((s) => s.key === "common"));
			assert.ok(result.some((s) => s.key === "auth"));
		});

		test("should return nested keys", () => {
			const result = getPathSuggestions(mockTranslations, "common");
			assert.strictEqual(result.length, 2);
			assert.ok(result.some((s) => s.key === "button"));
			assert.ok(result.some((s) => s.key === "label"));
		});

		test("should return leaf keys", () => {
			const result = getPathSuggestions(mockTranslations, "common.button");
			assert.strictEqual(result.length, 2);
			assert.ok(result.some((s) => s.key === "save"));
			assert.ok(result.some((s) => s.key === "cancel"));
		});

		test("should return empty array for complete path", () => {
			const result = getPathSuggestions(mockTranslations, "common.button.save");
			assert.strictEqual(result.length, 0);
		});

		test("should handle invalid path", () => {
			const result = getPathSuggestions(mockTranslations, "invalid.path");
			assert.strictEqual(result.length, 0);
		});
	});
});
