# Changelog

## 0.1.0

- Initial release of Kotlin Detekt & ProGuard.
- Offline parser for `detekt.yml`, `detekt.yaml`, `proguard-rules.pro`, `consumer-rules.pro`, `*.pro` and ktlint `.editorconfig` files.
- Static checks for disabled Detekt rule sets and safety rules, `maxIssues > 0`, broad excludes, `-dontobfuscate`, `-dontshrink`, `-dontoptimize`, `-ignorewarnings`, `-dontwarn **`, wildcard `-keep class **`, disabled ktlint rules and hardcoded secrets.
- Pro tools (1 free try each): Markdown Detekt and ProGuard audit for a file or folder, Markdown config diff and local Markdown/CSV rule inventory export.
