import * as vscode from 'vscode';
import * as path from 'path';
import { GALAXY_BUILTIN_FUNCTIONS, toBuiltinCompletionItem } from './galaxyBuiltins';
import {
  GALAXY_KEYWORDS,
  GALAXY_LANGUAGE_ID,
  GALAXY_TYPES,
  GalaxySymbol,
  findGalaxyWordReferences,
  isGalaxyDocument,
  parseGalaxyDocument,
  symbolKindToCompletionKind
} from './galaxyLanguage';

function symbolKey(symbol: GalaxySymbol): string {
  return `${symbol.kind}:${symbol.name}:${symbol.uri.toString()}:${symbol.range.start.line}:${symbol.range.start.character}`;
}

function isGalaxyUri(uri: vscode.Uri): boolean {
  return uri.scheme === 'file' && uri.path.toLowerCase().endsWith('.galaxy');
}

function normalizeIncludeName(name: string): string {
  return name.replace(/\\/g, '/').replace(/\.galaxy$/i, '').toLowerCase();
}

function normalizePathWithoutExtension(filePath: string): string {
  return filePath.replace(/\\/g, '/').replace(/\.galaxy$/i, '').toLowerCase();
}

function includeTargetNamesFromUri(uri: vscode.Uri): string[] {
  const normalizedPath = uri.fsPath.replace(/\\/g, '/').replace(/\.galaxy$/i, '');
  const segments = normalizedPath.split('/').filter((segment) => segment.length > 0);
  const names = new Set<string>();

  if (segments.length === 0) {
    return [];
  }

  names.add(segments[segments.length - 1]);

  const triggerLibsIndex = segments.findIndex((segment) => segment.toLowerCase() === 'triggerlibs');
  if (triggerLibsIndex >= 0) {
    names.add(segments.slice(triggerLibsIndex).join('/'));
  }

  return [...names];
}

interface GalaxyIncludeTarget {
  readonly name: string;
  readonly uri: vscode.Uri;
}

export class GalaxySymbolIndex implements vscode.Disposable {
  private readonly symbolsByName = new Map<string, GalaxySymbol[]>();
  private readonly symbolsByDocument = new Map<string, GalaxySymbol[]>();
  private readonly documentUris = new Map<string, vscode.Uri>();
  private readonly documentsByPathNoExt = new Map<string, vscode.Uri>();
  private readonly includeTargetsByName = new Map<string, GalaxyIncludeTarget[]>();
  private readonly includeNamesByDocument = new Map<string, string[]>();
  private readonly pendingRefreshes = new Map<string, NodeJS.Timeout>();
  private readonly disposables: vscode.Disposable[] = [];
  private rebuildPromise: Promise<void> | undefined;

  public constructor() {
    const openDisposable = vscode.workspace.onDidOpenTextDocument((document) => {
      if (isGalaxyDocument(document)) {
        void this.indexDocument(document);
      }
    });

    const saveDisposable = vscode.workspace.onDidSaveTextDocument((document) => {
      if (isGalaxyDocument(document)) {
        void this.indexDocument(document);
      }
    });

    const changeDisposable = vscode.workspace.onDidChangeTextDocument((event) => {
      if (isGalaxyDocument(event.document)) {
        this.scheduleIndex(event.document);
      }
    });

    const createDisposable = vscode.workspace.onDidCreateFiles((event) => {
      for (const file of event.files) {
        if (isGalaxyUri(file)) {
          void this.indexUri(file);
        }
      }
    });

    const deleteDisposable = vscode.workspace.onDidDeleteFiles((event) => {
      for (const file of event.files) {
        if (isGalaxyUri(file)) {
          this.removeDocument(file);
        }
      }
    });

    const renameDisposable = vscode.workspace.onDidRenameFiles((event) => {
      for (const file of event.files) {
        if (isGalaxyUri(file.oldUri) || isGalaxyUri(file.newUri)) {
          this.removeDocument(file.oldUri);
          void this.indexUri(file.newUri);
        }
      }
    });

    const watcher = vscode.workspace.createFileSystemWatcher('**/*.galaxy');
    watcher.onDidCreate((uri) => void this.indexUri(uri));
    watcher.onDidChange((uri) => void this.indexUri(uri));
    watcher.onDidDelete((uri) => this.removeDocument(uri));

    this.disposables.push(
      openDisposable,
      saveDisposable,
      changeDisposable,
      createDisposable,
      deleteDisposable,
      renameDisposable,
      watcher
    );
  }

  public async rebuild(): Promise<void> {
    const currentRebuild = this.rebuildCore();
    this.rebuildPromise = currentRebuild;

    try {
      await currentRebuild;
    } finally {
      if (this.rebuildPromise === currentRebuild) {
        this.rebuildPromise = undefined;
      }
    }
  }

  public async ensureIndexed(document?: vscode.TextDocument): Promise<void> {
    if (this.rebuildPromise) {
      await this.rebuildPromise;
    }

    if (document && isGalaxyDocument(document)) {
      await this.indexDocument(document);
    }
  }

