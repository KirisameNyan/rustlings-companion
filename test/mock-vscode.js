'use strict';

/**
 * A tiny stand-in for the `vscode` module so the extension can be exercised
 * from plain node (no VS Code, no display). Only the API surface our code
 * touches is implemented.
 */

const state = {
  commands: new Map(),
  config: new Map(),
  messages: [],
  quickPicks: [],
  openDialogs: [],
  codeLensProviders: [],
  treeViews: [],
  terminals: [],
  outputChannels: [],
  saveListeners: [],
  configListeners: [],
  terminalListeners: [],
  diagnostics: new Map(),
  answers: [],
  statusBarMessages: [],
};

class EventEmitter {
  constructor() {
    this.listeners = [];
    this.event = (listener) => {
      this.listeners.push(listener);
      return { dispose: () => {} };
    };
  }

  fire(value) {
    for (const listener of this.listeners) listener(value);
  }

  dispose() {
    this.listeners.length = 0;
  }
}

class Position {
  constructor(line, character) {
    this.line = line;
    this.character = character;
  }
}

class Range {
  constructor(startLine, startColumn, endLine, endColumn) {
    this.start = new Position(startLine, startColumn);
    this.end = new Position(endLine, endColumn);
  }
}

class ThemeIcon {
  constructor(id, color) {
    this.id = id;
    this.color = color;
  }
}

class ThemeColor {
  constructor(id) {
    this.id = id;
  }
}

class MarkdownString {
  constructor(value = '') {
    this.value = value;
  }

  appendMarkdown(text) {
    this.value += text;
    return this;
  }
}

class TreeItem {
  constructor(label, collapsibleState) {
    this.label = label;
    this.collapsibleState = collapsibleState;
  }
}

class CodeLens {
  constructor(range, command) {
    this.range = range;
    this.command = command;
  }
}

class Diagnostic {
  constructor(range, message, severity) {
    this.range = range;
    this.message = message;
    this.severity = severity;
  }
}

const Uri = {
  file(fsPath) {
    return {
      fsPath,
      scheme: 'file',
      path: fsPath,
      toString: () => `file://${fsPath}`,
    };
  },
};

function outputChannel(name) {
  const channel = {
    name,
    lines: [],
    append(text) {
      channel.lines.push(String(text));
    },
    appendLine(text) {
      channel.lines.push(String(text) + '\n');
    },
    clear() {
      channel.lines.length = 0;
    },
    show() {},
    dispose() {},
    get text() {
      return channel.lines.join('');
    },
  };
  state.outputChannels.push(channel);
  return channel;
}

function takeAnswer() {
  return state.answers.length ? state.answers.shift() : undefined;
}

function message(kind) {
  return (text, ...rest) => {
    state.messages.push({ kind, text, rest });
    return Promise.resolve(takeAnswer());
  };
}

const window = {
  activeTextEditor: undefined,
  createOutputChannel: outputChannel,
  createStatusBarItem() {
    return {
      text: '',
      tooltip: '',
      command: '',
      name: '',
      backgroundColor: undefined,
      color: undefined,
      show() {},
      hide() {},
      dispose() {},
    };
  },
  createTreeView(id, options) {
    const view = { id, options, message: undefined, reveal() {}, dispose() {} };
    state.treeViews.push(view);
    return view;
  },
  createWebviewPanel(viewType, title) {
    const panel = {
      viewType,
      title,
      disposed: false,
      webview: { html: '', onDidReceiveMessage() {} },
      onDidDispose(callback) {
        panel.disposeCallback = callback;
      },
      reveal() {},
      dispose() {
        panel.disposed = true;
        if (panel.disposeCallback) panel.disposeCallback();
      },
    };
    state.webviewPanel = panel;
    return panel;
  },
  createTerminal(options) {
    const terminal = {
      name: options && options.name,
      cwd: options && options.cwd,
      sent: [],
      sendText(text) {
        terminal.sent.push(text);
      },
      show() {},
      dispose() {
        for (const listener of state.terminalListeners) listener(terminal);
      },
    };
    state.terminals.push(terminal);
    return terminal;
  },
  showQuickPick(items) {
    state.quickPicks.push(items);
    return Promise.resolve(takeAnswer());
  },
  showOpenDialog() {
    return Promise.resolve(takeAnswer());
  },
  showInformationMessage: message('info'),
  showWarningMessage: message('warning'),
  showErrorMessage: message('error'),
  setStatusBarMessage(text) {
    state.statusBarMessages.push(text);
    return { dispose() {} };
  },
  showTextDocument(document) {
    state.openedDocument = document;
    return Promise.resolve({ document });
  },
  onDidCloseTerminal(listener) {
    state.terminalListeners.push(listener);
    return { dispose() {} };
  },
};

