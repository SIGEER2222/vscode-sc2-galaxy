import * as vscode from 'vscode';

export interface GalaxyBuiltinFunction {
  readonly name: string;
  readonly returnType: string;
  readonly parameters: readonly string[];
  readonly description: string;
}

export const GALAXY_BUILTIN_FUNCTIONS: readonly GalaxyBuiltinFunction[] = [
  {
    name: 'BankValueGetAsString',
    returnType: 'string',
    parameters: ['bank b', 'string section', 'string key'],
    description: 'Read a bank value as a string.'
  },
  {
    name: 'BankValueSetFromString',
    returnType: 'void',
    parameters: ['bank b', 'string section', 'string key', 'string value'],
    description: 'Write a string value into a bank.'
  },
  {
    name: 'CatalogEntryIsValid',
    returnType: 'bool',
    parameters: ['int catalog', 'string entry'],
    description: 'Check whether a catalog entry exists.'
  },
  {
    name: 'CatalogFieldValueGet',
    returnType: 'string',
    parameters: ['int catalog', 'string entry', 'string fieldPath', 'int player'],
    description: 'Read a catalog field value.'
  },
  {
    name: 'CatalogFieldValueSet',
    returnType: 'bool',
    parameters: ['int catalog', 'string entry', 'string fieldPath', 'int player', 'string value'],
    description: 'Write a catalog field value.'
  },
  {
    name: 'DialogCreate',
    returnType: 'int',
    parameters: ['int width', 'int height', 'int anchor', 'int offsetX', 'int offsetY', 'bool modal'],
    description: 'Create a dialog.'
  },
  {
    name: 'DialogSetVisible',
    returnType: 'void',
    parameters: ['int dialog', 'playergroup players', 'bool isVisible'],
    description: 'Show or hide a dialog.'
  },
  {
    name: 'DialogControlCreate',
    returnType: 'int',
    parameters: ['int dialog', 'int type'],
    description: 'Create a dialog control.'
  },
  {
    name: 'DialogControlSetPropertyAsText',
    returnType: 'void',
    parameters: ['int control', 'int property', 'playergroup players', 'text value'],
    description: 'Set a dialog control text property.'
  },
  {
    name: 'GameOver',
    returnType: 'void',
    parameters: ['int player', 'int type', 'bool showDialog', 'bool showScore'],
    description: 'End the game for a player.'
  },
  {
    name: 'GameSetNextMap',
    returnType: 'void',
    parameters: ['string inMap'],
    description: 'Set the next map.'
  },
  {
    name: 'PlayerGroupAll',
    returnType: 'playergroup',
    parameters: [],
    description: 'Return all players.'
  },
  {
    name: 'Point',
    returnType: 'point',
    parameters: ['fixed x', 'fixed y'],
    description: 'Create a point.'
  },
  {
    name: 'PointFromId',
    returnType: 'point',
    parameters: ['int id'],
    description: 'Get a point by generated editor id.'
  },
  {
    name: 'RandomFixed',
    returnType: 'fixed',
    parameters: ['fixed min', 'fixed max'],
    description: 'Return a random fixed value.'
  },
  {
    name: 'RandomInt',
    returnType: 'int',
    parameters: ['int min', 'int max'],
    description: 'Return a random integer.'
  },
  {
    name: 'RegionCircle',
    returnType: 'region',
    parameters: ['point center', 'fixed radius'],
    description: 'Create a circular region.'
  },
  {
    name: 'StringExternal',
    returnType: 'text',
    parameters: ['string s'],
    description: 'Resolve an external localized string.'
  },
  {
    name: 'TextExpressionAssemble',
    returnType: 'text',
    parameters: ['string id'],
    description: 'Assemble a text expression.'
  },
  {
    name: 'TimerCreate',
    returnType: 'timer',
    parameters: [],
    description: 'Create a timer.'
  },
  {
    name: 'TimerGetElapsed',
    returnType: 'fixed',
    parameters: ['timer t'],
    description: 'Get elapsed timer time.'
  },
  {
    name: 'TimerStart',
    returnType: 'void',
    parameters: ['timer t', 'fixed duration', 'bool periodic', 'int timeType'],
    description: 'Start a timer.'
  },
  {
    name: 'TriggerAddEventChatMessage',
    returnType: 'void',
    parameters: ['trigger t', 'int player', 'string inText', 'bool exact'],
    description: 'Add a chat-message event to a trigger.'
  },
  {
    name: 'TriggerCreate',
    returnType: 'trigger',
    parameters: ['string inFunction'],
    description: 'Create a trigger from a function name.'
  },
  {
    name: 'TriggerDebugOutput',
    returnType: 'void',
    parameters: ['int type', 'text inText', 'bool includeGameUI'],
    description: 'Write debug output.'
  },
  {
    name: 'UIDisplayMessage',
    returnType: 'void',
    parameters: ['playergroup players', 'int messageArea', 'text messageText'],
    description: 'Display a UI message.'
  },
  {
    name: 'UnitCreate',
    returnType: 'unitgroup',
    parameters: ['int inCount', 'string inUnitType', 'int inCreateStyle', 'int inPlayer', 'point inPos', 'fixed inFacing'],
    description: 'Create units and return the created group.'
  },
  {
    name: 'UnitGetPosition',
    returnType: 'point',
    parameters: ['unit inUnit'],
    description: 'Get a unit position.'
  },
  {
    name: 'UnitGetType',
    returnType: 'string',
    parameters: ['unit inUnit'],
    description: 'Get a unit type id.'
  },
  {
    name: 'UnitGroup',
    returnType: 'unitgroup',
    parameters: ['string type', 'int player', 'region r', 'unitfilter filter', 'int maxCount'],
    description: 'Create a unit group query result.'
  },
  {
    name: 'UnitGroupLoopBegin',
    returnType: 'void',
    parameters: ['unitgroup g'],
    description: 'Begin iterating a unit group.'
  },
  {
    name: 'UnitGroupLoopCurrent',
    returnType: 'unit',
    parameters: [],
    description: 'Get the current unit group loop item.'
  },
  {
    name: 'UnitGroupLoopEnd',
    returnType: 'void',
    parameters: [],
    description: 'End iterating a unit group.'
  },
  {
    name: 'UnitOrder',
    returnType: 'order',
    parameters: ['unit inUnit', 'int inIndex'],
    description: 'Read a unit order.'
  },
  {
    name: 'UnitRemove',
    returnType: 'void',
    parameters: ['unit inUnit'],
    description: 'Remove a unit.'
  },
  {
    name: 'Wait',
    returnType: 'void',
    parameters: ['fixed inSecs', 'int inTimeType'],
    description: 'Wait for a duration.'
  }
];

