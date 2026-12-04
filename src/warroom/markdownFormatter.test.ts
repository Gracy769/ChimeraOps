import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanChatPreviewText,
  isAsciiArchitectureDiagram,
  parseAsciiDiagramSections,
  parseMarkdownSegments,
} from './markdownFormatter';

test('parseMarkdownSegments parses spaced GFM pipe tables into structured table segments', () => {
  const raw = [
    '### Comparative Matrix',
    '',
    '| Metric | Neon Postgres CoW Branching | AWS RDS Read Replicas |',
    '',
    '| :--- | :--- | :--- |',
    '',
    '| **Provisioning Time** | ~1.2 seconds (pointer-based snapshot) | 3 to 12 minutes |',
    '',
    '| **Write Capability** | Full read-write isolation per branch | Read-only |',
  ].join('\n');

  const segments = parseMarkdownSegments(raw);
  assert.equal(segments.length, 2);
  assert.equal(segments[0].kind, 'heading');

  const table = segments[1];
  assert.equal(table.kind, 'table');
  if (table.kind === 'table') {
    assert.deepEqual(table.headers, [
      'Metric',
      'Neon Postgres CoW Branching',
      'AWS RDS Read Replicas',
    ]);
    assert.equal(table.rows.length, 2);
    assert.equal(table.rows[0][0], '**Provisioning Time**');
    assert.equal(table.rows[1][1], 'Full read-write isolation per branch');
  }
});

test('isAsciiArchitectureDiagram distinguishes ASCII box-drawing schematics from real TypeScript code', () => {
  const diagram = [
    '[ Neon CoW Branching ]',
    'Primary LSN: 0/1A50000 ──► [ Pageserver Storage ] ◄── Branch LSN: 0/1A50000',
    '                                   │',
    '                        (Copy-on-Write Paged Delta)',
    '                                   ▼',
    '                        [ CI Ephemeral Branch ]',
  ].join('\n');

  assert.equal(isAsciiArchitectureDiagram(diagram, 'text'), true);

  const sections = parseAsciiDiagramSections(diagram);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].title, 'Neon CoW Branching');
  assert.ok(sections[0].flowSteps.includes('Pageserver Storage'));

  const realTs = `export function add(a: number, b: number): number { return a + b; }`;
  assert.equal(isAsciiArchitectureDiagram(realTs, 'ts'), false);
});

test('cleanChatPreviewText removes raw markdown headings and bold markers for left chat cards', () => {
  const raw = `# Neon Postgres Copy-on-Write Branching vs. AWS RDS\n**Verdict:** Neon strictly outperforms RDS.`;
  const preview = cleanChatPreviewText(raw, 120);
  assert.equal(preview.includes('#'), false);
  assert.equal(preview.includes('**'), false);
  assert.ok(preview.startsWith('Neon Postgres Copy-on-Write Branching'));
});