const workspace = {
  workspaceFolders: undefined,
  textDocuments: [],
  getConfiguration(section) {
    const prefix = section ? `${section}.` : '';
    return {
      get(key, fallback) {
        const full = `${prefix}${key}`;
        return state.config.has(full) ? state.config.get(full) : fallback;
      },
      update(key, value) {
        state.config.set(`${prefix}${key}`, value);
        return Promise.resolve();
      },
      has(key) {
        return state.config.has(`${prefix}${key}`);
      },
    };
  },
  onDidSaveTextDocument(listener) {
    state.saveListeners.push(listener);
    return { dispose() {} };
  },
  onDidChangeConfiguration(listener) {
    state.configListeners.push(listener);
    return { dispose() {} };
  },
  openTextDocument(uri) {
    const document = {
      uri,
      fileName: uri.fsPath,
      lineCount: 200,
      lineAt() {
        return { text: '' };
      },
      getText() {
        return '';
      },
    };
    state.openedDocument = document;
    return Promise.resolve(document);
  },
};

const commands = {
  registerCommand(id, callback) {
    state.commands.set(id, callback);
    return { dispose() {} };
  },
  async executeCommand(id, ...args) {
    const callback = state.commands.get(id);
    if (!callback) {
      if (id.startsWith('workbench.')) return undefined;
      throw new Error(`command not registered: ${id}`);
    }
    return callback(...args);
  },
};

const languages = {
  registerCodeLensProvider(selector, provider) {
    state.codeLensProviders.push({ selector, provider });
    return { dispose() {} };
  },
  createDiagnosticCollection(name) {
    const collection = {
      name,
      entries: state.diagnostics,
      set(uri, list) {
        state.diagnostics.set(uri.fsPath, list);
      },
      clear() {
        state.diagnostics.clear();
      },
      delete() {},
      dispose() {
        state.diagnostics.clear();
      },
    };
    return collection;
  },
};

const l10n = {
  t(message, ...args) {
    return String(message).replace(/\{(\d+)\}/g, (match, index) =>
      args[Number(index)] === undefined ? match : String(args[Number(index)])
    );
  },
};

module.exports = {
  __state: state,
  __setConfig(key, value) {
    state.config.set(key, value);
  },
  __queueAnswer(value) {
    state.answers.push(value);
  },
  __lastOutput() {
    return state.outputChannels.length ? state.outputChannels[state.outputChannels.length - 1].text : '';
  },
  EventEmitter,
  Position,
  Range,
  ThemeIcon,
  ThemeColor,
  MarkdownString,
  TreeItem,
  TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
  CodeLens,
  Diagnostic,
  DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2, Hint: 3 },
  Uri,
  StatusBarAlignment: { Left: 1, Right: 2 },
  ConfigurationTarget: { Global: 1, Workspace: 2, WorkspaceFolder: 3 },
  ViewColumn: { Active: -1, Beside: -2, One: 1 },
  window,
  workspace,
  commands,
  languages,
  l10n,
};
