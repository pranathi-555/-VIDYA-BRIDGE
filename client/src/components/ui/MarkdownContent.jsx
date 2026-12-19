import { Fragment } from 'react';

const SAFE_URL_RE = /^(?:https?:\/\/|mailto:)/i;
const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/;
const HR_RE = /^\s{0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const FENCE_OPEN_RE = /^\s*```([a-zA-Z0-9_-]*)\s*$/;
const FENCE_CLOSE_RE = /^\s*```\s*$/;
const BLOCKQUOTE_RE = /^\s{0,3}>\s?(.*)$/;
const UL_ITEM_RE = /^(\s*)[-*+•]\s+(.*)$/;
const OL_ITEM_RE = /^(\s*)(\d+)[.)]\s+(.*)$/;

function isSafeUrl(url) {
  return SAFE_URL_RE.test(String(url || '').trim());
}

function getIndentWidth(rawSpaces) {
  return rawSpaces.replace(/\t/g, '  ').length;
}

function isAsciiWordChar(ch) {
  return Boolean(ch && /[A-Za-z0-9_]/.test(ch));
}

function isBlockBoundary(line) {
  return (
    !line.trim() ||
    HEADING_RE.test(line) ||
    HR_RE.test(line) ||
    FENCE_OPEN_RE.test(line) ||
    BLOCKQUOTE_RE.test(line) ||
    UL_ITEM_RE.test(line) ||
    OL_ITEM_RE.test(line)
  );
}

/**
 * Find the matching closing delimiter for * or _ emphasis without crossing
 * whitespace-padded boundaries (prevents false positives in `2 * 3` or `foo_bar`).
 */
function findDelimitedEnd(text, startIdx, delimiter, checkWordBoundaries = false) {
  const len = delimiter.length;
  let idx = startIdx + len;

  if (idx >= text.length) return -1;
  if (len === 1 && /\s/.test(text[idx])) return -1;

  while (idx <= text.length - len) {
    if (text.startsWith(delimiter, idx)) {
      const prevChar = text[idx - 1];
      const nextChar = text[idx + len];

      // Avoid matching `**` when looking for single `*` closing delimiter
      if (len === 1 && (prevChar === delimiter || nextChar === delimiter)) {
        idx += 1;
        continue;
      }

      if (len === 1 && /\s/.test(prevChar)) {
        idx += 1;
        continue;
      }

      if (checkWordBoundaries && isAsciiWordChar(nextChar)) {
        idx += 1;
        continue;
      }

      if (idx > startIdx + len) {
        return idx;
      }
    }
    idx += 1;
  }

  return -1;
}

/**
 * Safely parse inline Markdown tokens (inline code, links, PDF citations,
 * bold, italic) directly into React elements without HTML injection.
 */
