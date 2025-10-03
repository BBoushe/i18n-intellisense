// test/unit/translationHelpers.test.ts
import * as assert from "assert";
import {
	setNestedProperty,
	getObjectValueByPath,
} from "../../utils/translationHelpers";
import { LocaleEntry } from "../../types";

suite("Translation Helpers", () => {
	suite("getObjectValueByPath", () => {
		test("should get top-level value", () => {
			const obj: LocaleEntry = { greeting: "Hello" };
			assert.strictEqual(getObjectValueByPath(obj, "greeting"), "Hello");
		});

		test("should get nested value", () => {
			const obj: LocaleEntry = {
				common: { button: { save: "Save" } },
			};
			assert.strictEqual(
				getObjectValueByPath(obj, "common.button.save"),
				"Save"
			);
		});

		test("should return empty string for missing path", () => {
			const obj: LocaleEntry = { greeting: "Hello" };
			assert.strictEqual(getObjectValueByPath(obj, "missing.path"), "");
		});

		test("should handle null object", () => {
			assert.strictEqual(getObjectValueByPath(null, "any.path"), "");
		});

		test("should handle empty path", () => {
			const obj: LocaleEntry = { greeting: "Hello" };
			assert.strictEqual(getObjectValueByPath(obj, ""), "");
		});
	});

	suite("setNestedProperty", () => {
		test("should set top-level property", () => {
			const obj: LocaleEntry = {};
			setNestedProperty(obj, "greeting", "Hello");
			assert.strictEqual(obj.greeting, "Hello");
		});

		test("should create intermediate objects", () => {
			const obj: LocaleEntry = {};
			setNestedProperty(obj, "common.button.save", "Save");
			assert.deepStrictEqual(obj, {
				common: { button: { save: "Save" } },
			});
		});

		test("should handle null object gracefully", () => {
			assert.doesNotThrow(() => {
				setNestedProperty(null, "any.path", "value");
			});
		});

		test("should handle empty path", () => {
			const obj: LocaleEntry = { existing: "value" };
			setNestedProperty(obj, "", "test");
			assert.strictEqual(obj.existing, "value");
		});
	});
});
