'use strict';

const vscode = require('vscode');

const t = (message, ...args) => vscode.l10n.t(message, ...args);

function findAnchorLine(document) {
  const limit = Math.min(document.lineCount, 80);
  for (let line = 0; line < limit; line++) {
    if (/^\s*(pub\s+)?fn\s+main\s*\(/.test(document.lineAt(line).text)) return line;
  }
  for (let line = 0; line < limit; line++) {
    const text = document.lineAt(line).text.trim();
    if (text === '#[cfg(test)]' || text === '#[test]') return line;
  }
  return 0;
}

class ExerciseCodeLensProvider {
  constructor(options = {}) {
    this.options = options;
    this._onDidChange = new vscode.EventEmitter();
    this.onDidChangeCodeLenses = this._onDidChange.event;
  }

  refresh() {
    this._onDidChange.fire();
  }

  provideCodeLenses(document) {
    if (typeof this.options.enabled === 'function' && !this.options.enabled()) return [];
    const name = typeof this.options.nameForPath === 'function' ? this.options.nameForPath(document.uri.fsPath) : null;
    if (!name) return [];

    const line = findAnchorLine(document);
    const range = new vscode.Range(line, 0, line, 0);
    return [
      new vscode.CodeLens(range, { title: t('▶ Run exercise'), command: 'rustlings.runExercise', arguments: [name] }),
      new vscode.CodeLens(range, { title: t('💡 Show hint'), command: 'rustlings.hint', arguments: [name] }),
      new vscode.CodeLens(range, { title: t('↺ Reset exercise'), command: 'rustlings.reset', arguments: [name] }),
    ];
  }
}

module.exports = { ExerciseCodeLensProvider, findAnchorLine };
