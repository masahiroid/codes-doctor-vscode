import { REVIEW_ELEMENT_IDS } from '../reviewElements';

/** Report elements whose Markdown can be copied for an AI agent. */
export const REVIEW_TARGET_IDS: readonly string[] = Object.freeze(Object.values(REVIEW_ELEMENT_IDS));
/** The agent prompt is already an instruction, so it is copied without the generic preamble. */
export const AGENT_PROMPT_TARGET_ID = REVIEW_ELEMENT_IDS['agent-prompt'];

export function isReviewTargetId(value: unknown): value is string {
  return typeof value === 'string' && REVIEW_TARGET_IDS.includes(value);
}

declare function acquireVsCodeApi(): { postMessage(message: unknown): void };
// Placeholders inside installReviewCopy, substituted when the function is serialized into a report.
declare const REVIEW_TARGET_IDS_PLACEHOLDER: readonly string[];
declare const AGENT_PROMPT_TARGET_ID_PLACEHOLDER: string;
// Runs before Markdown rendering so copied reviews preserve the original source.
export function installReviewCopy() {
  if (document.getElementById('review-copy-installed')) return;
  const marker = document.createElement('span');
  marker.id = 'review-copy-installed';
  marker.hidden = true;
  document.body.appendChild(marker);
  const ja = document.documentElement.lang.startsWith('ja');
  const instruction = ja
    ? '以下のレポートに基づき、実際のコードを確認して改善を実装してください。まず依存抽出の正常性を確認し、再計測してください。その後、確認できた問題を優先順に修正し、既存の動作と公開インターフェースを維持してください。関連テストを実行し、変更内容・検証結果・未解決事項を報告してください。'
    : 'Based on the following report, inspect the actual code and implement improvements. First verify dependency extraction and remeasure. Then fix confirmed issues in priority order, preserving existing behavior and public interfaces. Run relevant tests and report changes, validation results, and unresolved issues.';
  const label = ja ? 'AI向けにコピー（Markdown）' : 'Copy for AI (Markdown)';
  let vscode: { postMessage(message: unknown): void } | undefined;
  if (typeof acquireVsCodeApi === 'function') vscode = acquireVsCodeApi();
  for (const id of REVIEW_TARGET_IDS_PLACEHOLDER) {
    const result = document.getElementById(id);
    const markdown = result?.getAttribute('data-md');
    if (!result || !markdown?.trim()) continue;
    // The agent prompt is already written as instructions; prefixing another instruction would duplicate them.
    const text = id === AGENT_PROMPT_TARGET_ID_PLACEHOLDER ? markdown : instruction + '\n\n' + markdown;
    const toolbar = document.createElement('div');
    toolbar.style.cssText = 'display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-bottom:8px';
    const button = document.createElement('button');
    button.type = 'button';
    button.title = label;
    button.setAttribute('aria-label', label);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    for (const [key, value] of Object.entries({ width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'aria-hidden': 'true' })) icon.setAttribute(key, value);
    for (const [tag, attributes] of [['rect', { x: '8', y: '8', width: '12', height: '12', rx: '2' }], ['path', { d: 'M16 8V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4' }]] as const) {
      const shape = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
      icon.appendChild(shape);
    }
    button.appendChild(icon);
    button.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:6px;border:1px solid var(--border,#ccc);border-radius:6px;background:transparent;color:inherit;cursor:pointer';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.style.marginLeft = '8px';
    toolbar.append(status, button);
    result.before(toolbar);
    const done = (ok: boolean) => {
      status.textContent = ok
        ? (ja ? 'コピーしました' : 'Copied')
        : (ja ? 'コピーに失敗しました。再試行してください。' : 'Copy failed. Please try again.');
    };
    if (vscode) window.addEventListener('message', (event: MessageEvent) => {
      // VS Code relays extension messages from the webview's own origin.
      if (event.origin !== window.origin) return;
      if (event.data?.type === 'reviewCopied' && event.data.id === id) done(event.data.ok);
    });
    button.addEventListener('click', async () => {
      if (vscode) {
        vscode.postMessage({ type: 'copyReview', id, text });
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        done(true);
      } catch {
        const input = document.createElement('textarea');
        input.value = text;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        try { done(document.execCommand('copy')); } catch { done(false); }
        finally { input.remove(); button.focus(); }
      }
    });
  }
}

/** installReviewCopy as standalone source, with the shared target IDs inlined. */
export function reviewCopySource(): string {
  return installReviewCopy.toString()
    .replace('REVIEW_TARGET_IDS_PLACEHOLDER', JSON.stringify(REVIEW_TARGET_IDS))
    .replace('AGENT_PROMPT_TARGET_ID_PLACEHOLDER', JSON.stringify(AGENT_PROMPT_TARGET_ID));
}

interface ScriptBlock { start: number; end: number; content: string }

/** The `<script>` elements of a report, found in one pass whatever the input looks like. */
function scriptBlocks(html: string): ScriptBlock[] {
  // ASCII only, so offsets stay the same as in the original text.
  const lower = html.replace(/[A-Z]+/g, (text) => text.toLowerCase());
  /** Index of the next tag with exactly this name (`<script-x>` is another element). */
  const tag = (open: string, from: number) => {
    let at = lower.indexOf(open, from);
    while (at >= 0 && !/[\s/>]/.test(lower.charAt(at + open.length))) at = lower.indexOf(open, at + open.length);
    return at;
  };
  const blocks: ScriptBlock[] = [];
  for (let start = tag('<script', 0); start >= 0;) {
    const opened = lower.indexOf('>', start);
    const close = opened < 0 ? -1 : tag('</script', opened + 1);
    const closed = close < 0 ? -1 : lower.indexOf('>', close);
    if (closed < 0) break;
    blocks.push({ start, end: closed + 1, content: html.slice(opened + 1, close) });
    start = tag('<script', closed + 1);
  }
  return blocks;
}

const INSTALLED_START = '(function installReviewCopy() {';
const INSTALLED_END = '\n})();';
const reviewCopyScript = `<script>(${reviewCopySource()})();</script>`;
export function injectReviewCopy(html: string) {
  // Never search/replace source-code text displayed in escaped AST previews.
  const scripts = scriptBlocks(html);
  const installed = scripts.find((script) => script.content.includes(INSTALLED_START));
  if (installed) {
    const start = html.indexOf(INSTALLED_START, installed.start);
    const end = html.indexOf(INSTALLED_END, start);
    if (end < 0 || end >= installed.end) return html;
    return html.slice(0, start) + '(' + reviewCopySource() + ')();' + html.slice(end + INSTALLED_END.length);
  }
  const renderer = scripts.find((script) => script.content.includes('// Render initial saved Markdown results'));
  const insertion = renderer?.start ?? html.toLowerCase().lastIndexOf('</body>');
  return insertion >= 0 ? html.slice(0, insertion) + reviewCopyScript + html.slice(insertion) : html;
}

