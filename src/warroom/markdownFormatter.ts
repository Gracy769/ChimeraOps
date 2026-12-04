export interface MarkdownTableSegment {
  kind: 'table';
  headers: string[];
  alignments: Array<'left' | 'center' | 'right'>;
  rows: string[][];
}

export interface MarkdownHeadingSegment {
  kind: 'heading';
  level: 1 | 2 | 3 | 4;
  text: string;
}

export interface MarkdownListSegment {
  kind: 'ul' | 'ol';
  items: Array<{ marker?: string; checked?: boolean; text: string }>;
}

export interface MarkdownBlockquoteSegment {
  kind: 'blockquote';
  lines: string[];
}

export interface MarkdownParagraphSegment {
  kind: 'paragraph';
  text: string;
}

export interface MarkdownDividerSegment {
  kind: 'hr';
}

export type MarkdownSegment =
  | MarkdownTableSegment
  | MarkdownHeadingSegment
  | MarkdownListSegment
  | MarkdownBlockquoteSegment
  | MarkdownParagraphSegment
  | MarkdownDividerSegment;

function parseTableRow(line: string): string[] {
  const trimmed = line.trim();
  const withoutEdges = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  return withoutEdges.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  if (cells.length === 0) return false;
  return cells.every((c) => /^:?-{2,}:?$/.test(c.trim()));
}

function parseTableAlignments(line: string): Array<'left' | 'center' | 'right'> {
  return parseTableRow(line).map((cell) => {
    const c = cell.trim();
    if (c.startsWith(':') && c.endsWith(':')) return 'center';
    if (c.endsWith(':')) return 'right';
    return 'left';
  });
}

function nextNonEmptyLineIndex(lines: string[], startIdx: number): number {
  let idx = startIdx;
  while (idx < lines.length && !lines[idx].trim()) {
    idx += 1;
  }
  return idx;
}

/**
 * Parses a markdown text block (outside of triple-backtick code fences)
 * into structured segments including GFM pipe tables (even when blank lines exist between rows!),
 * headings, lists, blockquotes, and paragraphs.
 */
export function parseMarkdownSegments(text: string): MarkdownSegment[] {
  const rawLines = text.split('\n');
  const segments: MarkdownSegment[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i].trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // 1. Check for GFM Pipe Table (header row followed by | :--- | :--- | separator row,
    // even if there is an empty blank line between the header row and the separator row!)
    const nextIdx = nextNonEmptyLineIndex(rawLines, i + 1);
    if (
      trimmed.includes('|') &&
      nextIdx < rawLines.length &&
      isTableSeparatorLine(rawLines[nextIdx])
    ) {
      const headers = parseTableRow(trimmed);
      const alignments = parseTableAlignments(rawLines[nextIdx]);
      const rows: string[][] = [];
      i = nextIdx + 1;

      while (i < rawLines.length) {
        const candidateIdx = nextNonEmptyLineIndex(rawLines, i);
        if (candidateIdx >= rawLines.length) {
          i = candidateIdx;
          break;
        }
        const rowCandidate = rawLines[candidateIdx].trim();
        // A table row must start with '|' or have at least 2 '|' pipe characters
        const pipeCount = (rowCandidate.match(/\|/g) ?? []).length;
        if (!rowCandidate.startsWith('|') && pipeCount < 2) {
          break;
        }
        if (isTableSeparatorLine(rowCandidate)) {
          i = candidateIdx + 1;
          continue;
        }
        rows.push(parseTableRow(rowCandidate));
        i = candidateIdx + 1;
      }

      segments.push({
        kind: 'table',
        headers,
        alignments,
        rows,
      });
      continue;
    }

    // 2. Horizontal Rule
    if (/^(---|\*\*\*|___)$/.test(trimmed)) {
      segments.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // 3. Headings (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = Math.min(4, headingMatch[1].length) as 1 | 2 | 3 | 4;
      segments.push({
        kind: 'heading',
        level,
        text: headingMatch[2].trim(),
      });
      i += 1;
      continue;
    }

    // 4. Blockquote (> ...)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('>')) {
        quoteLines.push(rawLines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      segments.push({ kind: 'blockquote', lines: quoteLines });
      continue;
    }

    // 5. Unordered list (- or *)
    if (/^[-*]\s+/.test(trimmed)) {
      const items: Array<{ checked?: boolean; text: string }> = [];
      while (i < rawLines.length) {
        const candidate = rawLines[i].trim();
        if (!/^[-*]\s+/.test(candidate)) break;
        const body = candidate.replace(/^[-*]\s+/, '');
        const checkMatch = body.match(/^\[([ xX])\]\s+(.*)$/);
        if (checkMatch) {
          items.push({
            checked: checkMatch[1].toLowerCase() === 'x',
            text: checkMatch[2],
          });
        } else {
          items.push({ text: body });
        }
        i += 1;
      }
      segments.push({ kind: 'ul', items });
      continue;
    }

    // 6. Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: Array<{ marker?: string; text: string }> = [];
      while (i < rawLines.length) {
        const candidate = rawLines[i].trim();
        const numMatch = candidate.match(/^(\d+\.)\s+(.*)$/);
        if (!numMatch) break;
        items.push({ marker: numMatch[1], text: numMatch[2] });
        i += 1;
      }
      segments.push({ kind: 'ol', items });
      continue;
    }

    // 7. Paragraph
    segments.push({ kind: 'paragraph', text: trimmed });
    i += 1;
  }

  return segments;
}

