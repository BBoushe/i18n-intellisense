// test/unit/patternService.test.ts
import * as assert from "assert";
import { TranslationPattern } from "../../types";

// Test the pattern compilation logic directly
suite("Pattern Compilation", () => {
	test("should compile basic pattern", () => {
		const pattern: TranslationPattern = {
			name: "test",
			pattern: 't\\("([^"]*)"',
			captureGroup: 1,
			enabled: true,
		};

		const regex = new RegExp(pattern.pattern);
		const match = 't("common.greeting")'.match(regex);

		assert.ok(match);
		assert.strictEqual(match[1], "common.greeting");
	});

	test("should compile pattern with default value", () => {
		const pattern: TranslationPattern = {
			name: "test",
			pattern: 't\\("([^"]*)"',
			fullPattern: 't\\("([^"]*)"(?:,\\s*"([^"]*)")?',
			captureGroup: 1,
			defaultValueCaptureGroup: 2,
			enabled: true,
		};

		const regex = new RegExp(pattern.fullPattern!, "gs");
		const match = 't("common.greeting", "Hello")'.match(regex);

		assert.ok(match);
	});
});
