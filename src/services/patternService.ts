import { CompiledPattern, TranslationPattern } from "../types";
import * as vscode from "vscode";

class PatternService {
	private compiledPatterns: CompiledPattern[] = [];

	constructor() {
		this.loadFromConfig();
	}

	loadFromConfig(): void {
		const config = vscode.workspace.getConfiguration("i18n-intellisense");
		const patterns: TranslationPattern[] = config.get("activationPatterns", []);

		this.compiledPatterns = patterns
			.filter((p) => p.enabled)
			.map(this.compilePattern);
	}

	getCompiledPatterns(): CompiledPattern[] {
		return this.compiledPatterns;
	}

	private compilePattern(pattern: TranslationPattern): CompiledPattern {
		return {
			name: pattern.name,
			regex: new RegExp(pattern.pattern),
			captureGroup: pattern.captureGroup || 1,
			fullRegex: pattern.fullPattern
				? new RegExp(pattern.fullPattern, "gs")
				: undefined,
			defaultValueCaptureGroup: pattern.defaultValueCaptureGroup || 2,
		};
	}
}

export const patternService = new PatternService();
