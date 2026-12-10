// Agent "thinking process" block: a one-line header (current step, collapsed by default) that expands into a
// step timeline. States: run → done | paused (user stopped, with a retry button) | failed.
import {addTip} from './tooltip.js';

// Backend tool name → [bold title, step type]. Unknown step names are shown as sent and typed by keyword.
const TOOLS = {
  list_query_platforms: ['Figuring out what data to pull', 'collecting'],
  fetch_query_list: ['Figuring out what data to pull', 'collecting'],
  fetch_query_schema: ['Figuring out what data to pull', 'collecting'],
  fetch_query_materials: ['Figuring out what data to pull', 'collecting'],
  execute_query: ['Pulling your data', 'collecting'],
  query_sov: ['Checking your share-of-voice', 'analysis'],
  list_sov_material: ['Checking your share-of-voice', 'analysis'],
  run_python: ['Analysing data with Python', 'analysis'],
  load_skill: ['Loading domain skill', 'reasoning'],
  read_csv_sample: ['Inspecting earlier result', 'collecting'],
  delegate_to_subagent: ['Delegating to specialist', 'reasoning'],
  ask_user_question: ['Asking for clarification', 'clarifying'],
  compose_summary: ['Composing answer', 'generating'],
  get_time: ['Working on your request', 'understanding'],
  file_read: ['Working on your request', 'understanding'],
  glob: ['Working on your request', 'understanding'],
  structured_output: ['Working on your request', 'understanding']
};
// Line-drawing loading icons (designer's ICONloading set) shown while a step runs: type → [draw in reverse, path data].
const ANIM = {"understanding": [false, ["M15 7.5C15 10.0529 13.4057 12.2334 11.1583 13.1001H9H6.84169C4.59435 12.2334 3 10.0529 3 7.5C3 4.18627 5.68627 1.5 9 1.5C12.3137 1.5 15 4.18627 15 7.5Z", "M11.1585 13.1001L10.9038 16.1562C10.8876 16.3505 10.7251 16.5 10.5301 16.5H7.47018C7.27515 16.5 7.11266 16.3505 7.0965 16.1562L6.8418 13.1001", "M6.75 6.375V8.625L9 7.5L11.25 8.625V6.375"]], "collecting": [false, ["M8.27158 2.95814L2.70736 5.43059C2.62791 5.46589 2.62825 5.57878 2.70792 5.6136L8.27802 8.04808C8.57349 8.17723 8.90852 8.18201 9.20756 8.06136L15.272 5.6147C15.3552 5.58114 15.3556 5.46348 15.2726 5.42944L9.21424 2.94452C8.91132 2.82027 8.57078 2.82519 8.27158 2.95814Z", "M3.25 8.75L2.85559 9.14441C2.80526 9.19474 2.82213 9.28006 2.88784 9.30743L8.30631 11.5651C8.59111 11.6838 8.91066 11.6882 9.19862 11.5775L15.0384 9.33139C15.1195 9.30019 15.125 9.18748 15.0472 9.14861L14.25 8.75", "M3.25 12.25L2.85559 12.6444C2.80526 12.6947 2.82213 12.7801 2.88784 12.8074L8.30631 15.0651C8.59111 15.1838 8.91066 15.1882 9.19862 15.0775L15.0384 12.8314C15.1195 12.8002 15.125 12.6875 15.0472 12.6486L14.25 12.25"]], "analysis": [false, ["M2.5 3.5V13.3C2.5 13.9627 3.03726 14.5 3.7 14.5H15.5", "M7.87085 5.62915L5.35147 8.14853C5.12643 8.37357 5 8.6788 5 8.99706V11.4C5 11.7314 5.26863 12 5.6 12H13.9C14.2314 12 14.5 11.7314 14.5 11.4V8.99706C14.5 8.6788 14.3736 8.37357 14.1485 8.14853L12.6414 6.64142C12.5633 6.56332 12.4367 6.56332 12.3586 6.64142L11.3874 7.61256C11.168 7.83199 10.8174 7.84785 10.579 7.64919L8.1406 5.61717C8.06113 5.55095 7.944 5.556 7.87085 5.62915Z"]], "clarifying": [true, ["M9.5 5L11.5 7M6.71988 12.2801L13.3686 5.63137C13.9935 5.00653 13.9935 3.99347 13.3686 3.36863L13.1314 3.13137C12.5065 2.50653 11.4935 2.50653 10.8686 3.13137L4.21988 9.78012C4.07567 9.92433 3.9706 10.1029 3.91458 10.299L3.0989 13.1539C3.05579 13.3047 3.19528 13.4442 3.34615 13.4011L6.20101 12.5854C6.3971 12.5294 6.57567 12.4243 6.71988 12.2801Z", "M10 12.5H15.2", "M3.19922 15.5H15.1992"]], "generating": [true, ["M13.7246 2.25H4.27461C3.90182 2.25 3.59961 2.55221 3.59961 2.925V15.075C3.59961 15.4478 3.90182 15.75 4.27461 15.75H13.7246C14.0974 15.75 14.3996 15.4478 14.3996 15.075V2.925C14.3996 2.55221 14.0974 2.25 13.7246 2.25Z", "M6.63672 11.0249H11.3617", "M6.63672 13.05H8.99922", "M11.0246 5.2876L8.32461 7.9876L6.97461 6.6376"]], "reasoning": [true, ["M9.00001 12.7532V4.69711M9.00001 12.7532C9.00001 11.1353 10.2536 9.8237 11.8 9.8237M9.00001 12.7532C9.00001 11.1353 7.7464 9.8237 6.2 9.8237M9.00001 12.7532C9.00001 13.4856 9.0955 13.7567 9.35001 14.2179C10.0266 15.4439 11.525 15.864 12.6968 15.1562C13.7713 14.5071 14.1981 13.135 13.7399 11.9664C15.028 11.7031 16 10.516 16 9.09133C16 7.47342 14.7464 6.16185 13.2 6.16185L13.2 4.69711C13.2 3.48368 12.2598 2.5 11.1 2.5C9.94021 2.5 9.00001 3.48368 9.00001 4.69711M9.00001 12.7532C9.00001 13.4856 8.90452 13.7567 8.65001 14.2179C7.97346 15.4439 6.47506 15.864 5.30325 15.1562C4.22872 14.5071 3.80192 13.135 4.26008 11.9664C2.97205 11.7031 2.00002 10.516 2.00002 9.09133C2.00002 7.47342 3.25363 6.16185 4.80002 6.16185L4.80001 4.69711C4.80001 3.48368 5.74021 2.5 6.90001 2.5C8.05981 2.5 9.00001 3.48368 9.00001 4.69711"]]};
const INTRO_MS = 1500;
const FIRST = 'Preparing analysis…';
// Shown in the header (never in the step list) when one step runs longer than 12 s; rotates every 8 s.
const BUFFER = ['Still working on your request…', 'Waiting for Agent response…'];
const BUFFER_AFTER = 12000, BUFFER_EVERY = 8000;