function parseInline(text, keyPrefix = 'in') {
  if (!text) return null;

  const nodes = [];
  let buffer = '';
  let cursor = 0;
  let tokenIndex = 0;

  const flushBuffer = () => {
    if (buffer) {
      nodes.push(buffer);
      buffer = '';
    }
  };

  while (cursor < text.length) {
    const ch = text[cursor];

    // 1. Inline code: `code`
    if (ch === '`') {
      const closeIdx = text.indexOf('`', cursor + 1);
      if (closeIdx > cursor + 1) {
        flushBuffer();
        nodes.push(
          <code key={`${keyPrefix}-code-${tokenIndex++}`} className="md-inline-code">
            {text.slice(cursor + 1, closeIdx)}
          </code>
        );
        cursor = closeIdx + 1;
        continue;
      }
    }

    // 2. Markdown link [label](url) or inline PDF citation [Page N]
    if (ch === '[') {
      const closeBracket = text.indexOf(']', cursor + 1);
      if (closeBracket > cursor + 1) {
        const innerLabel = text.slice(cursor + 1, closeBracket);

        if (text[closeBracket + 1] === '(') {
          const closeParen = text.indexOf(')', closeBracket + 2);
          if (closeParen > closeBracket + 2) {
            const rawUrl = text.slice(closeBracket + 2, closeParen).trim();
            if (isSafeUrl(rawUrl)) {
              flushBuffer();
              nodes.push(
                <a
                  key={`${keyPrefix}-link-${tokenIndex++}`}
                  href={rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="md-link"
                >
                  {parseInline(innerLabel, `${keyPrefix}-lt-${tokenIndex}`)}
                </a>
              );
              cursor = closeParen + 1;
              continue;
            }
          }
        }

        if (/^Pages?\s+\d+(?:\s*[-–,]\s*(?:Pages?\s*)?\d+)*$/i.test(innerLabel.trim())) {
          flushBuffer();
          nodes.push(
            <span key={`${keyPrefix}-cit-${tokenIndex++}`} className="md-citation">
              [{innerLabel.trim()}]
            </span>
          );
          cursor = closeBracket + 1;
          continue;
        }
      }
    }

    // 3. Emphasis / Strong: ***, **, *, ___, __, _
    if (ch === '*' || ch === '_') {
      const prevChar = cursor > 0 ? text[cursor - 1] : '';
      const checkBoundary = ch === '_';
      const atLeftBoundary = !checkBoundary || !isAsciiWordChar(prevChar);

      if (atLeftBoundary) {
        const triple = ch.repeat(3);
        const double = ch.repeat(2);

        if (text.startsWith(triple, cursor)) {
          const endIdx = findDelimitedEnd(text, cursor, triple, checkBoundary);
          if (endIdx !== -1) {
            flushBuffer();
            const inner = text.slice(cursor + 3, endIdx);
            const k = tokenIndex++;
            nodes.push(
              <strong key={`${keyPrefix}-bi-${k}`}>
                <em>{parseInline(inner, `${keyPrefix}-bi-in-${k}`)}</em>
              </strong>
            );
            cursor = endIdx + 3;
            continue;
          }
        }

        if (text.startsWith(double, cursor)) {
          const endIdx = findDelimitedEnd(text, cursor, double, checkBoundary);
          if (endIdx !== -1) {
            flushBuffer();
            const inner = text.slice(cursor + 2, endIdx);
            const k = tokenIndex++;
            nodes.push(
              <strong key={`${keyPrefix}-b-${k}`}>
                {parseInline(inner, `${keyPrefix}-b-in-${k}`)}
              </strong>
            );
            cursor = endIdx + 2;
            continue;
          }
        }

        const endIdx = findDelimitedEnd(text, cursor, ch, checkBoundary);
        if (endIdx !== -1) {
          flushBuffer();
          const inner = text.slice(cursor + 1, endIdx);
          const k = tokenIndex++;
          nodes.push(
            <em key={`${keyPrefix}-i-${k}`}>
              {parseInline(inner, `${keyPrefix}-i-in-${k}`)}
            </em>
          );
          cursor = endIdx + 1;
          continue;
        }
      }
    }

    buffer += ch;
    cursor += 1;
  }

  flushBuffer();
  return nodes;
}

function renderLinesWithBreaks(lines, keyPrefix) {
  return lines.map((line, idx) => (
    <Fragment key={`${keyPrefix}-ln-${idx}`}>
      {idx > 0 ? <br /> : null}
      {parseInline(line, `${keyPrefix}-ln-${idx}`)}
    </Fragment>
  ));
}

function matchListLine(line) {
  const ulMatch = line.match(UL_ITEM_RE);
  if (ulMatch) {
    return {
      type: 'ul',
      indent: getIndentWidth(ulMatch[1]),
      text: ulMatch[2],
      start: 1,
    };
  }
  const olMatch = line.match(OL_ITEM_RE);
  if (olMatch) {
    return {
      type: 'ol',
      indent: getIndentWidth(olMatch[1]),
      text: olMatch[3],
      start: Number.parseInt(olMatch[2], 10) || 1,
    };
  }
  return null;
}

function parseListBlock(lines, startIndex, baseIndent, listType, keyPrefix) {
  const items = [];
  let i = startIndex;
  const startNumber =
    listType === 'ol' ? matchListLine(lines[startIndex])?.start || 1 : 1;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      // Allow a single blank line only if the list resumes cleanly at >= baseIndent
      let peek = i + 1;
      while (peek < lines.length && !lines[peek].trim()) {
        peek += 1;
      }
      const nextMatch = peek < lines.length ? matchListLine(lines[peek]) : null;
      if (nextMatch && nextMatch.indent >= baseIndent && nextMatch.type === listType) {
        i = peek;
        continue;
      }
      break;
    }

    if (HR_RE.test(line)) {
      break;
    }

    const matched = matchListLine(line);
    if (!matched) {
      // Indented continuation text belonging to the previous list item
      if (items.length > 0 && !isBlockBoundary(line) && getIndentWidth(line.match(/^(\s*)/)?.[1] || '') > baseIndent) {
        items[items.length - 1].lines.push(line.trim());
        i += 1;
        continue;
      }
      break;
    }

    if (matched.indent < baseIndent) {
      break;
    }

    if (matched.indent > baseIndent) {
      if (items.length === 0) {
        // Treat unexpected initial extra indent as item of current list
        items.push({ lines: [matched.text], nested: [] });
        i += 1;
        continue;
      }
      const nestedResult = parseListBlock(
        lines,
        i,
        matched.indent,
        matched.type,
        `${keyPrefix}-sub-${items.length}`
      );
      items[items.length - 1].nested.push(nestedResult.element);
      i = nestedResult.nextIndex;
      continue;
    }

    if (matched.type !== listType) {
      break;
    }

    items.push({ lines: [matched.text], nested: [] });
    i += 1;
  }

  const ListTag = listType === 'ol' ? 'ol' : 'ul';
  const listProps =
    listType === 'ol' && startNumber !== 1 ? { start: startNumber } : {};

  const element = (
    <ListTag key={keyPrefix} className={`md-list md-list-${listType}`} {...listProps}>
      {items.map((item, idx) => (
        <li key={`${keyPrefix}-item-${idx}`}>
          {renderLinesWithBreaks(item.lines, `${keyPrefix}-item-${idx}`)}
          {item.nested}
        </li>
      ))}
    </ListTag>
  );

  return { element, nextIndex: i };
}

