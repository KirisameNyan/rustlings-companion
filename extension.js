'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');

const { run } = require('./lib/cli');
const store = require('./lib/state');
const { ExercisesTreeProvider } = require('./lib/tree');
const { HintPanel } = require('./lib/hint');
const { ExerciseCodeLensProvider } = require('./lib/codelens');
const { isInside, firstLine } = require('./lib/util');

const t = (message, ...args) => vscode.l10n.t(message, ...args);

const VIEW_ID = 'rustlings.exercises';
const ROOT_KEY = 'rustlings.root';
const BROWSE = '__browse__';

/** Everything we know about the selected rustlings workspace. */
const state = {
  root: null,
  sections: [],
  exercises: [],
  byName: new Map(),
  byFile: new Map(),
  current: null,
  done: new Set(),
};

let context;
let outputChannel;
let diagnostics;
let treeProvider;
let treeView;
let statusItem;
let hintPanel;
let codeLensProvider;

let runCounter = 0;
let saveTimer = null;
let revertTimer = null;
const ownTerminals = new Set();

// ---------------------------------------------------------------- settings --

function cfg() {
  return vscode.workspace.getConfiguration('rustlings');
}

function binaryPath() {
  const value = String(cfg().get('binaryPath') || '').trim();
  return value || 'rustlings';
}

function flag(name, fallback) {
  const value = cfg().get(name);
  return value === undefined ? fallback : Boolean(value);
}

// ------------------------------------------------------------ model loading --

function nameForPath(file) {
  if (!file) return null;
  return state.byFile.get(path.resolve(file)) || null;
}

function firstPending() {
  for (const exercise of state.exercises) {
    if (!state.done.has(exercise.name)) return exercise.name;
  }
  return null;
}

async function reload() {
  if (!state.root) {
    treeView.message = t('No rustlings exercises folder selected yet. Use the menu to pick one.');
    treeProvider.refresh();
    updateStatus();
    return;
  }

  const scanned = store.scanWorkspace(state.root);
  state.sections = scanned.sections;
  state.exercises = scanned.exercises;
  state.byName = scanned.byName;
  state.byFile = scanned.byFile;

  const persisted = store.readState(state.root);
  state.done = new Set([...persisted.done].filter((name) => state.byName.has(name)));
  state.current =
    persisted.pointer && state.byName.has(persisted.pointer) ? persisted.pointer : firstPending();

  treeView.message = state.exercises.length
    ? undefined
    : t('No exercises found in {0}. Pick another folder or run `rustlings init`.', state.root);

  treeProvider.refresh();
  if (codeLensProvider) codeLensProvider.refresh();
  updateStatus();
}

// ------------------------------------------------------- workspace discovery --

function workspaceFolderRoots() {
  const folders = vscode.workspace.workspaceFolders || [];
  return folders.map((folder) => folder.uri.fsPath);
}

function detectFromWorkspace() {
  for (const folder of workspaceFolderRoots()) {
    if (store.looksLikeRustlingsRoot(folder)) return folder;
    let children = [];
    try {
      children = fs.readdirSync(folder, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const child of children) {
      if (!child.isDirectory() || child.name.startsWith('.') || child.name === 'target') continue;
      const candidate = path.join(folder, child.name);
      if (store.looksLikeRustlingsRoot(candidate)) return candidate;
    }
  }
  return null;
}

async function chooseFolderInteractively() {
  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: t('Use this folder'),
    title: t('Select the folder that contains exercises/ and Cargo.toml'),
  });
  if (!picked || !picked.length) return null;
  return picked[0].fsPath;
}

async function applyRoot(root) {
  state.root = root;
  await context.globalState.update(ROOT_KEY, root);
  await reload();
  vscode.window.setStatusBarMessage(t('Rustlings exercises folder: {0}', root), 5000);
  return root;
}

