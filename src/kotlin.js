'use strict';
// Offline parser and static auditor for detekt.yml, proguard-rules.pro / R8 and ktlint .editorconfig files.

const CRITICAL_RULESETS = new Set(['potential-bugs', 'exceptions', 'coroutines', 'complexity']);
const CRITICAL_RULES = new Set([
  'UnsafeCallOnNullableType',
  'SwallowedException',
  'TooGenericExceptionCaught',
  'GlobalCoroutineUsage',
  'InjectDispatcher',
  'UnconditionalJumpStatementInLoop',
]);

function detectFormat(fileName = '') {
  const lower = String(fileName).toLowerCase();
  if (lower.endsWith('.pro')) return 'ProGuard / R8 Rules (.pro)';
  if (lower.endsWith('.editorconfig')) return 'ktlint EditorConfig (.editorconfig)';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'Detekt Config (.yml)';
  return 'Detekt Config (.yml)';
}

function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function redactSecret(val) {
  const s = String(val || '').trim();
  if (!s || s.length <= 4) return '<redacted>';
  return `${s.slice(0, 2)}***<redacted>`;
}

function parseDetektYaml(text, fileName) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  const rulesetItems = [];
  const proguardItems = [];
  const hygieneItems = [];
  const findings = [];
  let currentSet = 'root';
  let currentRule = '';

  function addFinding(row, severity, category, rule, target, message) {
    const f = { severity, category, rule, line: row.line, target, message };
    findings.push(f);
    row.findings.push(f);
    if (severity === 'error') row.errorCount += 1;
    else row.warningCount += 1;
    hygieneItems.push({ line: row.line, target, check: rule, status: severity, detail: message });
  }

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const rawLine = lines[i];
    const noComment = rawLine.replace(/#.*$/, '').trimEnd();
    if (!noComment.trim()) continue;
    const indent = rawLine.match(/^(\s*)/)[1].length;
    const kv = noComment.trim().match(/^([a-zA-Z0-9_.-]+)\s*:\s*(.*)$/);
    if (!kv) continue;

    const key = kv[1];
    const val = kv[2].trim().replace(/^['"]|['"]$/g, '');
    const isSecret = /(password|secret|token|api_key|apikey)/i.test(key);
    const displayVal = isSecret && val ? redactSecret(val) : (val || '(section)');

    let kind = 'setting';
    let scope = currentSet;
    let name = key;

    if (indent === 0) {
      currentSet = key;
      currentRule = '';
      kind = 'ruleset';
      scope = 'detekt';
      name = key;
    } else if (indent <= 2 && val === '') {
      currentRule = key;
      kind = 'rule';
      scope = currentSet;
      name = `${currentSet}.${key}`;
    } else {
      kind = currentRule ? 'rule-prop' : 'setting';
      scope = currentRule ? `${currentSet}.${currentRule}` : currentSet;
      name = currentRule ? `${currentSet}.${currentRule}.${key}` : `${currentSet}.${key}`;
    }

    const row = {
      index: rows.length,
      line: lineNo,
      name,
      scope,
      kind,
      value: displayVal,
      security: 'Detekt YAML',
      badge: indent === 0 ? 'ruleset' : (kind === 'rule' ? 'rule' : ''),
      risk: 'ok',
      errorCount: 0,
      warningCount: 0,
      raw: isSecret && val ? `${key}: ${displayVal}` : rawLine.trim(),
      findings: [],
      attrs: [
        { key: 'Path', value: name },
        { key: 'Rule Set', value: currentSet },
        { key: 'Rule', value: currentRule || '(ruleset-level)' },
        { key: 'Value', value: displayVal },
      ],
    };

    if (key === 'maxIssues' && Number(val) > 0) {
      addFinding(row, 'warning', 'Build Gate', 'kt-detekt-max-issues', name, `build.maxIssues is ${val}; set maxIssues to 0 to enforce a zero-new-issue gate.`);
    }
    if (key === 'active' && val.toLowerCase() === 'false') {
      if (!currentRule && CRITICAL_RULESETS.has(currentSet)) {
        addFinding(row, 'error', 'Rule Set', 'kt-detekt-ruleset-disabled', currentSet, `Critical Detekt rule set "${currentSet}" is disabled.`);
      } else if (currentRule && CRITICAL_RULES.has(currentRule)) {
        addFinding(row, 'warning', 'Safety Rule', 'kt-detekt-rule-disabled', `${currentSet}.${currentRule}`, `Safety rule "${currentRule}" is disabled.`);
      }
    }
    if (key === 'excludes' && /(\*\*\/\*\.kt|\*\*\/src\/\*\*)/i.test(val)) {
      addFinding(row, 'warning', 'Coverage', 'kt-detekt-broad-exclude', name, `Broad exclude pattern "${val}" skips source analysis coverage.`);
    }
    if (isSecret && val && !val.startsWith('${')) {
      addFinding(row, 'error', 'Secrets', 'kt-hardcoded-secret', name, `Hardcoded secret detected in ${name}.`);
    }

    row.risk = row.errorCount > 0 ? `${row.errorCount} error(s)` : (row.warningCount > 0 ? `${row.warningCount} warning(s)` : 'ok');
    rows.push(row);

    if (kind === 'ruleset') {
      rulesetItems.push({ line: lineNo, name: key, status: 'active', findingCount: 0, detail: 'Detekt rule set' });
    } else if (key === 'active' && !currentRule) {
      const lastSet = rulesetItems.find((x) => x.name === currentSet);
      if (lastSet) {
        lastSet.status = val.toLowerCase() === 'false' ? 'disabled' : 'active';
        lastSet.findingCount += row.errorCount + row.warningCount;
      }
    } else if (row.errorCount + row.warningCount > 0) {
      const lastSet = rulesetItems.find((x) => x.name === currentSet);
      if (lastSet) lastSet.findingCount += row.errorCount + row.warningCount;
    }
  }

  const findingErrors = findings.filter((f) => f.severity === 'error').length;
  const findingWarnings = findings.filter((f) => f.severity === 'warning').length;
  return {
    meta: {
      format: detectFormat(fileName),
      posture: findingErrors > 0 ? 'review required' : (findingWarnings > 0 ? 'warnings' : 'clean'),
    },
    totalLines: lines.length,
    rows,
    rulesetItems,
    proguardItems,
    hygieneItems,
    findings,
    stats: {
      rowCount: rows.length,
      rulesetCount: rulesetItems.length,
      proguardCount: proguardItems.length,
      hygieneCount: hygieneItems.length,
      findingErrors,
      findingWarnings,
    },
  };
}

function parseProGuard(text, fileName) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  const rulesetItems = [];
  const proguardItems = [];
  const hygieneItems = [];
  const findings = [];

  function addFinding(row, severity, category, rule, target, message) {
    const f = { severity, category, rule, line: row.line, target, message };
    findings.push(f);
    row.findings.push(f);
    if (severity === 'error') row.errorCount += 1;
    else row.warningCount += 1;
    hygieneItems.push({ line: row.line, target, check: rule, status: severity, detail: message });
  }

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.replace(/#.*$/, '').trim();
    if (!trimmed) continue;
    if (!trimmed.startsWith('-')) continue;

    const m = trimmed.match(/^(-[a-zA-Z0-9_-]+)\s*(.*)$/);
    if (!m) continue;
    const directive = m[1];
    const arg = m[2].trim();

    const row = {
      index: rows.length,
      line: lineNo,
      name: directive,
      scope: 'proguard/r8',
      kind: 'proguard',
      value: arg || '(flag)',
      security: 'ProGuard / R8',
      badge: directive.replace(/^-/, ''),
      risk: 'ok',
      errorCount: 0,
      warningCount: 0,
      raw: trimmed,
      findings: [],
      attrs: [
        { key: 'Directive', value: directive },
        { key: 'Target / Argument', value: arg || '(none)' },
      ],
    };

    if (directive === '-dontobfuscate') {
      addFinding(row, 'error', 'Obfuscation', 'kt-proguard-dontobfuscate', directive, '-dontobfuscate disables symbol obfuscation in release builds.');
    }
    if (directive === '-dontshrink') {
      addFinding(row, 'warning', 'Shrinking', 'kt-proguard-dontshrink', directive, '-dontshrink disables dead-code removal and bloats APK/JAR size.');
    }
    if (directive === '-dontoptimize') {
      addFinding(row, 'warning', 'Optimization', 'kt-proguard-dontoptimize', directive, '-dontoptimize disables bytecode optimization passes.');
    }
    if (directive === '-ignorewarnings') {
      addFinding(row, 'error', 'Build Safety', 'kt-proguard-ignorewarnings', directive, '-ignorewarnings masks unresolved classes and broken reflection rules at build time.');
    }
    if (directive === '-dontwarn' && /^\*\*(\.\*)?$/.test(arg)) {
      addFinding(row, 'error', 'Build Safety', 'kt-proguard-wildcard-dontwarn', directive, '-dontwarn ** globally suppresses all R8/ProGuard warnings; scope to specific packages.');
    }
    if (/^-keep(classmembers|classeswithmembers)?$/.test(directive) && /(class\s+\*\*\s*\{|class\s+[a-z0-9_]+\.\*\*\s*\{)/i.test(arg)) {
      addFinding(row, 'warning', 'Keep Scope', 'kt-proguard-wildcard-keep', directive, `Overly broad keep rule "${arg}" prevents R8/ProGuard from shrinking the package tree.`);
    }

    row.risk = row.errorCount > 0 ? `${row.errorCount} error(s)` : (row.warningCount > 0 ? `${row.warningCount} warning(s)` : 'ok');
    rows.push(row);
    proguardItems.push({
      line: lineNo,
      directive,
      target: arg || '(flag)',
      status: row.errorCount ? 'error' : (row.warningCount ? 'warning' : 'ok'),
    });
  }

  const findingErrors = findings.filter((f) => f.severity === 'error').length;
  const findingWarnings = findings.filter((f) => f.severity === 'warning').length;
  return {
    meta: {
      format: detectFormat(fileName),
      posture: findingErrors > 0 ? 'review required' : (findingWarnings > 0 ? 'warnings' : 'clean'),
    },
    totalLines: lines.length,
    rows,
    rulesetItems,
    proguardItems,
    hygieneItems,
    findings,
    stats: {
      rowCount: rows.length,
      rulesetCount: rulesetItems.length,
      proguardCount: proguardItems.length,
      hygieneCount: hygieneItems.length,
      findingErrors,
      findingWarnings,
    },
  };
}

function parseEditorConfig(text, fileName) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  const rulesetItems = [];
  const proguardItems = [];
  const hygieneItems = [];
  const findings = [];
  let section = 'root';

  function addFinding(row, severity, category, rule, target, message) {
    const f = { severity, category, rule, line: row.line, target, message };
    findings.push(f);
    row.findings.push(f);
    if (severity === 'error') row.errorCount += 1;
    else row.warningCount += 1;
    hygieneItems.push({ line: row.line, target, check: rule, status: severity, detail: message });
  }

  for (let i = 0; i < lines.length; i += 1) {
    const lineNo = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.replace(/[#;].*$/, '').trim();
    if (!trimmed) continue;
    const secM = trimmed.match(/^\[(.+)\]$/);
    if (secM) {
      section = secM[1];
      rulesetItems.push({ line: lineNo, name: section, status: 'section', findingCount: 0, detail: 'EditorConfig glob' });
      continue;
    }
    const kv = trimmed.match(/^([a-zA-Z0-9_.-]+)\s*=\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1];
    const val = kv[2].trim();
    const row = {
      index: rows.length,
      line: lineNo,
      name: key,
      scope: section,
      kind: 'ktlint',
      value: val,
      security: 'ktlint',
      badge: section,
      risk: 'ok',
      errorCount: 0,
      warningCount: 0,
      raw: trimmed,
      findings: [],
      attrs: [
        { key: 'Section', value: section },
        { key: 'Key', value: key },
        { key: 'Value', value: val },
      ],
    };

    if ((key === 'ktlint_standard_no-wildcard-imports' && val === 'disabled') || (key === 'disabled_rules' && /no-wildcard-imports/.test(val))) {
      addFinding(row, 'warning', 'ktlint', 'kt-ktlint-disabled-wildcard', key, 'Wildcard import check is disabled in ktlint config.');
    }
    if (key === 'max_line_length' && val.toLowerCase() === 'off') {
      addFinding(row, 'warning', 'ktlint', 'kt-ktlint-max-line-off', key, 'max_line_length is set to off; enforce a consistent line length limit.');
    }
    row.risk = row.errorCount > 0 ? `${row.errorCount} error(s)` : (row.warningCount > 0 ? `${row.warningCount} warning(s)` : 'ok');
    rows.push(row);
  }

  const findingErrors = findings.filter((f) => f.severity === 'error').length;
  const findingWarnings = findings.filter((f) => f.severity === 'warning').length;
  return {
    meta: {
      format: detectFormat(fileName),
      posture: findingErrors > 0 ? 'review required' : (findingWarnings > 0 ? 'warnings' : 'clean'),
    },
    totalLines: lines.length,
    rows,
    rulesetItems,
    proguardItems,
    hygieneItems,
    findings,
    stats: {
      rowCount: rows.length,
      rulesetCount: rulesetItems.length,
      proguardCount: proguardItems.length,
      hygieneCount: hygieneItems.length,
      findingErrors,
      findingWarnings,
    },
  };
}

function parseKotlinConfig(bufOrText, fileName = 'detekt.yml') {
  const text = Buffer.isBuffer(bufOrText) ? bufOrText.toString('utf8') : String(bufOrText || '');
  const lower = String(fileName).toLowerCase();
  if (lower.endsWith('.pro')) return parseProGuard(text, fileName);
  if (lower.endsWith('.editorconfig')) return parseEditorConfig(text, fileName);
  return parseDetektYaml(text, fileName);
}

function buildAuditMarkdown(entries) {
  const lines = ['# Kotlin Detekt & ProGuard Hygiene Audit', ''];
  let totalErrors = 0;
  let totalWarnings = 0;
  for (const e of entries) {
    totalErrors += e.parsed.stats.findingErrors;
    totalWarnings += e.parsed.stats.findingWarnings;
  }
  lines.push(`- Files audited: ${entries.length}`);
  lines.push(`- Total errors: ${totalErrors}`);
  lines.push(`- Total warnings: ${totalWarnings}`, '');
  for (const e of entries) {
    lines.push(`## ${e.fileName} (${e.parsed.meta.format})`, '');
    lines.push(`- Entries: ${e.parsed.stats.rowCount} | Errors: ${e.parsed.stats.findingErrors} | Warnings: ${e.parsed.stats.findingWarnings}`, '');
    if (!e.parsed.findings.length) {
      lines.push('No static Detekt, ProGuard or ktlint findings.', '');
    } else {
      lines.push('| Severity | Line | Rule | Target | Finding |');
      lines.push('| --- | ---: | --- | --- | --- |');
      for (const f of e.parsed.findings) {
        lines.push(`| ${f.severity.toUpperCase()} | ${f.line} | \`${f.rule}\` | \`${f.target}\` | ${f.message} |`);
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}

function buildDiffMarkdown(leftName, leftParsed, rightName, rightParsed) {
  const leftMap = new Map(leftParsed.rows.map((r) => [`${r.kind}:${r.name}`, r]));
  const rightMap = new Map(rightParsed.rows.map((r) => [`${r.kind}:${r.name}`, r]));
  const added = [];
  const removed = [];
  const changed = [];
  for (const [k, r] of rightMap.entries()) {
    if (!leftMap.has(k)) added.push(r);
    else if (leftMap.get(k).value !== r.value) changed.push({ left: leftMap.get(k), right: r });
  }
  for (const [k, r] of leftMap.entries()) {
    if (!rightMap.has(k)) removed.push(r);
  }
  const lines = [
    '# Kotlin Detekt & ProGuard Config Diff',
    '',
    `- Baseline: \`${leftName}\` (${leftParsed.stats.rowCount} entries, ${leftParsed.findings.length} findings)`,
    `- Compare: \`${rightName}\` (${rightParsed.stats.rowCount} entries, ${rightParsed.findings.length} findings)`,
    `- Added: ${added.length} | Removed: ${removed.length} | Changed: ${changed.length}`,
    '',
  ];
  if (added.length) {
    lines.push('## Added', '');
    for (const r of added) lines.push(`- \`${r.kind}\` **${r.name}** (line ${r.line})`);
    lines.push('');
  }
  if (removed.length) {
    lines.push('## Removed', '');
    for (const r of removed) lines.push(`- \`${r.kind}\` **${r.name}** (line ${r.line})`);
    lines.push('');
  }
  if (changed.length) {
    lines.push('## Changed', '');
    for (const c of changed) lines.push(`- \`${c.right.kind}\` **${c.right.name}**: \`${c.left.value}\` -> \`${c.right.value}\``);
    lines.push('');
  }
  return lines.join('\n');
}

function buildInventoryCsv(parsed) {
  const lines = ['line,kind,name,scope,security,value,risk'];
  for (const r of parsed.rows) {
    lines.push([r.line, r.kind, r.name, r.scope, r.security, r.value, r.risk].map(csvEscape).join(','));
  }
  return `${lines.join('\n')}\n`;
}

function buildInventoryMarkdown(parsed, fileName) {
  const lines = [
    `# Kotlin Rule Inventory: ${fileName}`,
    '',
    `- Format: ${parsed.meta.format}`,
    `- Entries: ${parsed.stats.rowCount} | Findings: ${parsed.findings.length}`,
    '',
    '| Line | Kind | Name | Scope | Value | Status |',
    '| ---: | --- | --- | --- | --- | --- |',
  ];
  for (const r of parsed.rows) {
    lines.push(`| ${r.line} | \`${r.kind}\` | \`${r.name}\` | \`${r.scope}\` | \`${r.value.replace(/\|/g, '\\|')}\` | ${r.risk} |`);
  }
  lines.push('');
  return lines.join('\n');
}

module.exports = {
  parseKotlinConfig,
  detectFormat,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildInventoryCsv,
  buildInventoryMarkdown,
};