function typeOf(label, index) {
  if (/clarif|ask_user/i.test(label)) return 'clarifying';
  if (/compos|summar|answer|final|generat|writ|build|report/i.test(label)) return 'generating';
  if (/analy|compar|sov|share|python|trend|delegat|insight|calculat|review/i.test(label)) return 'analysis';
  if (/query|data|fetch|pull|load|read|collect|gather|inspect|look|search/i.test(label)) return 'collecting';
  if (/understand|request|question|intent|plan/i.test(label)) return 'understanding';
  return index ? 'analysis' : 'understanding';
}
const isPlain = text => /^(done|completed?|finished|ok)\.?$/i.test(text.trim());
const SVG = 'http://www.w3.org/2000/svg';
function loadingIcon(type) {
  const [reverse, paths] = ANIM[type] || ANIM.analysis, svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 18 18'); svg.setAttribute('class', 'think-anim'); svg.setAttribute('aria-hidden', 'true');
  for (const d of paths) { const path = document.createElementNS(SVG, 'path'); path.setAttribute('d', d); if (reverse) path.setAttribute('class', 'reverse'); svg.append(path); }
  return svg;
}
// Dash length for the draw/erase animation; needs the icon to be in the document.
function measure(svg) { for (const path of svg.children) { const L = path.getTotalLength() || 100; path.style.setProperty('--L', L + 'px'); path.style.strokeDasharray = String(L); } }
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

