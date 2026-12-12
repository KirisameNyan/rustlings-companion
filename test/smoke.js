'use strict';

/**
 * End-to-end smoke test without VS Code: loads the real extension against the
 * mock `vscode` module and a throwaway copy of the rustlings exercises.
 *
 *   node test/smoke.js [path-to-rustlings-binary]
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');

const mock = require('./mock-vscode');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'vscode') return mock;
  return originalLoad.call(this, request, parent, isMain);
};

const extension = require('../extension.js');

const results = [];
function check(name, condition, detail) {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail && !condition ? `  → ${detail}` : ''}`);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function findRustlingsBinary(explicit) {
  if (explicit) return explicit;
  const cargoBin = path.join(os.homedir(), '.cargo', 'bin', 'rustlings');
  if (fs.existsSync(cargoBin)) return cargoBin;
  return 'rustlings';
}

function prepareWorkspace() {
  const source = fs.existsSync(path.join(os.homedir(), 'rustlings', 'exercises'))
    ? path.join(os.homedir(), 'rustlings')
    : null;
  if (!source) throw new Error('no ~/rustlings to copy from');

  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'rustlings-companion-smoke.'));
  fs.cpSync(path.join(source, 'exercises'), path.join(target, 'exercises'), { recursive: true });
  for (const file of ['Cargo.toml', 'Cargo.lock']) {
    const from = path.join(source, file);
    if (fs.existsSync(from)) fs.copyFileSync(from, path.join(target, file));
  }
  return target;
}

function makeContext() {
  const globalState = new Map();
  return {
    subscriptions: [],
    extensionUri: mock.Uri.file(__dirname),
    globalState: {
      get: (key) => globalState.get(key),
      update: (key, value) => {
        globalState.set(key, value);
        return Promise.resolve();
      },
    },
    workspaceState: {
      get: () => undefined,
      update: () => Promise.resolve(),
    },
  };
}

async function main() {
  const binary = findRustlingsBinary(process.argv[2]);
  const root = prepareWorkspace();
  console.log(`workspace: ${root}`);
  console.log(`binary:    ${binary}\n`);

  mock.__setConfig('rustlings.binaryPath', binary);
  mock.__setConfig('rustlings.workspacePath', root);

  const context = makeContext();
  extension.activate(context);
  await wait(600);

  const view = mock.__state.treeViews[0];
  check('tree view created', Boolean(view && view.id === 'rustlings.exercises'), JSON.stringify(view && view.id));
  const output = mock.__state.outputChannels[0];

  const provider = view && view.options && view.options.treeDataProvider;
  const sections = provider ? provider.getChildren(undefined) : [];
  check('sections discovered', sections.length > 20, `got ${sections.length}`);

  const firstSectionItem = sections.length ? provider.getTreeItem(sections[0]) : null;
  check(
    'section item has progress description',
    firstSectionItem && /\d+\/\d+/.test(String(firstSectionItem.description)),
    firstSectionItem && String(firstSectionItem.description)
  );

  const exercisesInFirst = sections.length ? provider.getChildren(sections[0]) : [];
  check('exercises listed per section', exercisesInFirst.length >= 2, `got ${exercisesInFirst.length}`);

  const exerciseItem = exercisesInFirst.length ? provider.getTreeItem(exercisesInFirst[0]) : null;
  check(
    'current exercise is marked as current',
    exerciseItem && String(exerciseItem.description || '').length > 0,
    exerciseItem && String(exerciseItem.description)
  );

  // --- code lens -----------------------------------------------------------------
  const lensProvider = mock.__state.codeLensProviders[0] && mock.__state.codeLensProviders[0].provider;
  const documentPath = path.join(root, 'exercises', '00_intro', 'intro1.rs');
  const lenses = lensProvider
    ? lensProvider.provideCodeLenses({
        uri: mock.Uri.file(documentPath),
        lineCount: 30,
        lineAt: () => ({ text: 'fn main() {' }),
      })
    : [];
  check('code lenses for exercise file', lenses.length === 3, `got ${lenses.length}`);
  const lensIds = lenses.map((lens) => lens.command && lens.command.command).join(',');
  check('code lens commands wired', lensIds.includes('rustlings.runExercise'), lensIds);

  // --- run an exercise ------------------------------------------------------------
  await mock.commands.executeCommand('rustlings.runExercise', 'intro1');
  await wait(200);
  const stateFile = fs.readFileSync(path.join(root, '.rustlings-state.txt'), 'utf8');
  check('solved exercise persisted by rustlings', stateFile.includes('intro1'), JSON.stringify(stateFile));

  const treeText = JSON.stringify(provider.getChildren(undefined).map((sec) => provider.getTreeItem(sec).description));
  check('progress reflected in tree', treeText.includes('1/2'), treeText);

  // --- failing exercise produces diagnostics --------------------------------------
  const broken = path.join(root, 'exercises', '00_intro', 'intro2.rs');
  const original = fs.readFileSync(broken, 'utf8');
  fs.writeFileSync(broken, 'fn main() { let x = ; }\n');
  await mock.commands.executeCommand('rustlings.runExercise', 'intro2');
  await wait(200);
  const diagnosticFiles = [...mock.__state.diagnostics.keys()];
  check(
    'compiler errors become diagnostics',
    diagnosticFiles.some((file) => file.endsWith('intro2.rs')),
    JSON.stringify(diagnosticFiles)
  );
  fs.writeFileSync(broken, original);

  // --- save to run ---------------------------------------------------------------
  output.clear();
  const saveListener = mock.__state.saveListeners[0];
  saveListener({ uri: mock.Uri.file(documentPath), fileName: documentPath });
  await wait(1200);
  check('run on save triggers a run', output.text.includes('rustlings run intro1'), output.text.slice(0, 120));

  // --- hint panel ----------------------------------------------------------------
  await mock.commands.executeCommand('rustlings.hint', 'intro2');
  await wait(600);
  const panel = mock.__state.webviewPanel;
  const html = panel ? panel.webview.html : '';
  check('hint panel rendered', html.includes('intro2') && html.length > 500, `html length ${html.length}`);
  check('hint text present', /print macro/i.test(html), html.slice(0, 200));

  // --- reset ---------------------------------------------------------------------
  mock.__queueAnswer('Reset');
  await mock.commands.executeCommand('rustlings.reset', 'intro1');
  await wait(200);
  const afterReset = fs.readFileSync(path.join(root, '.rustlings-state.txt'), 'utf8');
  const parsedAfterReset = require('../lib/state.js').parseStateText(afterReset);
  check(
    'reset removes exercise from solved list',
    !parsedAfterReset.done.has('intro1'),
    JSON.stringify(`pointer=${parsedAfterReset.pointer} done=${[...parsedAfterReset.done]}`)
  );

  const failed = results.filter((result) => !result.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
