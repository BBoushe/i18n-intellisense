import { LocaleEntry } from "../types";

export function setNestedProperty(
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
	}

	current[keys[keys.length - 1]] = value; // set final value
}

/**
 * Gets a value from a nested object using a dot-separated path.
 */
export function getObjectValueByPath(
	obj: LocaleEntry | null,
	path: string
): string {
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