async function selectWorkspace() {
  const candidates = store.discoverCandidates(workspaceFolderRoots());
  const items = candidates.map((root) => ({
    label: path.basename(root),
    description: root,
    iconPath: new vscode.ThemeIcon('folder'),
    root,
  }));
  items.push({
    label: t('Choose another folder…'),
    description: '',
    iconPath: new vscode.ThemeIcon('folder-opened'),
    root: BROWSE,
  });

  const picked = await vscode.window.showQuickPick(items, {
    title: t('Select your rustlings exercises folder'),
    placeHolder: t('Folder that contains exercises/ and Cargo.toml'),
    matchOnDescription: true,
  });
  if (!picked) return null;

  let root = picked.root;
  if (root === BROWSE) {
    root = await chooseFolderInteractively();
    if (!root) return null;
    if (!store.looksLikeRustlingsRoot(root)) {
      const init = await vscode.window.showWarningMessage(
        t('{0} does not look like a rustlings workspace (no exercises/ or Cargo.toml).', root),
        t('Initialize rustlings here'),
        t('Cancel')
      );
      if (init === t('Initialize rustlings here')) startTerminal(['init'], root);
      return null;
    }
  }
  return applyRoot(root);
}

async function ensureRoot(interactive) {
  if (state.root) return true;

  const configured = String(cfg().get('workspacePath') || '').trim();
  if (configured && store.looksLikeRustlingsRoot(configured)) {
    state.root = configured;
    await reload();
    return true;
  }

  const remembered = context.globalState.get(ROOT_KEY);
  if (remembered && store.looksLikeRustlingsRoot(remembered)) {
    state.root = remembered;
    await reload();
    return true;
  }

  const detected = detectFromWorkspace();
  if (detected) {
    state.root = detected;
    await reload();
    return true;
  }

  if (!interactive) return false;
  const chosen = await selectWorkspace();
  return Boolean(chosen);
}

// ------------------------------------------------------------------ running --

function exerciseFromName(name) {
  if (!name) return null;
  return state.byName.get(name) || null;
}

async function runExercise(name, options = {}) {
  if (!name) return null;
  if (!(await ensureRoot(true))) return null;

  const exercise = exerciseFromName(name);
  if (!exercise) {
    vscode.window.showWarningMessage(t('Unknown exercise: {0}', name));
    return null;
  }

  const sequence = ++runCounter;
  statusBusy(name);

  outputChannel.clear();
  outputChannel.appendLine(`▶ rustlings run ${name}`);
  outputChannel.appendLine(`  cwd: ${state.root}`);
  outputChannel.appendLine('');

  const result = await run(binaryPath(), ['run', name], {
    cwd: state.root,
    onOutput: (chunk) => outputChannel.append(chunk),
  });
  if (sequence !== runCounter) return result;

  if (result.error && result.error.code === 'ENOENT') {
    updateStatus();
    const choice = await vscode.window.showErrorMessage(
      t('Could not run "{0}". Install rustlings with `cargo install rustlings` or set `rustlings.binaryPath`.', binaryPath()),
      t('Open settings')
    );
    if (choice === t('Open settings')) {
      await vscode.commands.executeCommand('workbench.action.openSettings', 'rustlings.binaryPath');
    }
    return result;
  }

  const wasDone = state.done.has(name);
  await reload();

  if (result.code !== 0) {
    publishDiagnostics(result.output);
    statusError(name);
    if (options.auto) {
      vscode.window.setStatusBarMessage(t('{0} failed — see the Rustlings output', name), 5000);
    } else {
      outputChannel.show(true);
    }
    return result;
  }

  diagnostics.clear();
  statusSuccess(name);

  const newlySolved = !wasDone && state.done.has(name);
  if (newlySolved) {
    await announceSolved(name);
  } else if (options.manual && flag('autoOpenNext', false) && state.current) {
    await openExercise(state.current);
  }
  return result;
}