export function thinking({onRetry}) {
  const root = el('section', 'think'), head = el('button', 'think-head'), title = el('span', 'think-title', FIRST), chev = el('i', 'think-chev');
  const body = el('div', 'think-body'), list = el('div', 'think-list'), dots = el('span', 'think-dots'), retry = el('button', 'think-retry');
  head.type = 'button'; retry.type = 'button'; retry.hidden = true; retry.setAttribute('aria-label', 'Retry question');
  chev.setAttribute('aria-hidden', 'true'); dots.setAttribute('aria-hidden', 'true'); dots.append(el('i'), el('i'), el('i'));
  head.append(title, chev); body.append(list, dots); root.append(head, body, retry);
  addTip(retry, () => ['Retry question', 'Put the question in the message box for review before sending.']);
  let state = 'run', open = false, last = null, count = 0, lastEvent = Date.now(), end = null;
  let timer = 0;
  const tick = () => {
    if (!root.isConnected) { clearInterval(timer); timer = 0; return; } if (state !== 'run') return;
    const waited = Date.now() - lastEvent;
    if (waited >= BUFFER_AFTER) title.textContent = BUFFER[Math.floor((waited - BUFFER_AFTER) / BUFFER_EVERY) % BUFFER.length];
  };
  const startTimer = () => { if (!timer) timer = setInterval(tick, 500); };
  startTimer();
  // Show only the "•••" for the first 1.5 s, then reveal the thinking header and steps.
  root.dataset.intro = 'true'; const introTimer=setTimeout(() => { delete root.dataset.intro; }, INTRO_MS);
  function paint() {
    root.dataset.state = state; root.dataset.open = String(open); root.dataset.steps = String(count);
    head.setAttribute('aria-expanded', String(open)); head.disabled = state !== 'run' && !count;
  }
  head.onclick = () => { open = !open; paint(); };
  retry.onclick = () => onRetry?.();
  function step(label, status, content) {
    const [name, type] = TOOLS[label] || [label, typeOf(label, count)];
    if (state !== 'run') { state = 'run'; end?.remove(); end = null; retry.hidden = true; startTimer(); }
    if (!last || last.name !== name) {
      const row = el('div', 'think-step'), icon = el('i', 'think-icon'), main = el('div', 'think-main'), strong = el('strong', null, name), detail = el('div', 'think-detail');
      row.dataset.type = type; icon.setAttribute('aria-hidden', 'true'); const svg = loadingIcon(type); icon.append(svg); main.append(strong, detail); row.append(icon, main); list.append(row); measure(svg);
      last = {name, row, detail, text: ''}; count++;
    }
    if (content && !isPlain(content)) {
      // Streaming updates resend the growing text; a different text starts a new paragraph.
      const p = last.detail.lastElementChild;
      if (p && content.startsWith(last.text)) p.textContent = content; else last.detail.append(el('p', null, content));
      last.text = content;
    }
    last.row.dataset.status = status === 'finish' ? 'done' : status === 'fail' ? 'fail' : 'run';
    title.textContent = name; lastEvent = Date.now(); paint();
  }
  function settle(next, label) {
    if (state === 'done' && next !== 'done') { if (next === 'paused') retry.hidden = false; return; }
    state = next; open = false; clearInterval(timer); timer = 0; title.textContent = label;
    if (next === 'done' && count && !end) { end = el('div', 'think-step think-end'); end.dataset.type = 'done'; const main = el('div', 'think-main'); main.append(el('strong', null, 'Thinking Completed')); end.append(el('i', 'think-icon'), main); list.append(end); }
    retry.hidden = next !== 'paused'; paint();
  }
  paint();
  return {
    root, step,
    get count() { return count; },
    complete: () => settle('done', 'Thinking Completed'),
    pause: () => settle('paused', 'Thinking Paused'),
    fail: () => settle('failed', 'Task failed'),
    wait: () => settle('waiting', 'Waiting for your input'),
    dispose: () => { clearInterval(timer); timer=0; clearTimeout(introTimer); }
  };
}
