import * as vscode from 'vscode';
import { getBuiltinFunction, toBuiltinSignatureInformation } from './galaxyBuiltins';
import { GalaxySymbolIndex } from './symbolIndex';
import {
  GALAXY_LANGUAGE_ID,
  getGalaxyIncludeAtPosition,
  getGalaxyIncludePrefixAtPosition,
  parseGalaxyDocument,
  symbolKindToDocumentKind
} from './galaxyLanguage';

function getWordUnderCursor(document: vscode.TextDocument, position: vscode.Position): string | undefined {
  const range = document.getWordRangeAtPosition(position, /[A-Za-z_][A-Za-z0-9_]*/);
  return range ? document.getText(range) : undefined;
}

function toDocumentSymbols(document: vscode.TextDocument): vscode.DocumentSymbol[] {
  return parseGalaxyDocument(document).map((symbol) => {
    const documentSymbol = new vscode.DocumentSymbol(
      symbol.name,
      symbol.detail,
      symbolKindToDocumentKind(symbol.kind),
      symbol.range,
      symbol.range
    );

    return documentSymbol;
  });
}

function getCallBeforeCursor(document: vscode.TextDocument, position: vscode.Position): {
  readonly name: string;
  readonly activeParameter: number;
} | undefined {
  const linePrefix = document.lineAt(position.line).text.slice(0, position.character);
  const match = linePrefix.match(/([A-Za-z_][A-Za-z0-9_]*)\s*\(([^()]*)$/);
  if (!match) {
    return undefined;
  }

  const activeParameter = match[2].trim().length === 0 ? 0 : match[2].split(',').length - 1;
  return { name: match[1], activeParameter };
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const index = new GalaxySymbolIndex();
  context.subscriptions.push(index);

  context.subscriptions.push(
    vscode.commands.registerCommand('galaxy.refreshIndex', async () => {
      await index.rebuild();
      await vscode.window.showInformationMessage('Galaxy symbol index refreshed.');
    }),
    vscode.languages.registerDefinitionProvider(
      { language: GALAXY_LANGUAGE_ID, scheme: 'file' },
      {
        async provideDefinition(document, position) {
          await index.ensureIndexed(document);

          const include = getGalaxyIncludeAtPosition(document, position);
          if (include) {
            const includeTargets = index.getIncludeTargets(include.name, document.uri);
            return includeTargets.map((uri) => new vscode.Location(uri, new vscode.Position(0, 0)));
          }

          const name = getWordUnderCursor(document, position);
          if (!name) {
            return undefined;
          }

          const localSymbols = parseGalaxyDocument(document).filter((symbol) => symbol.name === name);
          const workspaceSymbols = index.getDefinitions(name);
          const matches = [...localSymbols, ...workspaceSymbols];
          const seen = new Set<string>();
          const locations: vscode.Location[] = [];

          for (const symbol of matches) {
            const key = `${symbol.uri.toString()}:${symbol.range.start.line}:${symbol.range.start.character}`;
            if (seen.has(key)) {
              continue;
            }

            seen.add(key);
            locations.push(new vscode.Location(symbol.uri, symbol.range));
          }

          return locations.length > 0 ? locations : undefined;
        }
      }
    ),
    vscode.languages.registerCompletionItemProvider(
      { language: GALAXY_LANGUAGE_ID, scheme: 'file' },
      {
        provideCompletionItems(document, position) {
          const includePrefix = getGalaxyIncludePrefixAtPosition(document, position);
          if (includePrefix !== undefined) {
            return index.buildIncludeCompletionItems(includePrefix);
          }

          const range = document.getWordRangeAtPosition(position, /[A-Za-z_][A-Za-z0-9_]*/);
          const prefix = range ? document.getText(range) : '';
          return index.buildCompletionItems(prefix, parseGalaxyDocument(document));
        }
      },
      '_',
      '.'
    ),
    vscode.languages.registerDocumentSymbolProvider(
      { language: GALAXY_LANGUAGE_ID, scheme: 'file' },
      {
        provideDocumentSymbols(document) {
          return toDocumentSymbols(document);
        }
      }
    ),
    vscode.languages.registerReferenceProvider(
      { language: GALAXY_LANGUAGE_ID, scheme: 'file' },
      {
        async provideReferences(document, position, referenceContext, token) {
          await index.ensureIndexed(document);

          const name = getWordUnderCursor(document, position);
          if (!name) {
            return undefined;
          }

          return index.findReferences(name, referenceContext.includeDeclaration, token);
        }
      }
    ),
    vscode.languages.registerSignatureHelpProvider(
      { language: GALAXY_LANGUAGE_ID, scheme: 'file' },
      {
        provideSignatureHelp(document, position) {
          const call = getCallBeforeCursor(document, position);
          if (!call) {
            return undefined;
          }

          const builtin = getBuiltinFunction(call.name);
          if (!builtin) {
            return undefined;
          }

          const help = new vscode.SignatureHelp();
          help.signatures = [toBuiltinSignatureInformation(builtin)];
          help.activeSignature = 0;
          help.activeParameter = Math.min(call.activeParameter, Math.max(0, builtin.parameters.length - 1));
          return help;
        }
      },
      '(',
      ','
    )
  );

  void index.rebuild();
}

export function deactivate(): void {
  return;
}