async function announceSolved(name) {
  const total = state.exercises.length;
  const solved = state.done.size;

  if (solved >= total && total > 0) {
    vscode.window.showInformationMessage(t('All {0} exercises solved! 🎉', total));
    return;
  }

  const next = state.current;

  if (next && flag('autoOpenNext', false)) {
    await openExercise(next);
    vscode.window.setStatusBarMessage(t('{0} solved — opened {1}', name, next), 5000);
    return;
  }

  const openNext = t('Open next exercise');
  const showHint = t('Show hint');
  const buttons = next ? [openNext, showHint] : [showHint];
  const answer = await vscode.window.showInformationMessage(
    t('{0} solved! ({1}/{2})', name, solved, total),
    ...buttons
  );
  if (answer === openNext && next) {
    await openExercise(next);
  } else if (answer === showHint && next) {
    await showHintFor(next);
  }
}

async function runCurrent() {
  const editorName = nameForPath(vscode.window.activeTextEditor?.document.uri.fsPath);
  const name = editorName || state.current || firstPending();
  if (!name) {
    if (!(await ensureRoot(true))) return;
    vscode.window.showInformationMessage(t('All exercises are solved. 🎉'));
    return;
  }
  await runExercise(name, { manual: true });
}

async function runForFile(arg) {
  let file = null;
  if (arg && arg.fsPath) file = arg.fsPath;
  else if (arg && arg.uri && arg.uri.fsPath) file = arg.uri.fsPath;
  else if (arg && arg.document && arg.document.uri) file = arg.document.uri.fsPath;
  else if (vscode.window.activeTextEditor) file = vscode.window.activeTextEditor.document.uri.fsPath;

  if (!file) {
    vscode.window.showWarningMessage(t('Open an exercise file first.'));
    return;
  }
  if (!(await ensureRoot(true))) return;

  const name = nameForPath(file);
  if (!name) {
    vscode.window.showWarningMessage(t('{0} is not part of the selected rustlings workspace.', path.basename(file)));
    return;
  }
  await runExercise(name, { manual: true });
}

// ----------------------------------------------------------------- exercise --

async function openExercise(name) {
  const exercise = exerciseFromName(name);
  if (!exercise) return;
  const document = await vscode.workspace.openTextDocument(vscode.Uri.file(exercise.file));
  await vscode.window.showTextDocument(document, { preview: false });
}

async function goToNext() {
  if (!(await ensureRoot(true))) return;
  const next = state.current || firstPending();
  if (!next) {
    vscode.window.showInformationMessage(t('All exercises are solved. 🎉'));
    return;
  }
  await openExercise(next);
}

async function showHintFor(name) {
  if (!name) {
    vscode.window.showWarningMessage(t('No exercise selected.'));
    return;
  }
  if (!(await ensureRoot(true))) return;

  const result = await run(binaryPath(), ['hint', name], { cwd: state.root });
  const text = String(result.output || '').trim();
  if (!text || result.code !== 0) {
    const message = text ? firstLine(text, 200) : t('No hint available for {0}.', name);
    vscode.window.showWarningMessage(message);
    return;
  }
  hintPanel.show(name, text);
}

async function resetExercise(name) {
  if (!name) {
    vscode.window.showWarningMessage(t('No exercise selected.'));
    return;
  }
  if (!(await ensureRoot(true))) return;

  const confirmButton = t('Reset');
  const answer = await vscode.window.showWarningMessage(
    t('Reset {0} to its original state? Your changes to the file will be lost.', name),
    confirmButton,
    t('Cancel')
  );
  if (answer !== confirmButton) return;

  const result = await run(binaryPath(), ['reset', name], { cwd: state.root });
  if (result.error && result.error.code === 'ENOENT') {
    vscode.window.showErrorMessage(t('Could not find the rustlings executable.'));
    return;
  }
  await reload();
  // the file changed on disk — reload the editor buffer if it is open
  const open = vscode.workspace.textDocuments.find(
    (document) => nameForPath(document.uri.fsPath) === name
  );
  if (open) {
    await vscode.window.showTextDocument(open, { preview: false });
    await vscode.commands.executeCommand('workbench.action.files.revert');
  }
  vscode.window.setStatusBarMessage(t('{0} has been reset.', name), 4000);
}

// ------------------------------------------------------------- diagnostics --

