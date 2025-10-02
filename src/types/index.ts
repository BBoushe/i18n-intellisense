/** Represents an entry in the locale file
 *  @remark Can be a string or a nested object */
export interface LocaleEntry {
	[key: string]: string | LocaleEntry;
}

/** Configuration interface for translation patterns */
export interface TranslationPattern {
	name: string;
	pattern: string;
	captureGroup: number;
	fullPattern?: string;
	defaultValueCaptureGroup?: number;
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
	fullRegex?: RegExp;
	defaultValueCaptureGroup?: number;
}

export interface PathSuggestion {
	key: string;
	fullPath: string;
	isComplete: boolean;
	value?: string;
	childCount?: number;
}
