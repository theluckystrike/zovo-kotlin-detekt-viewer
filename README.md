# Kotlin Detekt & ProGuard for VS Code

Inspect `detekt.yml`, `proguard-rules.pro`, `consumer-rules.pro`, R8 rules and `ktlint` `.editorconfig` files in VS Code with zero network calls. Android and JVM build configs often hide disabled `potential-bugs` or `coroutines` rule sets, high `maxIssues` budgets, `-dontobfuscate` or `-ignorewarnings` flags, global `-dontwarn **` suppressions and broad `-keep class **` rules. This extension parses Kotlin static analysis and shrinker configs locally in plain JavaScript with no cloud service and no JVM subprocess.

![Kotlin Detekt & ProGuard showing parsed Detekt rule sets, ProGuard keep rules and static hygiene findings](https://github.com/theluckystrike/zovo-kotlin-detekt-viewer/raw/HEAD/images/screenshot.png)

## What it opens

- Detekt rule configurations (`detekt.yml`, `detekt.yaml`, `*detekt*.yml`, `*detekt*.yaml`).
- ProGuard and R8 shrinker rule files (`proguard-rules.pro`, `consumer-rules.pro`, `*.pro`).
- Ktlint `.editorconfig` files via the Open in Kotlin Detekt & ProGuard command.

## The free part

- Summary bar: shows total rules or directives, Detekt rule sets, ProGuard/R8 directives, build posture and static findings.
- Rules & Directives table: lists every Detekt rule set, rule threshold, ProGuard `-keep` or `-dontwarn` directive and ktlint `.editorconfig` key with line number, scope, kind and risk status.
- Rule Sets view: lists every Detekt rule set or `.editorconfig` section with active state and finding count.
- ProGuard / R8 view: lists every `-keep`, `-dontobfuscate`, `-dontshrink`, `-dontoptimize`, `-dontwarn` and `-ignorewarnings` directive with target class pattern and status.
- Security & Hygiene view: flags disabled critical Detekt rule sets (`potential-bugs`, `exceptions`, `coroutines`, `complexity`), disabled safety rules (`UnsafeCallOnNullableType`, `SwallowedException`, `GlobalCoroutineUsage`), `maxIssues > 0`, broad excludes, `-dontobfuscate`, `-dontshrink`, `-dontoptimize`, `-ignorewarnings`, `-dontwarn **`, broad `-keep class **`, disabled ktlint wildcard-import rules and hardcoded secrets.

## The Pro tools, with 1 free try

Pro adds the audit, diff and export steps: generate a Markdown Detekt and ProGuard hygiene audit for one file or a folder, compare two Kotlin config files in Markdown, or export Markdown and CSV rule inventories locally. Your first try of each Pro tool is free. Zovo Pro is USD 19 once, and the team licence is USD 59.

## Why not plain text

Plain text editors do not summarize which Detekt safety rules are disabled or which ProGuard/R8 flags weaken obfuscation and tree shaking across long Android and JVM build configs. A local inspector puts rule coverage, keep directives and static findings on one screen without running Gradle or installing a JDK.

## More tools by Zovo

See full docs and install options at [vscode.zovo.one/extensions/zovo-kotlin-detekt-viewer/](https://vscode.zovo.one/extensions/zovo-kotlin-detekt-viewer/), browse Open VSX builds at [vscode.zovo.one/open-vsx/](https://vscode.zovo.one/open-vsx/), check enterprise offline deployment at [vscode.zovo.one/enterprise/](https://vscode.zovo.one/enterprise/), view all Zovo extensions at [vscode.zovo.one](https://vscode.zovo.one/), or check [Zovo Pro](https://vscode.zovo.one/pro/).

Related offline Zovo tools: [PowerShell & PSD1 Auditor](https://open-vsx.org/extension/zovo/zovo-powershell-script-auditor), [YAML Tree & Schema Inspector](https://open-vsx.org/extension/zovo/zovo-yaml-tree-inspector), [JAR & Class Viewer](https://open-vsx.org/extension/zovo/zovo-jar-viewer).
