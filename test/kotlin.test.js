'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  parseKotlinConfig,
  detectFormat,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildInventoryCsv,
  buildInventoryMarkdown,
} = require('../src/kotlin');
const { KotlinViewModel } = require('../src/view');
const { editorHtml, csp } = require('../src/html');

describe('Kotlin Detekt & ProGuard parser and model', () => {
  const sampleDetekt = fs.readFileSync(path.join(__dirname, '..', 'samples', 'detekt.yml'));
  const samplePro = fs.readFileSync(path.join(__dirname, '..', 'samples', 'proguard-rules.pro'));

  it('detects maxIssues > 0, disabled critical rule set, disabled safety rules and broad excludes in detekt.yml', () => {
    const parsed = parseKotlinConfig(sampleDetekt, 'detekt.yml');
    assert.equal(parsed.meta.format, 'Detekt Config (.yml)');
    assert.ok(parsed.stats.rulesetCount >= 4);
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-detekt-max-issues'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-detekt-ruleset-disabled'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-detekt-rule-disabled'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-detekt-broad-exclude'));
  });

  it('detects -dontobfuscate, -dontshrink, -dontoptimize, -ignorewarnings, -dontwarn ** and wildcard -keep in proguard-rules.pro', () => {
    const parsed = parseKotlinConfig(samplePro, 'proguard-rules.pro');
    assert.equal(parsed.meta.format, 'ProGuard / R8 Rules (.pro)');
    assert.ok(parsed.stats.proguardCount >= 6);
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-dontobfuscate'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-dontshrink'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-dontoptimize'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-ignorewarnings'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-wildcard-dontwarn'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-proguard-wildcard-keep'));
  });

  it('parses ktlint .editorconfig and flags disabled wildcard import rule and max_line_length = off', () => {
    const ec = '[*.{kt,kts}]\nktlint_standard_no-wildcard-imports = disabled\nmax_line_length = off\n';
    const parsed = parseKotlinConfig(ec, '.editorconfig');
    assert.equal(parsed.meta.format, 'ktlint EditorConfig (.editorconfig)');
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-ktlint-disabled-wildcard'));
    assert.ok(parsed.findings.some((f) => f.rule === 'kt-ktlint-max-line-off'));
  });

  it('reports zero findings on strict Detekt YAML config', () => {
    const clean = 'build:\n  maxIssues: 0\npotential-bugs:\n  active: true\n';
    const parsed = parseKotlinConfig(clean, 'detekt.yml');
    assert.equal(parsed.findings.length, 0);
    assert.equal(parsed.meta.posture, 'clean');
  });

  it('supports KotlinViewModel filtering, pagination and detail', () => {
    const parsed = parseKotlinConfig(sampleDetekt, 'detekt.yml');
    const vm = new KotlinViewModel(parsed, 'detekt.yml', sampleDetekt.length);
    assert.equal(vm.totalCount(), parsed.rows.length);
    const fCount = vm.setFilter({ kind: 'findings', text: '' });
    assert.ok(fCount >= 4);
    const rows = vm.rows(0, 10);
    assert.equal(rows.length, Math.min(10, fCount));
    const det = vm.detail(rows[0].index);
    assert.ok(det && det.attrs.length > 0);
  });

  it('builds Markdown audit, diff, CSV and Markdown inventory', () => {
    const p1 = parseKotlinConfig(sampleDetekt, 'detekt.yml');
    const p2 = parseKotlinConfig(samplePro, 'proguard-rules.pro');
    const audit = buildAuditMarkdown([{ fileName: 'detekt.yml', parsed: p1 }]);
    assert.match(audit, /Kotlin Detekt & ProGuard Hygiene Audit/);
    const diff = buildDiffMarkdown('detekt.yml', p1, 'proguard-rules.pro', p2);
    assert.match(diff, /Kotlin Detekt & ProGuard Config Diff/);
    const csv = buildInventoryCsv(p1);
    assert.match(csv, /^line,kind,name,scope,security,value,risk/m);
    const inv = buildInventoryMarkdown(p1, 'detekt.yml');
    assert.match(inv, /Kotlin Rule Inventory/);
  });

  it('generates strict CSP HTML and detects formats', () => {
    const html = editorHtml({ cspSource: 'vscode-webview://x', script: 'v.js', styleUri: 'v.css', title: 'detekt.yml' });
    assert.match(html, /default-src 'none'/);
    assert.match(csp('vscode-webview://x', 'abc'), /script-src 'nonce-abc'/);
    assert.equal(detectFormat('consumer-rules.pro'), 'ProGuard / R8 Rules (.pro)');
  });
});
