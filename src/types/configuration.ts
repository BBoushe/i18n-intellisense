/** Configuration interface for translation patterns */
export interface TranslationPattern {
	name: string;
	pattern: string;
	captureGroup: number;
	enabled: boolean;
}

/** Configuration interface for translation files */
export interface TranslationFile {
	name: string;
	pattern?: string;
	path?: string;
}

/** Represents a compiled pattern for matching */
export interface CompiledPattern {
	name: string;
	regex: RegExp;
	captureGroup: number;
}
