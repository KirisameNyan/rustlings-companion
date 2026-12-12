'use strict';

function escapeHtml(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function inline(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  html = html.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  return html;
}

/**
 * Small Markdown subset renderer (fences, headings, lists, quotes, inline code,
 * bold/italic, links). Hints are short texts, so this is plenty and stays
 * dependency free.
 */
function renderMarkdown(source) {
  const lines = String(source || '').replace(/\r\n/g, '\n').trim().split('\n');
  const out = [];
  let paragraph = [];
  let listTag = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    out.push(`<p>${inline(paragraph.join(' '))}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (!listTag) return;
    out.push(`</${listTag}>`);
    listTag = null;
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];

    if (/^\s*```/.test(line)) {
      flushParagraph();
      closeList();
      const language = line.replace(/^\s*```/, '').trim();
      index++;
      const code = [];
      while (index < lines.length && !/^\s*```/.test(lines[index])) {
        code.push(lines[index]);
        index++;
      }
      index++;
      out.push(
        `<pre><code data-lang="${escapeHtml(language)}">${escapeHtml(code.join('\n'))}</code></pre>`
      );
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      closeList();
      index++;
      continue;
    }

    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      flushParagraph();
      closeList();
      const level = Math.min(6, heading[1].length + 2);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      index++;
      continue;
    }

    const listItem = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (listItem) {
      flushParagraph();
      const tag = /\d/.test(listItem[1]) ? 'ol' : 'ul';
      if (listTag !== tag) {
        closeList();
        out.push(`<${tag}>`);
        listTag = tag;
      }
      out.push(`<li>${inline(listItem[2])}</li>`);
      index++;
      continue;
    }

    const quote = /^\s*>\s?(.*)$/.exec(line);
    if (quote) {
      flushParagraph();
      closeList();
      out.push(`<blockquote>${inline(quote[1])}</blockquote>`);
      index++;
      continue;
    }

    paragraph.push(line.trim());
    index++;
  }

  flushParagraph();
  closeList();
  return out.join('\n');
}

module.exports = { renderMarkdown, escapeHtml };
