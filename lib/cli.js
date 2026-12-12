'use strict';

const { spawn } = require('child_process');
const { stripAnsi } = require('./util');

/**
 * Runs the rustlings CLI and resolves with the merged, ANSI-free output.
 * stdin is ignored on purpose: rustlings must never start its TUI from here.
 */
function run(binary, args, options = {}) {
  const cwd = options.cwd || process.cwd();
  const env = Object.assign({}, process.env, options.env || {});

  return new Promise((resolve) => {
    let output = '';
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(Object.assign({ code: -1, output }, result));
    };

    let child;
    try {
      child = spawn(binary, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      finish({ error });
      return;
    }

    const onData = (chunk) => {
      const text = stripAnsi(chunk.toString('utf8'));
      output += text;
      if (typeof options.onOutput === 'function') {
        try {
          options.onOutput(text);
        } catch {
          /* an output callback must never break a run */
        }
      }
    };

    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (error) => finish({ error }));
    child.on('close', (code) => finish({ code: code == null ? -1 : code }));

    if (typeof options.onChild === 'function') options.onChild(child);
  });
}

module.exports = { run };
