# Folder Structure Rules

```text
src/
├── extension.ts                 # Entry point (activate/deactivate only)
├── types/
│   └── index.ts                 # All interfaces (LocaleEntry, TranslationPattern, etc.)
├── config/
│   └── index.ts                 # Configuration loading and management
├── providers/
│   ├── completionProvider.ts    # Completion provider registration + logic
│   ├── diagnosticProvider.ts    # Diagnostic provider registration + logic
│   └── codeActionProvider.ts    # Code action provider registration + logic
├── services/
│   ├── translationService.ts    # Translation loading, key lookups, path navigation
│   └── patternService.ts        # Pattern compilation and matching
├── commands/
│   ├── addMissingKey.ts         # Command implementation
│   └── reload.ts                # Reload command implementation
└── utils/
    ├── fileSystem.ts            # File reading/writing operations
    └── translationHelpers.ts    # setNestedProperty, getObjectValueByPath, etc.
```

## Heuristic for "Where Does This Go?"

Ask yourself:

- Does it register with VSCode? → providers/ or commands/
- Does it manage state/data? → services/
- Is it configuration? → config/
- Is it a pure helper? → utils/
- Is it a type? → types/