export function getBuiltinFunction(name: string): GalaxyBuiltinFunction | undefined {
  return GALAXY_BUILTIN_FUNCTIONS.find((entry) => entry.name === name);
}

export function toBuiltinSignatureLabel(entry: GalaxyBuiltinFunction): string {
  return `${entry.returnType} ${entry.name}(${entry.parameters.join(', ')})`;
}

export function toBuiltinCompletionItem(entry: GalaxyBuiltinFunction): vscode.CompletionItem {
  const item = new vscode.CompletionItem(entry.name, vscode.CompletionItemKind.Function);
  item.detail = toBuiltinSignatureLabel(entry);
  item.documentation = entry.description;
  item.sortText = `2_builtin_${entry.name.toLowerCase()}`;
  item.insertText = toBuiltinSnippet(entry);
  return item;
}

export function toBuiltinSignatureInformation(entry: GalaxyBuiltinFunction): vscode.SignatureInformation {
  const signature = new vscode.SignatureInformation(toBuiltinSignatureLabel(entry), entry.description);
  signature.parameters = entry.parameters.map((parameter) => new vscode.ParameterInformation(parameter));
  return signature;
}

function toBuiltinSnippet(entry: GalaxyBuiltinFunction): vscode.SnippetString {
  if (entry.parameters.length === 0) {
    return new vscode.SnippetString(`${entry.name}()`);
  }

  const placeholders = entry.parameters.map((parameter, index) => {
    const parts = parameter.split(/\s+/);
    const argumentName = parts[parts.length - 1] ?? `arg${index + 1}`;
    return `\${${index + 1}:${argumentName}}`;
  });

  return new vscode.SnippetString(`${entry.name}(${placeholders.join(', ')})`);
}