/**
 * Detects whether a fenced block is an ASCII / schematic architecture diagram
 * rather than an executable source code file.
 */
export function isAsciiArchitectureDiagram(code: string, language = ''): boolean {
  const lang = language.trim().toLowerCase();
  if (lang === 'ascii' || lang === 'diagram' || lang === 'schematic') {
    return true;
  }

  const hasBoxDrawing = /[─│┌┐└┘├┤┬┴┼►◄▼▲╔╗╚╝═║]/.test(code);
  const hasBracketNodes = /\[[^\]]{2,40}\]\s*(?:──|-->|->|<--|◄──)/.test(code);

  if (hasBoxDrawing || hasBracketNodes) {
    return true;
  }

  if (lang === 'text' || lang === 'plaintext' || lang === '') {
    const bracketCount = (code.match(/\[[^\]]+\]/g) ?? []).length;
    const arrowCount = (code.match(/-->|<--|->|<-|▼|▲|►|◄|\|/g) ?? []).length;
    if (bracketCount >= 2 && arrowCount >= 1) {
      return true;
    }
  }

  return false;
}

export interface ParsedDiagramSection {
  title: string;
  flowSteps: string[];
  rawLines: string[];
}

/**
 * Extracts structured diagram sections from an ASCII schematic block so it can be
 * rendered as a high-contrast visual schematic card in addition to clean preformatted lines.
 */
export function parseAsciiDiagramSections(code: string): ParsedDiagramSection[] {
  const rawLines = code.split('\n');
  const sections: ParsedDiagramSection[] = [];
  let current: ParsedDiagramSection | null = null;
  let lastNonEmptyLine = '';

  for (const rawLine of rawLines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();
    if (!trimmed) {
      lastNonEmptyLine = '';
      continue;
    }

    // A top-level section header in an ASCII diagram is a left-aligned [ Title ] or ### Title
    // that is not indented and not immediately preceded by a vertical connector (│, |, ▼, ▲).
    const isIndented = /^\s{2,}/.test(line);
    const precededByVerticalConnector = /[│|▼▲vV]$/.test(lastNonEmptyLine.trim());
    const headerMatch =
      (!isIndented && !precededByVerticalConnector && trimmed.match(/^\[([^\]]+)\]$/)) ||
      trimmed.match(/^###?\s+(.*)$/);

    if (
      headerMatch &&
      !trimmed.includes('──') &&
      !trimmed.includes('->')
    ) {
      current = {
        title: headerMatch[1].trim(),
        flowSteps: [],
        rawLines: [],
      };
      sections.push(current);
      lastNonEmptyLine = trimmed;
      continue;
    }

    if (!current) {
      current = {
        title: 'Architecture Flow',
        flowSteps: [],
        rawLines: [],
      };
      sections.push(current);
    }

    current.rawLines.push(line);
    lastNonEmptyLine = trimmed;

    const nodesInLine = Array.from(trimmed.matchAll(/\[([^\]]+)\]/g)).map((m) =>
      m[1].trim()
    );
    for (const n of nodesInLine) {
      if (!current.flowSteps.includes(n)) {
        current.flowSteps.push(n);
      }
    }
  }

  return sections;
}

/**
 * Strips raw markdown symbols (#, **, `, |) from short preview strings in the left chat feed.
 */
export function cleanChatPreviewText(markdown: string, maxLength = 155): string {
  const cleaned = markdown
    .split('\n')
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !line.startsWith('```') &&
        !isTableSeparatorLine(line)
    )
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/^\|+|\|+$/g, '')
        .trim()
    )
    .filter(Boolean)
    .join(' — ');

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength).trim()}...`;
}
