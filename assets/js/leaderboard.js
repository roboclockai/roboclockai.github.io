// leaderboard.html: the full board. Paper rows come from data/content.js; verified community
// submissions are fetched from the leaderboard repository and merged in.
(() => {
  'use strict';
  const data = window.ROBOCLOCK_DATA;
  if (!data) return;
  const SUBMISSIONS_URL = 'https://raw.githubusercontent.com/roboclockai/leaderboard/main/data/leaderboard.jsonl';
  const ISSUES_URL = 'https://github.com/roboclockai/leaderboard/issues/';
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };
  const groups = [['A', 'A · Window'], ['B', 'B · Reactive'], ['C', 'C · Throughput'], ['Overall', 'Overall']];
  const metrics = [['ps', 'PS'], ['psr', 'PSR'], ['ltsr', 'LTSR']];
  const state = { comparison: 'all', sort: 'Overall.ltsr', search: '' };
  const number = (value) => (typeof value === 'number' && isFinite(value) ? value : null);
  const httpUrl = (value) => (typeof value === 'string' && /^https?:\/\//i.test(value) ? value : null);

  // One shape for both sources.
  const paperRows = data.leaderboard.rows.map((row) => ({
    id: row.id, model: row.model, family: row.family, comparison: row.comparison, source: 'paper',
    detail: row.fineTuned ? 'Fine-tuned' : row.condition === 'released' ? 'Released checkpoint'
      : row.family === 'Agent framework' ? 'Qwen3.8-27B backbone' : 'Tool-augmented EEF',
    scores: row.scores,
  }));
  function submissionRow(entry) {
    if (!entry || entry.verified !== true || typeof entry.method !== 'string' || !entry.scores) return null;
    const scores = {};
    for (const [group] of groups) {
      const block = entry.scores[group] || {};
      scores[group] = { ps: number(block.ps), psr: number(block.psr), ltsr: number(block.ltsr) };
    }
    return {
      id: String(entry.id), model: entry.method.slice(0, 80), family: String(entry.family || 'Other').slice(0, 40),
      comparison: String(entry.group || 'other'), source: 'submission', detail: String(entry.condition || '').slice(0, 100),
      organisation: String(entry.organisation || '').slice(0, 80), url: httpUrl(entry.url),
      think: number(entry.realtime && entry.realtime.think_ms && entry.realtime.think_ms.p50),
      rate: number(entry.realtime && entry.realtime.decisions_per_s),
      seeds: number(entry.seeds), issue: Number.isInteger(entry.issue) ? entry.issue : null, date: String(entry.date || ''),
      scores,
    };
  }
  let rowsAll = paperRows;

  // Header: one column group per category.
  const head = $('#board-head');
  const top = el('tr'), sub = el('tr', 'lb-sub');
  [['Rank'], ['Model / framework']].forEach(([label]) => { const th = el('th', null, label); th.scope = 'col'; th.rowSpan = 2; top.append(th); });
  groups.forEach(([group, label]) => {
    const th = el('th', 'lb-group lb-group-' + group.toLowerCase(), label); th.scope = 'colgroup'; th.colSpan = metrics.length; top.append(th);
    metrics.forEach(([metric, name]) => {
      const cell = el('th', metric === 'ps' ? 'ps-cell' : null); cell.scope = 'col'; cell.dataset.scoreHeading = group + '.' + metric;
      const button = el('button', null, name); button.dataset.sort = group + '.' + metric;
      button.addEventListener('click', () => { state.sort = button.dataset.sort; render(); });
      cell.append(button); sub.append(cell);
    });
  });
  head.append(top, sub);

  const valueOf = (row, key) => { const [group, metric] = key.split('.'); return row.scores[group][metric]; };
  function render() {
    const query = state.search.trim().toLowerCase();
    const rows = rowsAll.filter((row) =>
      (state.comparison === 'all' || (state.comparison === 'community' ? row.source === 'submission' : row.comparison === state.comparison)) &&
      (!query || [row.model, row.family, row.detail, row.organisation || ''].join(' ').toLowerCase().includes(query)));
    rows.sort((a, b) => (valueOf(b, state.sort) ?? -1) - (valueOf(a, state.sort) ?? -1) || a.model.localeCompare(b.model));
    const best = {};
    groups.forEach(([group]) => metrics.forEach(([metric]) => {
      const values = rows.map((row) => row.scores[group][metric]).filter((value) => value != null);
      best[group + '.' + metric] = values.length ? Math.max(...values) : null;
    }));
    const body = $('#board-body'); body.replaceChildren();
    let rank = 0, previous = null;
    rows.forEach((row, index) => {
      const value = valueOf(row, state.sort);
      if (value !== previous || index === 0) rank = index + 1;
      previous = value;
      const tr = el('tr'); if (row.source === 'submission') tr.classList.add('submission-row');
      tr.append(el('td', 'rank-cell', value == null ? '—' : String(rank)));
      const model = el('th', 'leaderboard-model'); model.scope = 'row';
      const name = el('strong');
      if (row.url) { const link = el('a', null, row.model); link.href = row.url; link.rel = 'noopener nofollow'; name.append(link); }
      else name.textContent = row.model;
      model.append(name, el('span', 'family-tag', row.family));
      if (row.source === 'submission') {
        const tag = el('a', 'source-tag verified-tag', 'Verified' + (row.seeds ? ' · ' + row.seeds + ' seeds' : ''));
        if (row.issue != null) { tag.href = ISSUES_URL + row.issue; tag.rel = 'noopener'; tag.title = 'Open the submission'; }
        model.append(tag);
        const line = [row.organisation, row.detail].filter(Boolean).join(' · ');
        if (line) model.append(el('span', 'submission-detail', line));
        if (row.think != null) {
          const timing = el('span', 'submission-detail timing-detail', 'Thinks ' + Math.round(row.think) + ' ms per decision' +
            (row.rate != null ? ' · ' + row.rate.toFixed(1) + ' decisions/s' : ''));
          timing.title = 'Median model think time per query and queries per second of simulation time, from the submitted episodes';
          model.append(timing);
        }
      } else {
        model.append(el('span', 'source-tag', 'Paper'));
        if (row.detail) model.append(el('span', 'submission-detail', row.detail));
      }
      tr.append(model);
      groups.forEach(([group]) => metrics.forEach(([metric], i) => {
        const key = group + '.' + metric, score = row.scores[group][metric];
        const cell = el('td', 'score-cell', score == null ? (metric === 'ps' ? '' : '—') : score.toFixed(1));
        if (metric === 'ps') cell.classList.add('ps-cell');
        if (i === 0) cell.classList.add('group-start');
        if (group === 'Overall') cell.classList.add('overall-cell');
        if (score != null && score > 0 && score === best[key]) cell.classList.add('best-score');
        if (key === state.sort) cell.classList.add('selected-score');
        tr.append(cell);
      }));
      body.append(tr);
    });
    const noPs = rows.length > 0 && rows.every((row) => row.scores.Overall.ps == null);
    $('#board').classList.toggle('hide-ps', noPs);
    $$('#board th.lb-group').forEach((th) => { th.colSpan = noPs ? metrics.length - 1 : metrics.length; });
    if (noPs && state.sort.endsWith('.ps')) { state.sort = 'Overall.ltsr'; return render(); }
    $('#board-count').textContent = rows.length + (rows.length === 1 ? ' entry' : ' entries');
    $('#board-empty').hidden = rows.length !== 0;
    $$('[data-comparison]').forEach((button) => { const active = button.dataset.comparison === state.comparison; button.classList.toggle('active', active); button.setAttribute('aria-pressed', String(active)); });
    $$('[data-score-heading]').forEach((th) => { if (th.dataset.scoreHeading === state.sort) th.setAttribute('aria-sort', 'descending'); else th.removeAttribute('aria-sort'); });
    $$('[data-sort]').forEach((button) => button.classList.toggle('active', button.dataset.sort === state.sort));
  }
  $$('[data-comparison]').forEach((button) => button.addEventListener('click', () => { state.comparison = button.dataset.comparison; render(); }));
  $('#board-search').addEventListener('input', (event) => { state.search = event.target.value; render(); });
  render();

  const status = $('#board-status');
  fetch(SUBMISSIONS_URL, { cache: 'no-cache' })
    .then((response) => { if (!response.ok) throw new Error(response.status); return response.text(); })
    .then((text) => {
      const submissions = text.split('\n').filter((line) => line.trim()).map((line) => {
        try { return submissionRow(JSON.parse(line)); } catch (error) { return null; }
      }).filter(Boolean);
      rowsAll = paperRows.concat(submissions);
      status.textContent = paperRows.length + ' configurations from the paper · ' + submissions.length +
        (submissions.length === 1 ? ' verified submission' : ' verified submissions');
      render();
    })
    .catch(() => { status.textContent = paperRows.length + ' configurations from the paper · community submissions could not be loaded'; });
})();
