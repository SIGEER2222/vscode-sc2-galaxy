import * as vscode from 'vscode';

export const GALAXY_LANGUAGE_ID = 'galaxy';

export const GALAXY_KEYWORDS = [
  'break',
  'case',
  'const',
  'continue',
  'default',
  'do',
  'else',
  'for',
  'if',
  'include',
  'native',
  'return',
  'static',
  'struct',
  'switch',
  'throw',
  'try',
  'catch',
  'while'
] as const;

export const GALAXY_TYPES = [
  'actor',
  'bank',
  'behavior',
  'bool',
  'byte',
  'catalog',
  'effect',
  'fixed',
  'frame',
  'game',
  'handle',
  'int',
  'order',
  'pathing',
  'player',
  'point',
  'region',
  'sound',
  'string',
  'timer',
  'trigger',
  'unit',
  'unitfilter',
  'unitgroup',
  'validator',
  'void',
  'wave'
] as const;

export type GalaxySymbolKind = 'function' | 'variable' | 'struct';

export interface GalaxySymbol {
  readonly name: string;
  readonly kind: GalaxySymbolKind;
  readonly uri: vscode.Uri;
  readonly range: vscode.Range;
  readonly detail: string;
}

export interface GalaxyInclude {
  readonly name: string;
  readonly uri: vscode.Uri;
  readonly range: vscode.Range;
}

const FUNCTION_DEFINITION = /^\s*(?:native\s+)?(?:static\s+)?(?:const\s+)?([A-Za-z_][A-Za-z0-9_]*)(?:\s*\[\s*\])?\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?=\()/;
const VARIABLE_DEFINITION = /^\s*(?:const\s+)?(?:static\s+)?([A-Za-z_][A-Za-z0-9_]*)(?:\s*\[\s*\])?\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?=[=;\[])/;
const STRUCT_DEFINITION = /^\s*struct\s+([A-Za-z_][A-Za-z0-9_]*)\b/;
const INCLUDE_STATEMENT = /^\s*include\s+"([^"]*)"/;

function stripForParsing(line: string, inBlockComment: boolean): { readonly code: string; readonly inBlockComment: boolean } {
  let code = '';
  let index = 0;
  let escaped = false;
  let inString = false;
  let state = inBlockComment;

  while (index < line.length) {
    const current = line[index];
    const next = line[index + 1];

    if (state) {
      if (current === '*' && next === '/') {
        state = false;
        index += 2;
        continue;
      }

      index += 1;
      continue;
    }

    if (inString) {
      if (escaped) {
        escaped = false;
        index += 1;
        continue;
      }

      if (current === '\\') {
        escaped = true;
        index += 1;
        continue;
      }

      if (current === '"') {
        inString = false;
      }

      index += 1;
      continue;
    }

    if (current === '/' && next === '/') {
      break;
    }

    if (current === '/' && next === '*') {
      state = true;
      index += 2;
      continue;
    }

    if (current === '"') {
      inString = true;
      index += 1;
      continue;
    }

    code += current;
    index += 1;
  }

  return { code, inBlockComment: state };
}

function stripForSearch(
  line: string,
  inBlockComment: boolean,
  includeStringLiterals: boolean
): { readonly code: string; readonly inBlockComment: boolean } {
  let code = '';
  let index = 0;
  let escaped = false;
  let inString = false;
  let state = inBlockComment;

  while (index < line.length) {
    const current = line[index];
    const next = line[index + 1];

    if (state) {
      if (current === '*' && next === '/') {
        code += '  ';
        state = false;
        index += 2;
        continue;
      }

      code += ' ';
      index += 1;
      continue;
    }

    if (inString) {
      code += includeStringLiterals ? current : ' ';

      if (escaped) {
        escaped = false;
        index += 1;
        continue;
      }

      if (current === '\\') {
        escaped = true;
        index += 1;
        continue;
      }

      if (current === '"') {
        inString = false;
      }

      index += 1;
      continue;
    }

    if (current === '/' && next === '/') {
      code += ' '.repeat(line.length - index);
      break;
    }

    if (current === '/' && next === '*') {
      code += '  ';
      state = true;
      index += 2;
      continue;
    }

    if (current === '"') {
      code += ' ';
      inString = true;
      index += 1;
      continue;
    }

    code += current;
    index += 1;
  }

  return { code, inBlockComment: state };
}

function countBraceDelta(code: string): number {
  let delta = 0;
  for (const character of code) {
    if (character === '{') {
      delta += 1;
    } else if (character === '}') {
      delta -= 1;
    }
  }

  return delta;
}

function toRange(lineText: string, lineNumber: number, match: RegExpMatchArray, groupIndex: number): vscode.Range {
  const symbolName = match[groupIndex];
  const matchStart = match.index ?? 0;
  const relativeIndex = lineText.indexOf(symbolName, matchStart);
  const start = relativeIndex >= 0 ? relativeIndex : matchStart;
  return new vscode.Range(lineNumber, start, lineNumber, start + symbolName.length);
}

export function isGalaxyDocument(document: vscode.TextDocument): boolean {
  return document.languageId === GALAXY_LANGUAGE_ID || document.fileName.toLowerCase().endsWith('.galaxy');
}

