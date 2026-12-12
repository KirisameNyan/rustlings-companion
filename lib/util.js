'use strict';

// Strips ANSI escape sequences (SGR colours, OSC 8 hyperlinks, cursor moves...).
// Same expression the `strip-ansi` package uses, kept dependency-free.
const ANSI_PATTERN = [
  '[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:[a-zA-Z\\d]*(?:;[-a-zA-Z\\d\\/#&.:=?%@~_]*)*)?\\u0007)',
  '(?:(?:\\d{1,4}(?:;\\d{0,4})*)?[\\dA-PR-TZcf-ntqry=><~]))',
].join('|');

const ANSI_RE = new RegExp(ANSI_PATTERN, 'g');

function stripAnsi(text) {
  return String(text == null ? '' : text).replace(ANSI_RE, '');
}

/** Locale independent, digit aware comparison: `functions2` < `functions10`. */
function naturalCompare(a, b) {
  return String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
}

function isInside(parent, child) {
  const rel = require('path').relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !require('path').isAbsolute(rel);
}

function firstLine(text, max = 120) {
  const line = String(text || '').split('\n')[0].trim();
  return line.length > max ? line.slice(0, max - 1) + '…' : line;
}

module.exports = { stripAnsi, naturalCompare, isInside, firstLine };