function publishDiagnostics(output) {
  if (!diagnostics || !state.root) return;
  diagnostics.clear();

  const exercisesRoot = path.join(state.root, store.EXERCISES_DIR);
  const byFile = new Map();
  let pending = null;

  for (const line of String(output || '').split('\n')) {
    const header = /^(error|warning)(?:\[([A-Za-z0-9_]+)\])?:\s*(.+)$/.exec(line);
    if (header) {
      pending = { severity: header[1], code: header[2], message: header[3].trim() };
      continue;
    }
    const location = /^\s*-->\s+(\S.*?):(\d+):(\d+)\s*$/.exec(line);
    if (!location || !pending) continue;

    const file = path.resolve(state.root, location[1]);
    if (pending.message && isInside(exercisesRoot, file)) {
      const lineNumber = Math.max(0, Number(location[2]) - 1);
      const column = Math.max(0, Number(location[3]) - 1);
      const severity =
        pending.severity === 'warning'
          ? vscode.DiagnosticSeverity.Warning
          : vscode.DiagnosticSeverity.Error;
      const diagnostic = new vscode.Diagnostic(
        new vscode.Range(lineNumber, column, lineNumber, column + 200),
        pending.message,
        severity
      );
      diagnostic.source = 'rustlings';
      if (pending.code) diagnostic.code = pending.code;
      if (!byFile.has(file)) byFile.set(file, []);
      byFile.get(file).push(diagnostic);
    }
    pending = null;
  }

  for (const [file, list] of byFile) diagnostics.set(vscode.Uri.file(file), list);
}

// ------------------------------------------------------------------ terminal --

function quoteIfNeeded(value) {
  return /\s/.test(value) ? `"${value}"` : value;
}

function startTerminal(args, cwd) {
  const terminal = vscode.window.createTerminal({ name: 'rustlings', cwd: cwd || state.root || undefined });
  terminal.show(true);
  terminal.sendText([binaryPath(), ...args].map(quoteIfNeeded).join(' '));
  ownTerminals.add(terminal);
  return terminal;
}

async function checkAll() {
  if (!(await ensureRoot(true))) return;
  startTerminal(['check-all'], state.root);
  vscode.window.setStatusBarMessage(t('`rustlings check-all` is running in the terminal…'), 6000);
}

async function initExercises() {
  const folder = await chooseFolderInteractively();
  if (!folder) return;
  startTerminal(['init'], folder);
  vscode.window
    .showInformationMessage(
      t('After `rustlings init` finished, run "Rustlings: Select Exercises Folder" to point me at the new folder.')
    );
}

// --------------------------------------------------------------- status bar --

function scheduleRevert(delay = 4000) {
  if (revertTimer) clearTimeout(revertTimer);
  revertTimer = setTimeout(() => {
    revertTimer = null;
    updateStatus();
  }, delay);
}

function statusBusy(name) {
  statusItem.text = `$(sync~spin) ${name}`;
  statusItem.backgroundColor = undefined;
  statusItem.color = undefined;
  statusItem.tooltip = t('Running {0}…', name);
}

function statusSuccess(name) {
  statusItem.text = `$(pass-filled) ${name}`;
  statusItem.backgroundColor = undefined;
  statusItem.color = undefined;
  statusItem.tooltip = t('{0} passed', name);
  scheduleRevert(4000);
}

function statusError(name) {
  statusItem.text = `$(error) ${name}`;
  statusItem.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
  statusItem.color = new vscode.ThemeColor('statusBarItem.errorForeground');
  statusItem.tooltip = t('{0} failed — see the Rustlings output for the compiler errors', name);
  scheduleRevert(8000);
}

function updateStatus() {
  if (!state.root) {
    statusItem.text = '$(mortar-board) Rustlings';
    statusItem.backgroundColor = undefined;
    statusItem.color = undefined;
    statusItem.tooltip = t('No rustlings exercises folder selected yet. Click to pick one.');
    statusItem.show();
    return;
  }

  const total = state.exercises.length;
  const solved = state.done.size;
  statusItem.text = `$(mortar-board) ${solved}/${total}`;
  statusItem.backgroundColor = undefined;
  statusItem.color = undefined;

  const tooltip = new vscode.MarkdownString();
  tooltip.appendMarkdown(`**Rustlings** — ${t('{0} of {1} solved', solved, total)}\n\n`);
  if (state.current) tooltip.appendMarkdown(`$(play) ${t('Current')}: \`${state.current}\`\n\n`);
  tooltip.appendMarkdown(`${t('Click for the Rustlings menu')}`);
  statusItem.tooltip = tooltip;
  statusItem.show();
}