function parseBlocks(rawText, keyPrefix = 'md', baseHeadingLevel = 2) {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const blocks = [];
  const headingStack = [];
  const safeBaseLevel = Math.min(Math.max(baseHeadingLevel, 2), 6);
  let i = 0;
  let blockIndex = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // 1. Fenced code block ```...```
    const fenceMatch = line.match(FENCE_OPEN_RE);
    if (fenceMatch) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !FENCE_CLOSE_RE.test(lines[i])) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <pre key={`${keyPrefix}-pre-${blockIndex++}`} className="md-code-block">
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 2. Headings (# .. ###### normalized sequentially below page h1)
    const headingMatch = line.match(HEADING_RE);
    if (headingMatch) {
      const rawDepth = headingMatch[1].length;
      while (
        headingStack.length > 0 &&
        headingStack[headingStack.length - 1].raw >= rawDepth
      ) {
        headingStack.pop();
      }
      const level =
        headingStack.length === 0
          ? safeBaseLevel
          : Math.min(headingStack[headingStack.length - 1].html + 1, 6);
      headingStack.push({ raw: rawDepth, html: level });

      const HeadingTag = `h${level}`;
      const k = blockIndex++;
      blocks.push(
        <HeadingTag
          key={`${keyPrefix}-h-${k}`}
          className={`md-heading md-heading-h${level}`}
        >
          {parseInline(headingMatch[2], `${keyPrefix}-h-${k}`)}
        </HeadingTag>
      );
      i += 1;
      continue;
    }

    // 3. Horizontal rule
    if (HR_RE.test(line)) {
      blocks.push(<hr key={`${keyPrefix}-hr-${blockIndex++}`} className="md-hr" />);
      i += 1;
      continue;
    }

    // 4. Blockquote
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines = [];
      while (i < lines.length && BLOCKQUOTE_RE.test(lines[i])) {
        quoteLines.push(lines[i].match(BLOCKQUOTE_RE)[1]);
        i += 1;
      }
      const k = blockIndex++;
      const quoteBase =
        headingStack.length > 0
          ? Math.min(headingStack[headingStack.length - 1].html + 1, 6)
          : safeBaseLevel;
      blocks.push(
        <blockquote key={`${keyPrefix}-bq-${k}`} className="md-blockquote">
          {parseBlocks(quoteLines.join('\n'), `${keyPrefix}-bq-${k}`, quoteBase)}
        </blockquote>
      );
      continue;
    }

    // 5. Ordered / unordered lists
    const listMatch = matchListLine(line);
    if (listMatch) {
      const k = blockIndex++;
      const listResult = parseListBlock(
        lines,
        i,
        listMatch.indent,
        listMatch.type,
        `${keyPrefix}-list-${k}`
      );
      blocks.push(listResult.element);
      i = listResult.nextIndex;
      continue;
    }

    // 6. Paragraph
    const paragraphLines = [line.trim()];
    i += 1;
    while (i < lines.length && !isBlockBoundary(lines[i])) {
      paragraphLines.push(lines[i].trim());
      i += 1;
    }
    const k = blockIndex++;
    blocks.push(
      <p key={`${keyPrefix}-p-${k}`} className="md-paragraph">
        {renderLinesWithBreaks(paragraphLines, `${keyPrefix}-p-${k}`)}
      </p>
    );
  }

  return blocks;
}

/**
 * Renders assistant Markdown safely into semantic React elements without
 * dangerouslySetInnerHTML or third-party HTML parsers.
 */
export function MarkdownContent({
  text,
  className = '',
  baseHeadingLevel = 2,
}) {
  const renderedBlocks = parseBlocks(text, 'md', baseHeadingLevel);
  const classes = className ? `markdown-content ${className}` : 'markdown-content';

  if (renderedBlocks.length === 0) {
    return null;
  }

  return <div className={classes}>{renderedBlocks}</div>;
}
