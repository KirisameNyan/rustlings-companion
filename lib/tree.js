'use strict';

const vscode = require('vscode');

const t = (message, ...args) => vscode.l10n.t(message, ...args);

const GREEN = () => new vscode.ThemeColor('charts.green');
const BLUE = () => new vscode.ThemeColor('charts.blue');
const DIM = () => new vscode.ThemeColor('disabledForeground');

class ExercisesTreeProvider {
  constructor(state, options = {}) {
    this.state = state;
    this.options = options;
    this._onDidChangeTreeData = new vscode.EventEmitter();
    this.onDidChangeTreeData = this._onDidChangeTreeData.event;
  }

  refresh() {
    this._onDidChangeTreeData.fire();
  }

  isShowDone() {
    return typeof this.options.isShowDone === 'function' ? this.options.isShowDone() : true;
  }

  visibleExercises(section) {
    if (this.isShowDone()) return section.exercises;
    const state = this.state;
    return section.exercises.filter((exercise) => !state.done.has(exercise.name) || exercise.name === state.current);
  }

  getChildren(element) {
    const state = this.state;
    if (!state.root) return [];
    if (!element) {
      const roots = [];
      for (const section of state.sections) {
        const exercises = this.visibleExercises(section);
        if (!exercises.length) continue;
        roots.push({ kind: 'section', section, exercises });
      }
      return roots;
    }
    if (element.kind === 'section') {
      return element.exercises.map((exercise) => ({ kind: 'exercise', exercise }));
    }
    return [];
  }

  getTreeItem(element) {
    const state = this.state;
    if (element.kind === 'section') {
      const all = element.section.exercises;
      const solved = all.filter((exercise) => state.done.has(exercise.name)).length;
      const containsCurrent = all.some((exercise) => exercise.name === state.current);
      const item = new vscode.TreeItem(
        element.section.label,
        containsCurrent ? vscode.TreeItemCollapsibleState.Expanded : vscode.TreeItemCollapsibleState.Collapsed
      );
      item.id = `section:${element.section.key}`;
      item.description = `${solved}/${all.length}`;
      item.contextValue = 'section';
      item.tooltip = `${element.section.label} — ${solved}/${all.length}`;
      item.iconPath =
        solved === all.length
          ? new vscode.ThemeIcon('pass-filled', GREEN())
          : new vscode.ThemeIcon('folder', DIM());
      return item;
    }

    const exercise = element.exercise;
    const solved = state.done.has(exercise.name);
    const current = state.current === exercise.name;
    const item = new vscode.TreeItem(exercise.name, vscode.TreeItemCollapsibleState.None);
    item.id = `exercise:${exercise.relFile}`;
    item.contextValue = 'exercise';
    item.command = {
      command: 'rustlings.openExercise',
      title: t('Open exercise'),
      arguments: [{ kind: 'exercise', exercise }],
    };

    if (solved) {
      item.description = t('solved');
      item.iconPath = new vscode.ThemeIcon('pass-filled', GREEN());
    } else if (current) {
      item.description = t('current');
      item.iconPath = new vscode.ThemeIcon('play', BLUE());
    } else {
      item.iconPath = new vscode.ThemeIcon('circle-outline', DIM());
    }

    const tooltip = new vscode.MarkdownString();
    tooltip.appendMarkdown(`\`${exercise.relFile}\``);
    if (current) tooltip.appendMarkdown(`\n\n$(play) ${t('current exercise')}`);
    if (solved) tooltip.appendMarkdown(`\n\n$(pass-filled) ${t('solved')}`);
    item.tooltip = tooltip;
    return item;
  }
}

module.exports = { ExercisesTreeProvider };