  private async rebuildCore(): Promise<void> {
    this.clear();

    for (const document of vscode.workspace.textDocuments) {
      if (isGalaxyDocument(document)) {
        await this.indexDocument(document);
      }
    }

    const uris = await vscode.workspace.findFiles('**/*.galaxy');
    for (const uri of uris) {
      if (!this.symbolsByDocument.has(uri.toString())) {
        await this.indexUri(uri);
      }
    }
  }

  public getDefinitions(name: string): readonly GalaxySymbol[] {
    return this.symbolsByName.get(name) ?? [];
  }

  public getSymbols(): readonly GalaxySymbol[] {
    const unique = new Map<string, GalaxySymbol>();

    for (const symbols of this.symbolsByName.values()) {
      for (const symbol of symbols) {
        const key = symbolKey(symbol);
        if (!unique.has(key)) {
          unique.set(key, symbol);
        }
      }
    }

    return [...unique.values()];
  }

  public getIncludeTargets(name: string, fromUri?: vscode.Uri): readonly vscode.Uri[] {
    const localTarget = this.getRelativeIncludeTarget(name, fromUri);
    if (localTarget) {
      return [localTarget];
    }

    const targets = this.includeTargetsByName.get(normalizeIncludeName(name)) ?? [];
    const seen = new Set<string>();
    const uris: vscode.Uri[] = [];

    for (const target of targets) {
      const key = target.uri.toString();
      if (!seen.has(key)) {
        seen.add(key);
        uris.push(target.uri);
      }
    }

    return uris;
  }

  public buildCompletionItems(prefix: string, localSymbols: readonly GalaxySymbol[] = []): vscode.CompletionItem[] {
    const normalizedPrefix = prefix.toLowerCase();
    const items: vscode.CompletionItem[] = [];
    const unique = new Map<string, GalaxySymbol>();

    for (const symbol of [...localSymbols, ...this.getSymbols()]) {
      const key = symbolKey(symbol);
      if (!unique.has(key)) {
        unique.set(key, symbol);
      }
    }

    for (const keyword of GALAXY_KEYWORDS) {
      if (this.matchesPrefix(keyword, normalizedPrefix)) {
        const item = new vscode.CompletionItem(keyword, vscode.CompletionItemKind.Keyword);
        item.sortText = `0_${keyword}`;
        items.push(item);
      }
    }

    for (const typeName of GALAXY_TYPES) {
      if (this.matchesPrefix(typeName, normalizedPrefix)) {
        const item = new vscode.CompletionItem(typeName, vscode.CompletionItemKind.Class);
        item.sortText = `1_${typeName}`;
        items.push(item);
      }
    }

    for (const builtin of GALAXY_BUILTIN_FUNCTIONS) {
      if (this.matchesPrefix(builtin.name, normalizedPrefix)) {
        items.push(toBuiltinCompletionItem(builtin));
      }
    }

    for (const symbol of unique.values()) {
      if (!this.matchesPrefix(symbol.name, normalizedPrefix)) {
        continue;
      }

      const item = new vscode.CompletionItem(symbol.name, symbolKindToCompletionKind(symbol.kind));
      item.detail = `${symbol.detail} • ${vscode.workspace.asRelativePath(symbol.uri, false)}`;
      item.sortText = `2_${symbol.name.toLowerCase()}_${symbol.uri.toString()}`;
      items.push(item);
    }

    return items.slice(0, 100);
  }

  public buildIncludeCompletionItems(prefix: string): vscode.CompletionItem[] {
    const normalizedPrefix = normalizeIncludeName(prefix);
    const items: vscode.CompletionItem[] = [];
    const seen = new Set<string>();

    for (const targets of this.includeTargetsByName.values()) {
      for (const target of targets) {
        const label = target.name;
        const key = normalizeIncludeName(label);
        if (seen.has(key) || !this.matchesPrefix(label, normalizedPrefix)) {
          continue;
        }

        seen.add(key);
        const item = new vscode.CompletionItem(label, vscode.CompletionItemKind.File);
        item.detail = vscode.workspace.asRelativePath(target.uri, false);
        item.sortText = `0_${label.toLowerCase()}`;
        items.push(item);
      }
    }

    return items.slice(0, 100);
  }

  public async findReferences(
    name: string,
    includeDeclaration: boolean,
    token: vscode.CancellationToken
  ): Promise<vscode.Location[]> {
    const definitionKeys = new Set<string>();
    if (!includeDeclaration) {
      for (const symbol of this.getDefinitions(name)) {
        definitionKeys.add(this.locationKey(symbol.uri, symbol.range));
      }
    }

    const locations: vscode.Location[] = [];
    for (const uri of this.documentUris.values()) {
      if (token.isCancellationRequested || locations.length >= 500) {
        break;
      }

      try {
        const document = await vscode.workspace.openTextDocument(uri);
        for (const range of findGalaxyWordReferences(document, name, true)) {
          if (!includeDeclaration && definitionKeys.has(this.locationKey(uri, range))) {
            continue;
          }

          locations.push(new vscode.Location(uri, range));
          if (locations.length >= 500) {
            break;
          }
        }
      } catch {
        continue;
      }
    }

    return locations;
  }