// -------------------------------------------------------------------- menus --

async function showMenu() {
  const configured = Boolean(state.root);
  const items = [];
  if (configured) {
    items.push(
      { label: t('Run current exercise'), description: state.current || '', iconPath: new vscode.ThemeIcon('play'), command: 'rustlings.runCurrent' },
      { label: t('Next pending exercise'), iconPath: new vscode.ThemeIcon('debug-step-over'), command: 'rustlings.next' },
      { label: t('Show hint'), iconPath: new vscode.ThemeIcon('lightbulb'), command: 'rustlings.hint' },
      { label: t('Reset exercise'), iconPath: new vscode.ThemeIcon('discard'), command: 'rustlings.reset' },
      { label: t('Check all exercises'), iconPath: new vscode.ThemeIcon('checklist'), command: 'rustlings.checkAll' },
      { label: t('Refresh'), iconPath: new vscode.ThemeIcon('refresh'), command: 'rustlings.refresh' },
      { label: t('Show/hide solved exercises'), iconPath: new vscode.ThemeIcon('filter'), command: 'rustlings.toggleShowDone' }
    );
  }
  items.push(
    { label: t('Select exercises folder…'), iconPath: new vscode.ThemeIcon('folder-opened'), command: 'rustlings.selectWorkspace' },
    { label: t('Initialize exercises (rustlings init)'), iconPath: new vscode.ThemeIcon('cloud-download'), command: 'rustlings.initExercises' }
  );

  const picked = await vscode.window.showQuickPick(items, {
    title: configured ? `Rustlings — ${state.root}` : 'Rustlings',
    placeHolder: t('What do you want to do?'),
  });
  if (!picked) return;
  await vscode.commands.executeCommand(picked.command);
}

async function toggleShowDone() {
  const current = flag('showDoneExercises', true);
  await cfg().update('showDoneExercises', !current, vscode.ConfigurationTarget.Global);
  treeProvider.refresh();
  vscode.window.setStatusBarMessage(
    !current ? t('Solved exercises are shown again') : t('Solved exercises are hidden'),
    3000
  );
}

// ---------------------------------------------------------------- args glue --

function resolveExerciseArgument(arg) {
  if (!arg) return null;
  if (typeof arg === 'string') return state.byName.has(arg) ? arg : arg;
  if (arg.exercise && arg.exercise.name) return arg.exercise.name;
  if (arg.kind === 'exercise' && arg.exercise) return arg.exercise.name;
  if (arg.fsPath) return nameForPath(arg.fsPath) || path.basename(arg.fsPath, '.rs');
  if (arg.uri && arg.uri.fsPath) return nameForPath(arg.uri.fsPath) || path.basename(arg.uri.fsPath, '.rs');
  if (arg.document && arg.document.uri) return nameForPath(arg.document.uri.fsPath);
  return null;
}

// ------------------------------------------------------------------- wiring --