export function parseGalaxyDocument(document: vscode.TextDocument): GalaxySymbol[] {
  const symbols: GalaxySymbol[] = [];
  const lines = document.getText().split(/\r?\n/);
  let depth = 0;
  let inBlockComment = false;

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
    const lineText = lines[lineNumber];
    const parsed = stripForParsing(lineText, inBlockComment);
    inBlockComment = parsed.inBlockComment;
    const code = parsed.code;
    const trimmed = code.trim();

    if (depth === 0 && trimmed.length > 0) {
      const functionMatch = lineText.match(FUNCTION_DEFINITION);
      if (functionMatch) {
        const typeName = functionMatch[1];
        const symbolName = functionMatch[2];
        symbols.push({
          name: symbolName,
          kind: 'function',
          uri: document.uri,
          range: toRange(lineText, lineNumber, functionMatch, 2),
          detail: typeName
        });
      } else {
        const structMatch = lineText.match(STRUCT_DEFINITION);
        if (structMatch) {
          symbols.push({
            name: structMatch[1],
            kind: 'struct',
            uri: document.uri,
            range: toRange(lineText, lineNumber, structMatch, 1),
            detail: 'struct'
          });
        } else {
          const variableMatch = lineText.match(VARIABLE_DEFINITION);
          if (variableMatch) {
            const typeName = variableMatch[1];
            const symbolName = variableMatch[2];
            symbols.push({
              name: symbolName,
              kind: 'variable',
              uri: document.uri,
              range: toRange(lineText, lineNumber, variableMatch, 2),
              detail: typeName
            });
          }
        }
      }
    }

    depth = Math.max(0, depth + countBraceDelta(code));
  }

  return symbols;
}

export function parseGalaxyIncludes(document: vscode.TextDocument): GalaxyInclude[] {
  const includes: GalaxyInclude[] = [];
  const lines = document.getText().split(/\r?\n/);

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
    const lineText = lines[lineNumber];
    const match = lineText.match(INCLUDE_STATEMENT);
    if (!match) {
      continue;
    }

    const includeName = match[1];
    const quoteStart = lineText.indexOf('"');
    const start = quoteStart + 1;
    includes.push({
      name: includeName,
      uri: document.uri,
      range: new vscode.Range(lineNumber, start, lineNumber, start + includeName.length)
    });
  }

  return includes;
}

export function getGalaxyIncludeAtPosition(
  document: vscode.TextDocument,
  position: vscode.Position
): GalaxyInclude | undefined {
  const lineText = document.lineAt(position.line).text;
  const match = lineText.match(INCLUDE_STATEMENT);
  if (!match) {
    return undefined;
  }

  const includeName = match[1];
  const quoteStart = lineText.indexOf('"');
  const range = new vscode.Range(position.line, quoteStart + 1, position.line, quoteStart + 1 + includeName.length);
  return range.contains(position) ? { name: includeName, uri: document.uri, range } : undefined;
}

export function getGalaxyIncludePrefixAtPosition(
  document: vscode.TextDocument,
  position: vscode.Position
): string | undefined {
  const lineText = document.lineAt(position.line).text;
  const quoteStart = lineText.indexOf('"');
  if (quoteStart < 0 || position.character <= quoteStart) {
    return undefined;
  }

  const beforeQuote = lineText.slice(0, quoteStart);
  if (!/^\s*include\s*$/.test(beforeQuote)) {
    return undefined;
  }

  const closeQuote = lineText.indexOf('"', quoteStart + 1);
  const contentEnd = closeQuote >= 0 ? closeQuote : lineText.length;
  if (position.character > contentEnd) {
    return undefined;
  }

  return lineText.slice(quoteStart + 1, position.character);
}

export function findGalaxyWordReferences(
  document: vscode.TextDocument,
  word: string,
  includeStringLiterals: boolean
): vscode.Range[] {
  const ranges: vscode.Range[] = [];
  const lines = document.getText().split(/\r?\n/);
  const pattern = new RegExp(`\\b${escapeRegExp(word)}\\b`, 'g');
  let inBlockComment = false;

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber += 1) {
    const parsed = stripForSearch(lines[lineNumber], inBlockComment, includeStringLiterals);
    inBlockComment = parsed.inBlockComment;

    for (const match of parsed.code.matchAll(pattern)) {
      const start = match.index ?? 0;
      ranges.push(new vscode.Range(lineNumber, start, lineNumber, start + word.length));
    }
  }

  return ranges;
}

export function symbolKindToCompletionKind(kind: GalaxySymbolKind): vscode.CompletionItemKind {
  switch (kind) {
    case 'function':
      return vscode.CompletionItemKind.Function;
    case 'variable':
      return vscode.CompletionItemKind.Variable;
    case 'struct':
      return vscode.CompletionItemKind.Class;
    default:
      return vscode.CompletionItemKind.Text;
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function symbolKindToDocumentKind(kind: GalaxySymbolKind): vscode.SymbolKind {
  switch (kind) {
    case 'function':
      return vscode.SymbolKind.Function;
    case 'variable':
      return vscode.SymbolKind.Variable;
    case 'struct':
      return vscode.SymbolKind.Class;
    default:
      return vscode.SymbolKind.Variable;
  }
}