  public async indexUri(uri: vscode.Uri): Promise<void> {
    try {
      const document = await vscode.workspace.openTextDocument(uri);
      await this.indexDocument(document);
    } catch {
      this.removeDocument(uri);
    }
  }

  public removeDocument(uri: vscode.Uri): void {
    const uriKey = uri.toString();
    const pendingRefresh = this.pendingRefreshes.get(uriKey);
    if (pendingRefresh) {
      clearTimeout(pendingRefresh);
      this.pendingRefreshes.delete(uriKey);
    }

    const symbols = this.symbolsByDocument.get(uriKey);
    if (symbols) {
      for (const symbol of symbols) {
        const bucket = this.symbolsByName.get(symbol.name);
        if (!bucket) {
          continue;
        }

        const nextBucket = bucket.filter((entry) => symbolKey(entry) !== symbolKey(symbol));
        if (nextBucket.length > 0) {
          this.symbolsByName.set(symbol.name, nextBucket);
        } else {
          this.symbolsByName.delete(symbol.name);
        }
      }
    }

    const includeNames = this.includeNamesByDocument.get(uriKey) ?? [];
    for (const name of includeNames) {
      const bucket = this.includeTargetsByName.get(normalizeIncludeName(name));
      if (!bucket) {
        continue;
      }

      const nextBucket = bucket.filter((target) => target.uri.toString() !== uriKey);
      if (nextBucket.length > 0) {
        this.includeTargetsByName.set(normalizeIncludeName(name), nextBucket);
      } else {
        this.includeTargetsByName.delete(normalizeIncludeName(name));
      }
    }

    this.documentUris.delete(uriKey);
    this.documentsByPathNoExt.delete(normalizePathWithoutExtension(uri.fsPath));
    this.symbolsByDocument.delete(uriKey);
    this.includeNamesByDocument.delete(uriKey);
  }

  public dispose(): void {
    for (const timer of this.pendingRefreshes.values()) {
      clearTimeout(timer);
    }
    this.pendingRefreshes.clear();
    this.symbolsByName.clear();
    this.symbolsByDocument.clear();
    this.documentUris.clear();
    this.documentsByPathNoExt.clear();
    this.includeTargetsByName.clear();
    this.includeNamesByDocument.clear();

    while (this.disposables.length > 0) {
      const disposable = this.disposables.pop();
      disposable?.dispose();
    }
  }

  private async indexDocument(document: vscode.TextDocument): Promise<void> {
    if (!isGalaxyDocument(document)) {
      return;
    }

    this.replaceDocumentIndex(document.uri, parseGalaxyDocument(document));
  }

  private replaceDocumentIndex(uri: vscode.Uri, symbols: readonly GalaxySymbol[]): void {
    this.removeDocument(uri);

    const uriKey = uri.toString();
    const nextSymbols = [...symbols];
    const includeNames = includeTargetNamesFromUri(uri);

    this.documentUris.set(uriKey, uri);
    this.documentsByPathNoExt.set(normalizePathWithoutExtension(uri.fsPath), uri);
    this.symbolsByDocument.set(uriKey, nextSymbols);
    this.includeNamesByDocument.set(uriKey, includeNames);

    for (const symbol of nextSymbols) {
      const bucket = this.symbolsByName.get(symbol.name) ?? [];
      bucket.push(symbol);
      this.symbolsByName.set(symbol.name, bucket);
    }

    for (const name of includeNames) {
      const key = normalizeIncludeName(name);
      const bucket = this.includeTargetsByName.get(key) ?? [];
      bucket.push({ name, uri });
      this.includeTargetsByName.set(key, bucket);
    }
  }

  private scheduleIndex(document: vscode.TextDocument): void {
    const uriKey = document.uri.toString();
    const existingTimer = this.pendingRefreshes.get(uriKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      this.pendingRefreshes.delete(uriKey);
      void this.indexDocument(document);
    }, 250);

    this.pendingRefreshes.set(uriKey, timer);
  }

  private clear(): void {
    this.symbolsByName.clear();
    this.symbolsByDocument.clear();
    this.documentUris.clear();
    this.documentsByPathNoExt.clear();
    this.includeTargetsByName.clear();
    this.includeNamesByDocument.clear();
  }

  private matchesPrefix(candidate: string, prefix: string): boolean {
    if (prefix.length === 0) {
      return true;
    }

    return normalizeIncludeName(candidate).startsWith(prefix);
  }

  private getRelativeIncludeTarget(name: string, fromUri?: vscode.Uri): vscode.Uri | undefined {
    if (!fromUri || fromUri.scheme !== 'file') {
      return undefined;
    }

    const includePath = name.replace(/\\/g, path.sep).replace(/\.galaxy$/i, '');
    const candidatePath = normalizePathWithoutExtension(path.resolve(path.dirname(fromUri.fsPath), includePath));
    return this.documentsByPathNoExt.get(candidatePath);
  }

  private locationKey(uri: vscode.Uri, range: vscode.Range): string {
    return `${uri.toString()}:${range.start.line}:${range.start.character}`;
  }
}