function activate(extensionContext) {
  context = extensionContext;

  outputChannel = vscode.window.createOutputChannel('Rustlings');
  diagnostics = vscode.languages.createDiagnosticCollection('rustlings');

  treeProvider = new ExercisesTreeProvider(state, {
    isShowDone: () => flag('showDoneExercises', true),
  });
  treeView = vscode.window.createTreeView(VIEW_ID, {
    treeDataProvider: treeProvider,
    showCollapseAll: true,
  });

  codeLensProvider = new ExerciseCodeLensProvider({
    enabled: () => flag('showCodeLens', true),
    nameForPath,
  });
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider({ scheme: 'file', pattern: '**/*.rs' }, codeLensProvider)
  );

  statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 95);
  statusItem.command = 'rustlings.showMenu';
  statusItem.name = 'Rustlings';

  hintPanel = new HintPanel();

  const register = (id, handler) =>
    context.subscriptions.push(
      vscode.commands.registerCommand(id, async (...args) => {
        try {
          return await handler(...args);
        } catch (error) {
          outputChannel.appendLine(String((error && error.stack) || error));
          vscode.window.showErrorMessage(t('Rustlings error: {0}', String((error && error.message) || error)));
          return undefined;
        }
      })
    );

  register('rustlings.runCurrent', () => runCurrent());
  register('rustlings.runExercise', (arg) => runExercise(resolveExerciseArgument(arg), { manual: true }));
  register('rustlings.runFile', (arg) => runForFile(arg));
  register('rustlings.hint', (arg) => showHintFor(resolveExerciseArgument(arg) || state.current));
  register('rustlings.reset', (arg) => resetExercise(resolveExerciseArgument(arg) || state.current));
  register('rustlings.next', () => goToNext());
  register('rustlings.refresh', () => reload());
  register('rustlings.selectWorkspace', () => selectWorkspace());
  register('rustlings.toggleShowDone', () => toggleShowDone());
  register('rustlings.checkAll', () => checkAll());
  register('rustlings.initExercises', () => initExercises());
  register('rustlings.showMenu', () => showMenu());
  register('rustlings.openExercise', (arg) => {
    const name = resolveExerciseArgument(arg);
    return name ? openExercise(name) : undefined;
  });

  context.subscriptions.push(
    vscode.workspace.onDidSaveTextDocument((document) => {
      if (!state.root || !flag('runOnSave', true)) return;
      if (!document.uri || document.uri.scheme !== 'file' || !document.fileName.endsWith('.rs')) return;
      const name = nameForPath(document.fileName);
      if (!name) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveTimer = null;
        runExercise(name, { auto: true });
      }, 250);
    })
  );

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('rustlings.workspacePath')) {
        const configured = String(cfg().get('workspacePath') || '').trim();
        if (configured && store.looksLikeRustlingsRoot(configured)) {
          state.root = configured;
        }
        reload();
        return;
      }
      if (event.affectsConfiguration('rustlings.showDoneExercises')) treeProvider.refresh();
      if (event.affectsConfiguration('rustlings.showCodeLens')) codeLensProvider.refresh();
    })
  );

  context.subscriptions.push(
    vscode.window.onDidCloseTerminal((terminal) => {
      if (!ownTerminals.has(terminal)) return;
      ownTerminals.delete(terminal);
      reload();
    })
  );

  context.subscriptions.push(diagnostics, outputChannel, treeView, statusItem, {
    dispose: () => hintPanel.dispose(),
  });

  initialize().catch((error) => {
    outputChannel.appendLine(String((error && error.stack) || error));
  });
}

async function initialize() {
  const ok = await ensureRoot(false);
  updateStatus();
  if (!ok) {
    treeView.message = t('No rustlings exercises folder selected yet. Use the menu to pick one.');
    const pick = await vscode.window.showInformationMessage(
      t('Rustlings: pick the folder that holds your exercises to get started.'),
      t('Select exercises folder')
    );
    if (pick) await selectWorkspace();
    return;
  }
  // Open the current exercise the first time around? No — stay out of the way,
  // the tree already highlights it.
  console.log(
    `[rustlings-companion] ready: ${state.root} (${state.done.size}/${state.exercises.length} solved, current: ${state.current})`
  );

  // Debug hook for scripted checks: reveal the exercise view on startup.
  if (process.env.RUSTLINGS_COMPANION_DEBUG_FOCUS) {
    try {
      await vscode.commands.executeCommand(`${VIEW_ID}.focus`);
    } catch {
      /* the focus command is only available while the view is registered */
    }
  }
}

function deactivate() {
  if (saveTimer) clearTimeout(saveTimer);
  if (revertTimer) clearTimeout(revertTimer);
}

module.exports = { activate, deactivate };
