'use strict';

const vscode = require('vscode');
const { renderMarkdown, escapeHtml } = require('./markdown');

const t = (message, ...args) => vscode.l10n.t(message, ...args);

class HintPanel {
  constructor(options = {}) {
    this.options = options;
    this.panel = null;
    this.currentExercise = null;
  }

  show(exerciseName, markdownText) {
    this.currentExercise = exerciseName;
    if (!this.panel) {
      this.panel = vscode.window.createWebviewPanel(
        'rustlingsHint',
        t('Hint for {0}', exerciseName),
        { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
        { enableScripts: true, retainContextWhenHidden: true }
      );
      this.panel.onDidDispose(() => {
        this.panel = null;
        this.currentExercise = null;
      });
      this.panel.webview.onDidReceiveMessage(async (message) => {
        if (!message || !message.command) return;
        if (message.command === 'run') {
          await vscode.commands.executeCommand('rustlings.runExercise', this.currentExercise);
        } else if (message.command === 'hint') {
          await vscode.commands.executeCommand('rustlings.hint', this.currentExercise);
        } else if (message.command === 'next') {
          await vscode.commands.executeCommand('rustlings.next');
        }
      });
    }

    this.panel.title = t('Hint for {0}', exerciseName);
    this.panel.webview.html = this.html(exerciseName, markdownText);
    this.panel.reveal(undefined, true);
  }

  html(exerciseName, markdownText) {
    const nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const body = renderMarkdown(markdownText || t('No hint available for this exercise.'));
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body {
    font-family: var(--vscode-font-family);
    font-size: var(--vscode-font-size);
    color: var(--vscode-foreground);
    line-height: 1.6;
    margin: 0;
    padding: 1.2rem 1.6rem 4rem;
  }
  h3, h4, h5, h6 { color: var(--vscode-foreground); margin: 1.2rem 0 .5rem; }
  p, li { margin: .5rem 0; }
  code {
    font-family: var(--vscode-editor-font-family);
    background: var(--vscode-textCodeBlock-background);
    border-radius: 3px;
    padding: .1em .35em;
  }
  pre {
    background: var(--vscode-textCodeBlock-background);
    padding: .8rem 1rem;
    border-radius: 4px;
    overflow-x: auto;
  }
  pre code { background: none; padding: 0; }
  blockquote {
    margin: .8rem 0;
    padding: .2rem 0 .2rem .8rem;
    border-left: 3px solid var(--vscode-textBlockQuote-border);
    color: var(--vscode-textBlockQuote-foreground);
  }
  a { color: var(--vscode-textLink-foreground); }
  .badge {
    display: inline-block;
    font-size: .85em;
    color: var(--vscode-descriptionForeground);
    border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border));
    border-radius: 999px;
    padding: .1em .7em;
    margin-bottom: .8rem;
  }
  .actions {
    position: fixed;
    inset: auto 0 0 0;
    display: flex;
    gap: .5rem;
    padding: .8rem 1.6rem;
    background: var(--vscode-editorWidget-background, var(--vscode-editor-background));
    border-top: 1px solid var(--vscode-widget-border, var(--vscode-panel-border));
  }
  button {
    font-family: inherit;
    font-size: inherit;
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
    border: none;
    border-radius: 3px;
    padding: .45em 1em;
    cursor: pointer;
  }
  button.secondary {
    color: var(--vscode-button-secondaryForeground);
    background: var(--vscode-button-secondaryBackground);
  }
  button:hover { background: var(--vscode-button-hoverBackground); }
</style>
</head>
<body>
<div class="badge">💡 ${escapeHtml(t('Hint for {0}', exerciseName))}</div>
${body}
<div class="actions">
  <button data-command="run">▶ ${escapeHtml(t('Run exercise'))}</button>
  <button class="secondary" data-command="hint">↻ ${escapeHtml(t('Reload hint'))}</button>
  <button class="secondary" data-command="next">→ ${escapeHtml(t('Next pending exercise'))}</button>
</div>
<script nonce="${nonce}">
  const vscodeApi = acquireVsCodeApi();
  document.querySelectorAll('button[data-command]').forEach((button) => {
    button.addEventListener('click', () => vscodeApi.postMessage({ command: button.dataset.command }));
  });
</script>
</body>
</html>`;
  }

  dispose() {
    if (this.panel) {
      this.panel.dispose();
      this.panel = null;
    }
  }
}

module.exports = { HintPanel };
