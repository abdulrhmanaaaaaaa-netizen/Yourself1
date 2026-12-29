/* Haidar Hub — UI logic (part 1: shell, repos, files, editor) */
(function () {
  'use strict';

  var LS = { token: 'haidarhub.token', theme: 'haidarhub.theme', lastRepo: 'haidarhub.lastRepo' };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    token: '', user: null, scopes: '',
    repos: [], repo: null, branches: [], branch: '',
    path: '', entries: [], tree: null,
    staging: [], stagingRoot: '', skipped: [],
    editing: null, preview: null, renaming: null,
    commitPage: 1, commits: [],
    starred: null, issues: [], issue: null
  };

  var ICON = {
    dir: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1Z"/></svg>',
    file: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2 1.75C2 .784 2.784 0 3.75 0h6.586c.464 0 .909.184 1.237.513l2.914 2.914c.329.328.513.773.513 1.237v9.586A1.75 1.75 0 0 1 13.25 16h-9.5A1.75 1.75 0 0 1 2 14.25Zm1.75-.25a.25.25 0 0 0-.25.25v12.5c0 .138.112.25.25.25h9.5a.25.25 0 0 0 .25-.25V6h-2.75A1.75 1.75 0 0 1 9 4.25V1.5Z"/></svg>',
    rename: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11.013 1.427a1.75 1.75 0 0 1 2.474 0l1.086 1.086a1.75 1.75 0 0 1 0 2.474l-8.61 8.61c-.21.21-.47.364-.756.445l-3.251.93a.75.75 0 0 1-.927-.928l.929-3.25c.081-.286.235-.547.445-.758Z"/></svg>',
    download: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2.75 14A1.75 1.75 0 0 1 1 12.25v-2.5a.75.75 0 0 1 1.5 0v2.5c0 .138.112.25.25.25h10.5a.25.25 0 0 0 .25-.25v-2.5a.75.75 0 0 1 1.5 0v2.5A1.75 1.75 0 0 1 13.25 14Z"/><path d="M7.25 7.689V2a.75.75 0 0 1 1.5 0v5.689l1.97-1.969a.749.749 0 1 1 1.06 1.06l-3.25 3.25a.749.749 0 0 1-1.06 0L4.22 6.78a.749.749 0 1 1 1.06-1.06Z"/></svg>',
    unzip: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3.75 0A1.75 1.75 0 0 0 2 1.75v12.5c0 .966.784 1.75 1.75 1.75h8.5A1.75 1.75 0 0 0 14 14.25V1.75A1.75 1.75 0 0 0 12.25 0Zm0 1.5h4v2h-2v2h2v2h-2v2h2v2h-4Zm5.5 10v-2h1.5v2Zm0-4v-2h1.5v2Zm0-4v-2h1.5v2Z"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.748 1.748 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15Z"/></svg>'
  };

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtSize(n) {
    if (!n && n !== 0) return '';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function fmtDate(iso) {
    if (!iso) return '';
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(iso));
  }

  function relTime(iso) {
    if (!iso) return '';
    var diff = (Date.now() - new Date(iso).getTime()) / 1000;
    var rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
    if (Math.abs(diff) < 60) return 'just now';
    if (Math.abs(diff) < 3600) return rtf.format(-Math.round(diff / 60), 'minute');
    if (Math.abs(diff) < 86400) return rtf.format(-Math.round(diff / 3600), 'hour');
    if (Math.abs(diff) < 2592000) return rtf.format(-Math.round(diff / 86400), 'day');
    return fmtDate(iso);
  }

  function toast(msg, kind, ms, action) {
    var el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    var text = document.createElement('span');
    text.className = 'toast-text';
    text.textContent = msg;
    el.appendChild(text);
    if (action && action.label) {
      var b = document.createElement('button');
      b.className = 'btn btn-sm toast-action';
      b.type = 'button';
      b.textContent = action.label;
      b.addEventListener('click', function () {
        el.remove();
        try { action.run(); } catch (err) { fail(err, 'toast'); }
      });
      el.appendChild(b);
      ms = ms || 9000;
    }
    $('#toasts').appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .3s';
      el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 320);
    }, ms || (kind === 'err' ? 8000 : 4500));
  }

  function dismissToast(el) {
    if (!el || !el.parentNode) return;
    el.style.transition = 'opacity .2s';
    el.style.opacity = '0';
    setTimeout(function () { el.remove(); }, 220);
  }

  function skeletonRows(n) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<div class="file-row is-skeleton"><span class="skeleton sk-icon"></span>' +
        '<span class="skeleton sk-name" style="width:' + (30 + (i * 13) % 40) + '%"></span>' +
        '<span class="skeleton sk-size"></span></div>';
    }
    return out;
  }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (!btn.disabled) btn.dataset.label = btn.textContent;
      btn.disabled = true;
      btn.textContent = label || 'Working…';
    } else {
      btn.disabled = false;
      if (btn.dataset.label) btn.textContent = btn.dataset.label;
    }
  }

  function fail(err, where) {
    var msg = err && err.message ? err.message : 'Something went wrong.';
    if (err && err.status === 401) { signOut(true); toast(msg, 'err'); return; }
    toast(msg, 'err');
    if (where) console.warn('[Haidar Hub]', where, err);
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }

  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (!ok) throw new Error('Copying is blocked by the browser. Select the text and copy it manually.');
    return true;
  }

  function downloadBytes(bytes, filename) {
    var blob = new Blob([bytes], { type: 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function updateRate() {
    var r = GH.rate();
    var el = $('#rateBadge');
    if (!r || !state.user) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = r.remaining + ' / ' + r.limit;
    el.title = 'GitHub API requests left in this hour';
    el.style.color = r.remaining < 200 ? 'var(--danger-fg)' : '';
    if (typeof renderBanner === 'function') renderBanner();
  }

  function repoFull() { return state.repo ? state.repo.full_name : ''; }

  function joinPath() {
    var parts = Array.prototype.slice.call(arguments).filter(Boolean);
    return parts.join('/').replace(/\/{2,}/g, '/').replace(/^\/|\/$/g, '');
  }

  /* ---------------- theme ---------------- */

  var THEMES = ['system', 'light', 'dark'];

  function applyTheme(mode) {
    var resolved = mode;
    if (mode === 'system') {
      resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    document.documentElement.setAttribute('data-theme', resolved);
    document.querySelector('meta[name="theme-color"]').setAttribute('content', resolved === 'dark' ? '#0d1117' : '#ffffff');
    var label = $('#themeLabel');
    if (label) label.textContent = mode.charAt(0).toUpperCase() + mode.slice(1);
    var btn = $('#themeBtn');
    if (btn) btn.title = 'Theme: ' + mode;
    try { localStorage.setItem(LS.theme, mode); } catch (e) {}
  }

  function currentTheme() {
    try { return localStorage.getItem(LS.theme) || 'system'; } catch (e) { return 'system'; }
  }

  function cycleTheme() {
    var next = THEMES[(THEMES.indexOf(currentTheme()) + 1) % THEMES.length];
    applyTheme(next);
  }

  /* ---------------- session ---------------- */

  function showLogin(message) {
    $('#appView').hidden = true;
    $('#loginView').hidden = false;
    $('#userChip').hidden = true;
    $('#rateBadge').hidden = true;
    if (message) {
      var el = $('#loginErr');
      el.textContent = message;
      el.hidden = false;
    }
  }

  function showApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    $('#userChip').hidden = false;
    $('#loginName').textContent = '@' + (state.user.login || '');
    if (state.user.avatar_url) $('#avatar').src = state.user.avatar_url;
    updateRate();
  }

  async function signIn(token) {
    state.token = token;
    GH.setToken(token);
    var res = await GH.getUser();
    state.user = res.user;
    state.scopes = res.scopes;
    try {
      sessionStorage.setItem(LS.token, token);
      if ($('#rememberMe').checked) localStorage.setItem(LS.token, token);
    } catch (e) {}
    $('#loginErr').hidden = true;
    showApp();
    await loadRepos();
    showRepos();
  }

  function signOut(fromError) {
    state.token = '';
    state.user = null;
    state.repos = [];
    state.repo = null;
    state.branches = [];
    state.entries = [];
    state.tree = null;
    state.staging = [];
    state.starred = null;
    state.issues = [];
    state.issue = null;
    $('#banner').hidden = true;
    try { localStorage.removeItem(LS.token); sessionStorage.removeItem(LS.token); } catch (e) {}
    GH.setToken('');
    $('#tokenInput').value = '';
    $('#repoList').innerHTML = '';
    showLogin(fromError ? 'Your session ended. Paste the token again to continue.' : '');
    if (!fromError) toast('Signed out. The token was removed from this browser.');
  }

  /* ---------------- repositories ---------------- */

  async function loadRepos() {
    $('#reposSummary').textContent = 'Loading repositories…';
    try {
      state.repos = await GH.listRepos();
      updateRate();
      renderRepos();
      $('#reposSummary').textContent = state.repos.length
        ? state.repos.length + ' repositories, most recently updated first'
        : 'No repositories yet.';
    } catch (err) {
      $('#reposSummary').textContent = 'Could not load repositories.';
      fail(err, 'loadRepos');
    }
  }

  function renderRepos() {
    var q = ($('#repoFilter').value || '').trim().toLowerCase();
    var list = state.repos.filter(function (r) {
      return !q || (r.full_name + ' ' + (r.description || '')).toLowerCase().indexOf(q) !== -1;
    });
    if (!list.length) {
      $('#repoList').innerHTML = '<div class="empty-state">' + LOGO_SVG +
        (state.repos.length ? 'No repository matches that filter.' : 'No repositories yet. Create one to get started.') + '</div>';
      return;
    }
    $('#repoList').innerHTML = list.map(function (r) {
      return '<div class="repo-item" data-repo="' + esc(r.full_name) + '">' +
        '<div class="repo-item-main">' +
          '<div class="repo-item-name"><a href="#" data-open>' + esc(r.name) + '</a>' +
            '<span class="Label">' + (r.private ? 'Private' : 'Public') + '</span></div>' +
          '<div class="repo-item-desc">' + esc(r.description || 'No description') + '</div>' +
          '<div class="repo-item-meta">' +
            '<span>Updated ' + esc(relTime(r.updated_at)) + '</span>' +
            '<span>Default branch: <span class="mono">' + esc(r.default_branch || 'main') + '</span></span>' +
            (r.language ? '<span>' + esc(r.language) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="repo-item-actions">' +
          '<button class="btn btn-sm" data-open>Open</button>' +
          '<a class="btn btn-sm" href="' + esc(r.html_url) + '" target="_blank" rel="noopener noreferrer">GitHub ↗</a>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function showRepos() {
    $('#reposView').hidden = false;
    $('#repoView').hidden = true;
    renderRepos();
  }

  async function openRepo(full) {
    var repo = state.repos.filter(function (r) { return r.full_name === full; })[0];
    if (!repo) return;
    state.repo = repo;
    state.branch = repo.default_branch || 'main';
    state.path = '';
    state.entries = [];
    state.tree = null;
    state.commitPage = 1;
    state.commits = [];
    state.issues = [];
    state.issue = null;
    state.starred = null;
    $('#issueDetail').hidden = true;
    $('#issueListBox').hidden = false;
    try { localStorage.setItem(LS.lastRepo, full); } catch (e) {}

    $('#reposView').hidden = true;
    $('#repoView').hidden = false;
    renderRepoHead();
    switchTab('code');
    await loadBranches();
    await loadFiles();
    loadStar();
    renderBanner();
  }

  function renderRepoHead() {
    var r = state.repo;
    $('#repoOwner').textContent = r.owner ? r.owner.login : r.full_name.split('/')[0];
    $('#repoTitle').textContent = r.name;
    $('#repoVis').textContent = r.private ? 'Private' : 'Public';
    $('#repoDesc').textContent = r.description || '';
    $('#repoGithubLink').href = r.html_url;
    $('#branchName').textContent = state.branch;
    renderStar();
    $('#repoStats').innerHTML =
      '<span>' + esc(r.default_branch || 'main') + ' is the default branch</span>' +
      '<span>Updated ' + esc(relTime(r.updated_at)) + '</span>' +
      (r.size ? '<span>' + fmtSize(r.size * 1024) + '</span>' : '');
  }

  function switchTab(name) {
    $$('.UnderlineNav-item').forEach(function (b) {
      b.classList.toggle('is-selected', b.dataset.tab === name);
    });
    ['code', 'upload', 'issues', 'commits', 'search'].forEach(function (t) {
      var el = $('#tab-' + t);
      if (el) el.hidden = t !== name;
    });
    if (name === 'commits') loadCommits(true);
    if (name === 'issues') { $('#issueDetail').hidden = true; $('#issueListBox').hidden = false; loadIssues(); }
    if (name === 'upload') renderStaging();
  }

  /* ---------------- branches ---------------- */

  async function loadBranches() {
    try {
      var list = await GH.listBranches(repoFull());
      state.branches = list;
      renderBranchMenu();
      if (!state.branches.some(function (b) { return b.name === state.branch; }) && state.branches.length) {
        state.branch = state.branches[0].name;
      }
      $('#branchName').textContent = state.branch;
    } catch (err) {
      if (err.status !== 404 && err.status !== 409) fail(err, 'loadBranches');
      state.branches = [];
      renderBranchMenu();
    }
  }

  function renderBranchMenu() {
    var box = $('#branchList');
    if (!state.branches.length) {
      box.innerHTML = '<div class="menu-title">No branches yet (empty repository)</div>';
      return;
    }
    box.innerHTML = state.branches.map(function (b) {
      return '<button class="menu-item' + (b.name === state.branch ? ' is-current' : '') + '" data-branch="' + esc(b.name) + '">' +
        '<span class="mono">' + esc(b.name) + '</span>' +
        (b.name === state.branch ? ' ✓' : '') + '</button>';
    }).join('');
  }

  async function switchBranch(name) {
    state.branch = name;
    state.path = '';
    $('#branchName').textContent = name;
    renderBranchMenu();
    closeMenus();
    await loadFiles();
    if (!$('#tab-commits').hidden) loadCommits(true);
    toast('Switched to ' + name);
  }

  /* ---------------- files ---------------- */

  async function loadFiles() {
    var table = $('#fileTable');
    if (!state.repo) return;
    table.innerHTML = skeletonRows(6);
    renderCrumbs();
    try {
      var entries = await GH.listContents(repoFull(), state.path, state.branch);
      entries.sort(function (a, b) {
        if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      state.entries = entries;
      updateRate();
      renderFiles();
    } catch (err) {
      table.innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
      fail(err, 'loadFiles');
    }
  }

  function renderCrumbs() {
    var parts = state.path ? state.path.split('/') : [];
    var html = parts.length
      ? '<button data-path="">' + esc(state.repo ? state.repo.name : 'root') + '</button>'
      : '<span class="current">' + esc(state.repo ? state.repo.name : 'root') + '</span>';
    var acc = '';
    parts.forEach(function (seg, i) {
      acc = acc ? acc + '/' + seg : seg;
      var last = i === parts.length - 1;
      html += '<span class="sep">/</span>' + (last
        ? '<span class="current">' + esc(seg) + '</span>'
        : '<button data-path="' + esc(acc) + '">' + esc(seg) + '</button>');
    });
    $('#crumbs').innerHTML = html;
    $$('#crumbs button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.path = b.dataset.path;
        loadFiles();
      });
    });
  }

  function renderFiles() {
    var q = ($('#pathFilter').value || '').trim().toLowerCase();
    var list = state.entries.filter(function (e) { return !q || e.name.toLowerCase().indexOf(q) !== -1; });
    var table = $('#fileTable');
    if (!list.length) {
      var emptyRepo = !state.entries.length && !state.path && !state.branches.length;
      table.innerHTML = '<div class="empty-state">' + LOGO_SVG +
        (state.entries.length ? 'Nothing matches that filter.'
          : emptyRepo ? 'This repository has no commits yet. Create the first file to start it.'
          : 'This folder is empty. Use “Add file” to create one.') +
        (emptyRepo ? '<div class="mt-2"><button class="btn btn-sm btn-primary" id="emptyNewFile">Create a file</button></div>' : '') +
        '</div>';
      if (emptyRepo) {
        var b = $('#emptyNewFile');
        if (b) b.addEventListener('click', function () { openNewFile(); });
      }
      return;
    }
    updateSelection(true);
    showReadme();
    table.innerHTML = list.map(function (e, i) {
      var isDir = e.type === 'dir';
      return '<div class="file-row' + (isDir ? ' dir' : '') + '" data-i="' + i + '" data-path="' + esc(e.path) + '" data-type="' + esc(e.type) + '">' +
        '<input type="checkbox" class="pick" aria-label="Select ' + esc(e.name) + '">' +
        '<span class="icon">' + (isDir ? ICON.dir : ICON.file) + '</span>' +
        '<span class="name">' + esc(e.name) + '</span>' +
        '<span class="size">' + (isDir ? '' : fmtSize(e.size)) + '</span>' +
        '<span class="row-actions">' +
          (/\.zip$/i.test(e.name) ? '<button class="icon-btn" data-act="extract" title="Extract here">' + ICON.unzip + '</button>' : '') +
          '<button class="icon-btn" data-act="rename" title="Rename or move">' + ICON.rename + '</button>' +
          '<button class="icon-btn" data-act="download" title="Download">' + ICON.download + '</button>' +
          '<button class="icon-btn" data-act="delete" title="Delete">' + ICON.trash + '</button>' +
        '</span>' +
      '</div>';
    }).join('');

    $$('.file-row', table).forEach(function (row) {
      row.addEventListener('click', function (ev) {
        if (ev.target.classList.contains('pick')) return updateSelection();
        var act = ev.target.closest('[data-act]');
        var path = row.dataset.path;
        if (act) {
          ev.stopPropagation();
          if (act.dataset.act === 'rename') return askRename(path, row.dataset.type === 'dir', row);
          if (act.dataset.act === 'download') return downloadPath(path);
          if (act.dataset.act === 'delete') return askDelete(path, row.dataset.type === 'dir');
          if (act.dataset.act === 'extract') return extractZip(path, act);
          return;
        }
        if (row.dataset.type === 'dir') {
          state.path = path;
          loadFiles();
        } else {
          openPath(path);
        }
      });
    });
  }

  /* ---------------- open / preview / edit ---------------- */

  var IMAGE_EXT = /\.(png|jpe?g|gif|webp|ico|bmp|avif|svg)$/i;
  var PDF_EXT = /\.pdf$/i;

  function openPath(path) {
    if (IMAGE_EXT.test(path) || PDF_EXT.test(path)) return openPreview(path);
    return openEditor(path);
  }

  async function openPreview(path) {
    var dlg = $('#previewDialog');
    $('#pvTitle').textContent = path;
    $('#pvMeta').textContent = 'Loading…';
    $('#pvBody').innerHTML = '';
    $('#pvEdit').hidden = true;
    $('#pvDownload').onclick = function () { downloadPath(path); };
    dlg.showModal();
    try {
      var bytes = await GH.getRawFile(repoFull(), path, state.branch);
      updateRate();
      var mime = PDF_EXT.test(path) ? 'application/pdf' : guessMime(path);
      var blob = new Blob([bytes], { type: mime });
      var url = URL.createObjectURL(blob);
      if (PDF_EXT.test(path)) {
        $('#pvBody').innerHTML = '<iframe src="' + url + '" title="PDF preview"></iframe>';
      } else {
        $('#pvBody').innerHTML = '<img alt="' + esc(path) + '" src="' + url + '">';
      }
      $('#pvMeta').textContent = fmtSize(bytes.length) + ' · ' + mime;
      if (!PDF_EXT.test(path) && !/\.svg$/i.test(path)) {
        $('#pvEdit').hidden = false;
        $('#pvEdit').onclick = function () { dlg.close(); openEditor(path); };
      }
      dlg.addEventListener('close', function handler() {
        URL.revokeObjectURL(url);
        dlg.removeEventListener('close', handler);
      });
    } catch (err) {
      $('#pvMeta').textContent = 'Could not load this file.';
      $('#pvBody').innerHTML = '<p class="color-fg-danger">' + esc(err.message) + '</p>';
    }
  }

  function guessMime(path) {
    var ext = String(path).split('.').pop().toLowerCase();
    var map = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp', avif: 'image/avif' };
    return map[ext] || 'application/octet-stream';
  }

  var ed = null;

  async function openEditor(path, isNew) {
    var dlg = $('#editorDialog');
    state.editing = { path: path, sha: null, isNew: !!isNew };
    $('#edPath').textContent = path || 'New file';
    $('#edMeta').textContent = 'Loading…';
    $('#edErr').hidden = true;
    $('#edFootLeft').textContent = '';
    $('#edMsg').value = isNew ? 'Create ' + path : 'Update ' + path;
    $('#edSave').disabled = true;
    if (!ed) {
      ed = Editor.mount({
        gutter: $('#edGutter'), code: $('#edCode'), highlight: $('#edHighlight'), textarea: $('#edText')
      });
    }
    ed.setText('', path);
    dlg.showModal();

    if (isNew) {
      $('#edMeta').textContent = state.branch;
      $('#edSave').disabled = false;
      $('#edFootLeft').textContent = 'New file';
      ed.setReadOnly(false);
      ed.focus();
      return;
    }

    try {
      var f = await GH.getFile(repoFull(), path, state.branch);
      updateRate();
      var bytes = f.bytes;
      if (!bytes && f.size <= 5 * 1024 * 1024) bytes = await GH.getRawFile(repoFull(), path, state.branch);
      if (!bytes) {
        $('#edMeta').textContent = fmtSize(f.size);
        $('#edFootLeft').textContent = 'This file is too large to edit here (' + fmtSize(f.size) + '). Download it instead.';
        ed.setReadOnly(true);
        return;
      }
      var text = null;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { text = null; }
      if (text === null || text.indexOf('\u0000') !== -1) {
        dlg.close();
        toast('That file is binary, opening a preview instead.', 'warn');
        return openPreview(path);
      }
      state.editing.sha = f.sha;
      ed.setText(text, path);
      ed.setReadOnly(false);
      $('#edMeta').textContent = fmtSize(f.size) + ' · ' + Editor.languageFor(path);
      $('#edFootLeft').textContent = 'sha ' + f.sha.slice(0, 7);
      $('#edSave').disabled = false;
    } catch (err) {
      $('#edMeta').textContent = 'Could not open the file.';
      $('#edErr').textContent = err.message;
      $('#edErr').hidden = false;
      ed.setReadOnly(true);
    }
  }

  async function saveEditor() {
    if (!state.editing || state.saving) return;
    var path = state.editing.path;
    if (!path) {
      var typed = window.prompt('File path', state.path ? state.path + '/file.txt' : 'file.txt');
      if (!typed) return;
      path = typed.replace(/^\/+/, '');
      state.editing.path = path;
      $('#edPath').textContent = path;
    }
    var btn = $('#edSave');
    state.saving = true;
    $('#edErr').hidden = true;
    busy(btn, true, 'Committing…');
    try {
      var bytes = new TextEncoder().encode(ed.getText());
      var res = await GH.putFile(repoFull(), {
        path: path,
        bytes: bytes,
        sha: state.editing.sha || undefined,
        message: $('#edMsg').value.trim() || ('Update ' + path),
        branch: state.branch
      });
      updateRate();
      state.editing.isNew = false;
      state.editing.sha = res.content && res.content.sha;
      $('#editorDialog').close();
      toast('Committed ' + path);
      loadFiles();
      if (!$('#tab-commits').hidden) loadCommits(true);
    } catch (err) {
      $('#edErr').textContent = err.message;
      $('#edErr').hidden = false;
    } finally {
      state.saving = false;
      busy(btn, false);
    }
  }

  async function copyPath(path) {
    try {
      var bytes = await GH.getRawFile(repoFull(), path, state.branch);
      var text = new TextDecoder('utf-8').decode(bytes);
      await copyText(text);
      toast('Copied the whole file to the clipboard.');
    } catch (err) {
      fail(err, 'copyPath');
    }
  }

  async function downloadPath(path) {
    try {
      toast('Downloading ' + path + '…');
      var bytes = await GH.getRawFile(repoFull(), path, state.branch);
      downloadBytes(bytes, String(path).split('/').pop());
    } catch (err) {
      fail(err, 'downloadPath');
    }
  }

  /* ---------------- menus ---------------- */

  var dragDepth = 0;

  function showDropOverlay(on) {
    var ov = $('#dropOverlay');
    if (!ov) return;
    ov.hidden = !on;
    if (on) {
      var sub = $('#dropSub');
      if (sub) sub.textContent = state.repo ? 'into ' + repoFull() + (state.path ? '/' + state.path : '') + ' on ' + state.branch : '';
    }
  }

  function closeMenus() {
    $$('.menu').forEach(function (m) { m.hidden = true; });
    $$('[aria-expanded]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
  }

  function toggleMenu(menu, btn) {
    var open = !menu.hidden;
    closeMenus();
    if (!open) {
      menu.hidden = false;
      if (btn) btn.setAttribute('aria-expanded', 'true');
    }
  }

  /* exported for part 2 */
  window.HH = {
    $: $, $$: $$, state: state, esc: esc, fmtSize: fmtSize, fmtDate: fmtDate, relTime: relTime,
    toast: toast, busy: busy, fail: fail, copyText: copyText, downloadBytes: downloadBytes,
    updateRate: updateRate, repoFull: repoFull, joinPath: joinPath,
    loadRepos: loadRepos, renderRepos: renderRepos, showRepos: showRepos, openRepo: openRepo,
    renderRepoHead: renderRepoHead, switchTab: switchTab, loadBranches: loadBranches,
    renderBranchMenu: renderBranchMenu, switchBranch: switchBranch,
    loadFiles: loadFiles, renderCrumbs: renderCrumbs, renderFiles: renderFiles,
    openPath: openPath, openPreview: openPreview, openEditor: openEditor, saveEditor: saveEditor,
    copyPath: copyPath, downloadPath: downloadPath, closeMenus: closeMenus, toggleMenu: toggleMenu,
    ICON: ICON, guessMime: guessMime, applyTheme: applyTheme, currentTheme: currentTheme, cycleTheme: cycleTheme
  };

  /* ---------------- confirm dialog ---------------- */

  var confirmCtx = null;

  function askConfirm(o) {
    confirmCtx = o;
    $('#cfTitle').textContent = o.title;
    $('#cfBody').textContent = o.body || '';
    $('#cfDetail').textContent = o.detail || '';
    $('#cfInput').value = '';
    $('#cfErr').hidden = true;
    $('#cfSubmit').textContent = o.confirmLabel || 'Delete';
    $('#cfSubmit').className = 'btn ' + (o.danger === false ? 'btn-primary' : 'btn-danger');
    $('#cfTypeWrap').hidden = !o.expect;
    $('#cfExpect').textContent = o.expect || '';
    $('#cfSubmit').disabled = !!o.expect;
    $('#confirmDialog').showModal();
    setTimeout(function () {
      if (o.expect) $('#cfInput').focus();
    }, 60);
  }

  async function runConfirm() {
    if (!confirmCtx) return;
    if (confirmCtx.expect && $('#cfInput').value.trim() !== confirmCtx.expect) return;
    var btn = $('#cfSubmit');
    busy(btn, true, 'Working…');
    $('#cfErr').hidden = true;
    try {
      await confirmCtx.run();
      $('#confirmDialog').close();
    } catch (err) {
      $('#cfErr').textContent = err.message;
      $('#cfErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  /* ---------------- delete ---------------- */

  async function askDelete(path, isDir) {
    var name = path.split('/').pop();
    askConfirm({
      title: isDir ? 'Delete folder' : 'Delete file',
      body: isDir
        ? 'This deletes every file inside ' + path + '/ in one commit. The repository and its history stay, and the commit can be reverted on GitHub.'
        : 'This deletes ' + path + ' in one commit. The file stays in the repository history.',
      detail: 'One click deletes it in a single commit. The history stays, so it can be restored on GitHub.',
      confirmLabel: isDir ? 'Delete folder' : 'Delete file',
      run: async function () {
        var dels = [];
        if (isDir) {
          var tree = await loadTree();
          dels = tree.filter(function (e) { return e.type === 'blob' && e.path.indexOf(path + '/') === 0; }).map(function (e) { return e.path; });
          if (!dels.length) throw new Error('That folder has no files to delete.');
        } else {
          dels = [path];
        }
        var res = await GH.commitChanges(repoFull(), {
          branch: state.branch,
          message: (isDir ? 'Delete folder ' : 'Delete ') + path,
          dels: dels
        });
        updateRate();
        toast('Deleted ' + (isDir ? dels.length + ' files in ' + path + '/' : path), 'ok', 6000, {
          label: 'Open commits',
          run: function () { switchTab('commits'); }
        });
        afterWrite(res);
      }
    });
  }

  function afterWrite(res) {
    state.tree = null;
    loadFiles();
    if (!$('#tab-commits').hidden) loadCommits(true);
    if (res && res.url) lastCommitUrl = res.url;
  }

  var lastCommitUrl = '';

  /* ---------------- rename / move ---------------- */

  function askRename(path, isDir, row) {
    if (row) return startInlineRename(row, path, isDir);
    revealAndRename(path, isDir);
  }

  /** Open the folder that holds a path and start editing its row there. */
  async function revealAndRename(path, isDir) {
    var parts = String(path).split('/');
    parts.pop();
    var dir = parts.join('/');
    if (dir !== state.path) {
      state.path = dir;
      await loadFiles();
    }
    var row = $$('.file-row').filter(function (r) { return r.dataset.path === path; })[0];
    if (row) startInlineRename(row, path, isDir);
  }

  function startInlineRename(row, path, isDir) {
    if (!row || row.classList.contains('is-editing')) return;
    row.classList.add('is-editing');
    var nameEl = row.querySelector('.name');
    var old = nameEl.textContent;
    nameEl.innerHTML = '<input class="inline-input" type="text" spellcheck="false" autocomplete="off" value="' + esc(path) + '" aria-label="New path">';
    var input = nameEl.querySelector('input');
    input.focus();
    var dot = path.lastIndexOf('.');
    if (!isDir && dot > path.lastIndexOf('/')) input.setSelectionRange(path.lastIndexOf('/') + 1, dot);
    else input.select();

    var done = false;
    function cancel() {
      if (done) return;
      done = true;
      row.classList.remove('is-editing');
      nameEl.textContent = old;
    }
    function commit() {
      if (done) return;
      var to = input.value.trim().replace(/^\/+|\/+$/g, '');
      if (!to || to === path) return cancel();
      if (to.indexOf(path + '/') === 0) {
        toast('A folder cannot be moved inside itself.', 'err');
        input.focus();
        return;
      }
      done = true;
      row.classList.remove('is-editing');
      nameEl.textContent = to.split('/').pop();
      row.classList.add('is-busy');
      performMove(path, to, isDir).then(function () {
        row.classList.remove('is-busy');
      }).catch(function () {
        row.classList.remove('is-busy');
        nameEl.textContent = old;
      });
    }
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); commit(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      e.stopPropagation();
    });
    input.addEventListener('blur', cancel);
    input.addEventListener('click', function (e) { e.stopPropagation(); });
  }

  async function performMove(from, to, isDir) {
    try {
      var puts = [], dels = [];
      if (isDir) {
        var tree = await loadTree();
        var under = tree.filter(function (e) { return e.type === 'blob' && e.path.indexOf(from + '/') === 0; });
        if (!under.length) throw new Error('That folder has no files.');
        under.forEach(function (e) {
          puts.push({ path: to + e.path.slice(from.length), sha: e.sha });
          dels.push(e.path);
        });
      } else {
        var f = await GH.getFile(repoFull(), from, state.branch);
        puts.push({ path: to, sha: f.sha });
        dels.push(from);
      }
      var res = await GH.commitChanges(repoFull(), {
        branch: state.branch,
        message: 'Move ' + from + ' to ' + to,
        puts: puts,
        dels: dels
      });
      updateRate();
      toast('Moved to ' + to, 'ok', 6000, {
        label: 'Undo',
        run: function () { performMove(to, from, isDir); }
      });
      afterWrite(res);
      return res;
    } catch (err) {
      fail(err, 'performMove');
      throw err;
    }
  }

  async function loadTree(force) {
    if (state.tree && !force) return state.tree;
    var tree = await GH.listTree(repoFull(), state.branch);
    state.tree = tree.filter(function (e) { return e.type === 'blob' || e.type === 'tree'; });
    updateRate();
    return state.tree;
  }

  /* ---------------- new file / folder ---------------- */

  function openNewFile() {
    $('#nfPath').value = state.path ? state.path + '/' : '';
    $('#nfErr').hidden = true;
    $('#newFileDialog').showModal();
    setTimeout(function () { $('#nfPath').focus(); }, 60);
  }

  async function createNewFile() {
    var path = ($('#nfPath').value || '').trim().replace(/^\/+/, '');
    if (!path) return;
    var btn = $('#nfSubmit');
    busy(btn, true, 'Creating…');
    $('#nfErr').hidden = true;
    try {
      await GH.putFile(repoFull(), { path: path, bytes: new Uint8Array(0), message: 'Create ' + path, branch: state.branch });
      updateRate();
      $('#newFileDialog').close();
      toast('Created ' + path);
      state.tree = null;
      await loadFiles();
      openEditor(path);
    } catch (err) {
      $('#nfErr').textContent = err.message;
      $('#nfErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  function openNewFolder() {
    $('#nfdPath').value = state.path ? state.path + '/' : '';
    $('#nfdErr').hidden = true;
    $('#newFolderDialog').showModal();
    setTimeout(function () { $('#nfdPath').focus(); }, 60);
  }

  async function createNewFolder() {
    var folder = ($('#nfdPath').value || '').trim().replace(/^\/+|\/+$/g, '');
    if (!folder) return;
    var btn = $('#nfdSubmit');
    busy(btn, true, 'Creating…');
    $('#nfdErr').hidden = true;
    try {
      var path = folder + '/.gitkeep';
      await GH.putFile(repoFull(), { path: path, bytes: new Uint8Array(0), message: 'Create folder ' + folder, branch: state.branch });
      updateRate();
      $('#newFolderDialog').close();
      toast('Created folder ' + folder);
      state.tree = null;
      state.path = folder;
      await loadFiles();
    } catch (err) {
      $('#nfdErr').textContent = err.message;
      $('#nfdErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  /* ---------------- new repository ---------------- */

  async function createRepo() {
    var name = ($('#nrName').value || '').trim();
    if (!name) return;
    var btn = $('#nrSubmit');
    busy(btn, true, 'Creating…');
    $('#nrErr').hidden = true;
    try {
      var repo = await GH.createRepo({
        name: name,
        description: $('#nrDesc').value.trim(),
        private: document.querySelector('input[name="nrVis"]:checked').value === 'private',
        autoInit: $('#nrInit').checked
      });
      updateRate();
      $('#newRepoDialog').close();
      toast('Created ' + repo.full_name);
      await loadRepos();
      openRepo(repo.full_name);
    } catch (err) {
      $('#nrErr').textContent = err.message;
      $('#nrErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  function askDeleteRepo() {
    if (!state.repo) return;
    var repo = state.repo;
    askConfirm({
      title: 'Delete this repository',
      body: 'This deletes ' + repo.full_name + ' and all of its history on GitHub. It cannot be undone from this page.',
      detail: 'Type the repository name to confirm.',
      expect: repo.name,
      confirmLabel: 'Delete repository',
      run: async function () {
        await GH.deleteRepo(repo.full_name);
        toast('Deleted ' + repo.full_name);
        state.repo = null;
        showRepos();
        loadRepos();
      }
    });
  }

  /* ---------------- upload ---------------- */

  function effectivePath(raw) {
    if ($('#stripRoot').checked && state.stagingRoot && raw.indexOf(state.stagingRoot) === 0) {
      return raw.slice(state.stagingRoot.length);
    }
    return raw;
  }

  function setStaging(items, skipped) {
    setTimeout(function () {
      if (!state.staging.length) return;
      var replace = (document.querySelector('input[name="uploadMode"]:checked') || {}).value === 'replace';
      if (!replace || window.confirm('Replace mode deletes the other files in the target folder. Continue?')) doUpload();
    }, 0);
    state.staging = items || [];
    state.skipped = skipped || [];
    state.stagingRoot = HaidarZip.commonRoot(state.staging.map(function (f) { return f.rawPath; }));
    renderStaging();
  }

  function renderStaging() {
    var box = $('#stage');
    if (!state.staging.length) { box.hidden = true; return; }
    box.hidden = false;
    var total = state.staging.reduce(function (a, f) { return a + f.size; }, 0);
    $('#stageCount').textContent = state.staging.length + ' files · ' + fmtSize(total) +
      (state.stagingRoot && $('#stripRoot').checked ? ' · dropping “' + state.stagingRoot.replace(/\/$/, '') + '”' : '');
    var shown = state.staging.slice(0, 300);
    var target = ($('#uploadTarget').value || '').trim().replace(/^\/+|\/+$/g, '');
    $('#stageList').innerHTML = shown.map(function (f) {
      return '<li><span>' + esc(joinPath(target, effectivePath(f.rawPath))) + '</span><span class="size">' + fmtSize(f.size) + '</span></li>';
    }).join('') + (state.staging.length > shown.length ? '<li><span>…and ' + (state.staging.length - shown.length) + ' more</span></li>' : '');
    var sk = $('#stageSkipped');
    if (state.skipped.length) {
      sk.hidden = false;
      sk.textContent = 'Skipped ' + state.skipped.length + ': ' + state.skipped.slice(0, 5).join(', ') + (state.skipped.length > 5 ? '…' : '');
    } else {
      sk.hidden = true;
    }
  }

  async function stageZip(file) {
    if (file.size > 120 * 1024 * 1024) {
      toast('That archive is over 120 MB. Unzip it locally and upload the folder instead.', 'warn', 8000);
      return;
    }
    $('.dz-title').textContent = 'Unzipping…';
    try {
      var buf = await file.arrayBuffer();
      var res = await HaidarZip.read(buf);
      var items = res.files.map(function (f) {
        return { rawPath: f.path, size: f.size, bytes: function () { return Promise.resolve(f.bytes); } };
      });
      setStaging(items, res.skipped || []);
      toast('Unzipped ' + items.length + ' files.');
      if (!$('#commitMsg').value.trim()) {
        var root = HaidarZip.commonRoot(items.map(function (f) { return f.rawPath; }));
        $('#commitMsg').value = 'Upload ' + (root ? root.replace(/\/$/, '') : file.name.replace(/\.zip$/i, ''));
      }
    } catch (err) {
      fail(err, 'stageZip');
    } finally {
      $('.dz-title').textContent = 'Drop files, a folder or a ZIP here';
      $('#zipInput').value = '';
      $('#folderInput').value = '';
    }
  }

  function stageFiles(fileList) {
    var files = Array.prototype.slice.call(fileList);
    if (!files.length) return;
    var items = [], skipped = [];
    files.forEach(function (file) {
      var raw = file.webkitRelativePath || file.name;
      if (/(^|\/)\.DS_Store$/.test(raw)) return;
      if (file.size > 25 * 1024 * 1024) { skipped.push(raw + ' (over 25 MB)'); return; }
      items.push({
        rawPath: raw,
        size: file.size,
        bytes: function () { return file.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
      });
    });
    setStaging(items, skipped);
    if (!$('#commitMsg').value.trim()) {
      var root = HaidarZip.commonRoot(items.map(function (f) { return f.rawPath; }));
      $('#commitMsg').value = 'Upload ' + (root ? root.replace(/\/$/, '') : (items.length + ' files'));
    }
  }

  async function readDropEntry(entry, prefix, out) {
    if (!entry) return;
    if (entry.isFile) {
      var file = await new Promise(function (res, rej) { entry.file(res, rej); });
      out.push({ file: file, rawPath: prefix + entry.name });
    } else if (entry.isDirectory) {
      var reader = entry.createReader();
      var batch;
      do {
        batch = await new Promise(function (res, rej) { reader.readEntries(res, rej); });
        for (var i = 0; i < batch.length; i++) await readDropEntry(batch[i], prefix + entry.name + '/', out);
      } while (batch.length);
    }
  }

  async function handleDrop(dt) {
    var items = dt.items;
    if (items && items.length && items[0].webkitGetAsEntry) {
      var entries = [];
      for (var i = 0; i < items.length; i++) {
        var en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
        if (en) entries.push(en);
      }
      if (entries.length) {
        var out = [];
        for (var j = 0; j < entries.length; j++) await readDropEntry(entries[j], '', out);
        if (out.length === 1 && /\.zip$/i.test(out[0].file.name)) return stageZip(out[0].file);
        if (!out.length) { toast('No files found in what you dropped.', 'warn'); return; }
        var items2 = [], skipped = [];
        out.forEach(function (o) {
          if (o.file.size > 25 * 1024 * 1024) { skipped.push(o.rawPath + ' (over 25 MB)'); return; }
          items2.push({
            rawPath: o.rawPath,
            size: o.file.size,
            bytes: function () { return o.file.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
          });
        });
        setStaging(items2, skipped);
        return;
      }
    }
    var files = Array.prototype.slice.call(dt.files || []);
    if (files.length === 1 && /\.zip$/i.test(files[0].name)) return stageZip(files[0]);
    if (files.length) stageFiles(files);
  }

  function setStep(step) {
    var order = ['ref', 'blobs', 'tree', 'commit', 'push'];
    var idx = order.indexOf(step);
    $$('#progressSteps li').forEach(function (li) {
      var i = order.indexOf(li.dataset.step);
      li.classList.toggle('done', idx > i || step === 'done');
      li.classList.toggle('active', idx === i);
    });
  }

  async function doUpload() {
    if (!state.repo) return toast('Open a repository first.', 'warn');
    if (state.uploading) return;
    if (!state.staging.length) return toast('Nothing staged yet.', 'warn');
    state.uploading = true;
    var target = ($('#uploadTarget').value || '').trim().replace(/^\/+|\/+$/g, '');
    var mode = (document.querySelector('input[name="uploadMode"]:checked') || {}).value || 'merge';

    var seen = {}, puts = [], dup = 0;
    state.staging.forEach(function (f) {
      var path = joinPath(target, effectivePath(f.rawPath));
      if (!path) return;
      if (seen[path]) { dup++; return; }
      seen[path] = true;
      puts.push({ path: path, bytes: f.bytes });
    });
    if (!puts.length) return toast('No valid paths to upload.', 'warn');
    if (dup) toast('Skipped ' + dup + ' duplicate paths.', 'warn');

    var btn = $('#doUpload');
    busy(btn, true, 'Committing…');
    $('#progress').hidden = false;
    var resBox = $('#uploadResult');
    resBox.hidden = true;
    resBox.className = 'flash flash-success';
    $('#progressBar').style.width = '0%';
    $('#progressLabel').textContent = 'Starting…';
    var plist = $('#progressFiles');
    if (plist) {
      plist.innerHTML = puts.slice(0, 12).map(function (f) {
        return '<li data-f="' + esc(f.path) + '"><span class="pf-dot"></span>' + esc(f.path) + '</li>';
      }).join('') + (puts.length > 12 ? '<li class="pf-more">…and ' + (puts.length - 12) + ' more</li>' : '');
    }
    setStep('ref');

    try {
      var dels = [];
      if (mode === 'replace' && target) {
        var tree = await loadTree(true);
        dels = tree.filter(function (e) {
          return e.type === 'blob' && e.path.indexOf(target + '/') === 0 && !seen[e.path];
        }).map(function (e) { return e.path; });
        if (dels.length) toast('Replace mode: removing ' + dels.length + ' existing files under ' + target + '/', 'warn', 6000);
      } else if (mode === 'replace' && !target) {
        var full = await loadTree(true);
        dels = full.filter(function (e) { return e.type === 'blob' && !seen[e.path]; }).map(function (e) { return e.path; });
      }

      var res = await GH.commitChanges(repoFull(), {
        branch: state.branch,
        message: $('#commitMsg').value.trim() || 'Upload files',
        puts: puts,
        dels: dels,
        onProgress: function (p) {
          $('#progressBar').style.width = p.pct + '%';
          $('#progressLabel').textContent = p.text;
          if (p.path && plist) {
            var li = plist.querySelector('[data-f="' + p.path.replace(/"/g, '\\"') + '"]');
            if (li) li.classList.add('done');
          }
          setStep(p.step);
        }
      });
      updateRate();
      $('#progressBar').style.width = '100%';
      $('#progressLabel').textContent = 'Done: ' + res.written + ' files written' + (res.deleted ? ', ' + res.deleted + ' deleted' : '') + ' on ' + res.branch + '.';
      setStep('done');
      var out = $('#uploadResult');
      out.hidden = false;
      out.innerHTML = '<strong>Committed.</strong> ' + res.written + ' files written' +
        (res.deleted ? ', ' + res.deleted + ' deleted' : '') + ' on <code>' + esc(res.branch) + '</code>. ' +
        '<a href="' + esc(res.url) + '" target="_blank" rel="noopener noreferrer">View the commit on GitHub ↗</a>';
      setStaging([], []);
      $('#commitMsg').value = '';
      toast('Committed ' + res.written + ' files.');
      afterWrite(res);
      loadRepos();
    } catch (err) {
      $('#progressLabel').textContent = 'Upload stopped. Nothing was committed.';
      $('#progressBar').style.width = '0%';
      var box = $('#uploadResult');
      box.hidden = false;
      box.className = 'flash flash-error';
      box.innerHTML = '<strong>Upload stopped.</strong> ' + esc(err.message) +
        ' Your files are still staged. <button class="btn btn-sm" id="retryUpload" type="button">Try again</button>';
      var retry = $('#retryUpload');
      if (retry) retry.addEventListener('click', doUpload);
      if (err && err.status === 401) signOut(true);
    } finally {
      state.uploading = false;
      busy(btn, false);
    }
  }

  /* ---------------- extract a ZIP in one click ---------------- */

  /** Unpack the archive into the folder it sits in; asks before overwriting. */
  async function extractZip(path, btn) {
    if (!path) return;
    var name = String(path).split('/').pop();
    var dir = String(path).indexOf('/') !== -1 ? String(path).slice(0, String(path).lastIndexOf('/')) : '';
    var base = name.replace(/\.zip$/i, '');
    var target = dir;
    if (btn) { btn.disabled = true; btn.classList.add('is-spinning'); }
    var t = toast('Extracting ' + name + '…', 'pending', 60000);
    try {
      var bytes = await GH.getRawFile(repoFull(), path, state.branch);
      var res = await HaidarZip.read(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      var root = HaidarZip.commonRoot(res.files.map(function (f) { return f.path; }));
      var puts = res.files.map(function (f) {
        var p = root && f.path.indexOf(root) === 0 ? f.path.slice(root.length) : f.path;
        return { path: joinPath(target, p), bytes: function () { return Promise.resolve(f.bytes); } };
      });
      if (!puts.length) throw new Error('That archive has no files to extract.');
      var have = {};
      (await loadTree(true)).forEach(function (e) { if (e.type === 'blob') have[e.path] = 1; });
      var clash = puts.filter(function (x) { return have[x.path]; });
      if (clash.length && !window.confirm(clash.length + ' file(s) already exist and will be overwritten:\n' +
          clash.slice(0, 8).map(function (x) { return x.path; }).join('\n') + '\n\nContinue?')) { dismissToast(t); return; }
      var commit = await GH.commitChanges(repoFull(), {
        branch: state.branch,
        message: 'Extract ' + name,
        puts: puts
      });
      updateRate();
      dismissToast(t);
      toast('Extracted ' + puts.length + ' files.', 'ok', 9000, {
        label: 'Delete the ZIP',
        run: function () { askDelete(path, false); }
      });
      state.path = dir;
      afterWrite(commit);
    } catch (err) {
      dismissToast(t);
      fail(err, 'extractZip');
    } finally {
      if (btn) { btn.disabled = false; btn.classList.remove('is-spinning'); }
    }
  }

  /* ---------------- actions on several files ---------------- */

  function selectedRows() {
    return $$('.file-row .pick:checked').map(function (c) { return c.closest('.file-row'); });
  }

  function updateSelection(reset) {
    var n = reset === true ? 0 : selectedRows().length;
    $('#selBar').hidden = !n;
    $('#selCount').textContent = n + ' selected';
    var total = reset === true ? 0 : $$('.file-row .pick').length;
    $('#pickAll').checked = n > 0 && n === total;
    $('#pickAll').indeterminate = n > 0 && n < total;
  }

  async function selectedBlobs() {
    var paths = selectedRows().map(function (r) { return r.dataset.path; });
    return (await loadTree(true)).filter(function (e) {
      return e.type === 'blob' && paths.some(function (p) { return e.path === p || e.path.indexOf(p + '/') === 0; });
    });
  }

  async function bulk(kind) {
    var btns = $$('#selBar button');
    btns.forEach(function (b) { b.disabled = true; });
    try {
      var blobs = await selectedBlobs();
      if (kind === 'zip') {
        var big = blobs.filter(function (b) { return b.size > 25 * 1024 * 1024; });
        var entries = [];
        for (var i = 0; i < blobs.length; i++) {
          if (blobs[i].size > 25 * 1024 * 1024) continue;
          entries.push({ path: blobs[i].path, bytes: await GH.getBlob(repoFull(), blobs[i].sha) });
        }
        downloadBytes(await HaidarZip.create(entries), state.repo.name + '-selection.zip');
        if (big.length) toast('Skipped ' + big.length + ' file(s) over 25 MB.', 'warn');
        return;
      }
      var puts = [], msg = 'Delete ' + blobs.length + ' files';
      if (kind === 'move') {
        var to = window.prompt('Move to which folder? (empty = repository root)', state.path);
        if (to === null) return;
        to = HaidarZip.cleanPath(to);
        var from = state.path ? state.path + '/' : '';
        puts = blobs.map(function (b) { return { path: joinPath(to, b.path.slice(from.length)), sha: b.sha, mode: b.mode }; });
        var used = {};
        state.tree.forEach(function (e) { if (e.type === 'blob') used[e.path] = 1; });
        if (puts.some(function (p) { return used[p.path]; })) return toast('Some files already exist there. Nothing was moved.', 'warn');
        msg = 'Move ' + blobs.length + ' files to ' + (to || 'root');
      } else if (!window.confirm('Delete ' + blobs.length + ' file(s)?')) return;
      var res = await GH.commitChanges(repoFull(), {
        branch: state.branch, message: msg, puts: puts,
        dels: blobs.map(function (b) { return b.path; })
      });
      toast(msg + ': done.');
      afterWrite(res);
    } catch (err) {
      fail(err, 'bulk');
    } finally {
      btns.forEach(function (b) { b.disabled = false; });
    }
  }

  /* ---------------- README under the file list ---------------- */

  function mdToHtml(src) {
    return String(src).split('```').map(function (part, i) {
      if (i % 2) return '<pre><code>' + esc(part.replace(/^.*\n/, '')) + '</code></pre>';
      return esc(part)
        .replace(/^(#{1,4}) (.*)$/gm, function (m, h, t) { return '<h' + h.length + '>' + t + '</h' + h.length + '>'; })
        .replace(/^[-*] (.*)$/gm, '• $1')
        .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
        .replace(/`([^`\n]+)`/g, '<code>$1</code>')
        .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        .replace(/\n{2,}/g, '<br><br>').replace(/\n(?!<)/g, '<br>');
    }).join('');
  }

  async function showReadme() {
    var box = $('#readme'), here = state.path, repo = repoFull();
    box.hidden = true;
    var file = state.entries.filter(function (e) { return e.type === 'file' && /^readme\.md$/i.test(e.name); })[0];
    if (!file) return;
    try {
      var bytes = await GH.getRawFile(repo, file.path, state.branch);
      if (here !== state.path || repo !== repoFull()) return;
      $('#readmeBody').innerHTML = mdToHtml(new TextDecoder().decode(bytes));
      box.hidden = false;
    } catch (err) { fail(err, 'readme'); }
  }

  async function deleteAllFiles() {
    var btn = $('#deleteAll');
    btn.disabled = true;
    try {
      var paths = (await loadTree(true)).filter(function (e) { return e.type === 'blob'; }).map(function (e) { return e.path; });
      if (!paths.length) return toast('There are no files to delete.', 'warn');
      if (!window.confirm('Delete ALL ' + paths.length + ' files in ' + repoFull() + ' (branch ' + state.branch + ')?')) return;
      var res = await GH.commitChanges(repoFull(), { branch: state.branch, message: 'Delete all files', dels: paths });
      state.path = '';
      toast('Deleted ' + paths.length + ' files.');
      afterWrite(res);
    } catch (err) {
      fail(err, 'deleteAll');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- commits ---------------- */

  async function loadCommits(reset) {
    if (!state.repo) return;
    if (reset) { state.commitPage = 1; state.commits = []; }
    var list = $('#commitList');
    if (reset) list.innerHTML = '<div class="empty-state">Loading…</div>';
    try {
      var page = await GH.listCommits(repoFull(), { branch: state.branch, page: state.commitPage, perPage: 30 });
      updateRate();
      state.commits = reset ? page : state.commits.concat(page);
      renderCommits();
      $('#commitMore').hidden = page.length < 30;
    } catch (err) {
      list.innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
    }
  }

  function renderCommits() {
    var list = $('#commitList');
    if (!state.commits.length) {
      list.innerHTML = '<div class="empty-state">No commits yet on this branch.</div>';
      return;
    }
    list.innerHTML = state.commits.map(function (c, i) {
      return '<div class="commit-item" data-i="' + i + '">' +
        (c.avatar ? '<img class="commit-avatar" src="' + esc(c.avatar) + '" alt="">' : '<div class="commit-avatar"></div>') +
        '<div class="commit-main">' +
          '<a class="commit-title" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.message || '(no message)') + '</a>' +
          '<div class="commit-meta">' + esc(c.author) + ' committed ' + esc(relTime(c.date)) +
            ' <span class="commit-sha">' + esc(c.shortSha) + '</span>' +
            '<button class="btn btn-sm" data-files="' + esc(c.sha) + '">Files changed</button>' +
          '</div>' +
          '<ul class="commit-files" data-for="' + esc(c.sha) + '" hidden></ul>' +
        '</div>' +
      '</div>';
    }).join('');

    $$('[data-files]', list).forEach(function (b) {
      b.addEventListener('click', async function () {
        var sha = b.dataset.files;
        var ul = list.querySelector('[data-for="' + sha + '"]');
        if (!ul.hidden) { ul.hidden = true; return; }
        ul.hidden = false;
        ul.innerHTML = '<li>Loading…</li>';
        try {
          var detail = await GH.getCommit(repoFull(), sha);
          updateRate();
          ul.innerHTML = detail.files.length
            ? detail.files.map(function (f) {
                return '<li>' + esc(f.filename) + (f.previous ? ' ← ' + esc(f.previous) : '') +
                  ' <span class="add">+' + f.additions + '</span> <span class="del">−' + f.deletions + '</span></li>';
              }).join('')
            : '<li>No file details.</li>';
        } catch (err) {
          ul.innerHTML = '<li>' + esc(err.message) + '</li>';
        }
      });
    });
  }

  /* ---------------- search ---------------- */

  async function runSearch() {
    var q = ($('#searchInput').value || '').trim();
    var mode = $('#searchMode').value;
    var box = $('#searchResults');
    if (!q) return;
    box.innerHTML = '<div class="empty-state">Searching…</div>';
    $('#searchStatus').textContent = '';
    if (mode === 'name') {
      try {
        var tree = await loadTree();
        var hits = tree.filter(function (e) { return e.type === 'blob' && e.path.toLowerCase().indexOf(q.toLowerCase()) !== -1; });
        $('#searchStatus').textContent = hits.length + ' file' + (hits.length === 1 ? '' : 's') + ' match that name.';
        box.innerHTML = hits.length ? hits.slice(0, 200).map(function (h) {
          return '<div class="search-hit"><a href="#" class="search-hit-path" data-open="' + esc(h.path) + '">' + esc(h.path) + '</a>' +
            '<div class="search-hit-frag">' + fmtSize(h.size) + '</div></div>';
        }).join('') : '<div class="empty-state">No file names match.</div>';
        wireSearchHits();
      } catch (err) {
        box.innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
      }
      return;
    }
    try {
      var res = await GH.searchCode(repoFull(), q);
      updateRate();
      $('#searchStatus').textContent = res.total + ' match' + (res.total === 1 ? '' : 'es') + ' in file contents' + (res.total > res.items.length ? ' (showing the first ' + res.items.length + ')' : '') + '.';
      box.innerHTML = res.items.length ? res.items.map(function (it) {
        return '<div class="search-hit"><a href="#" class="search-hit-path" data-open="' + esc(it.path) + '">' + esc(it.path) + '</a>' +
          '<div class="search-hit-frag">' + esc(it.path) + '</div></div>';
      }).join('') : '<div class="empty-state">No matches in this repository.</div>';
      wireSearchHits();
    } catch (err) {
      $('#searchStatus').textContent = 'Code search is not available for this repository or token. File-name search still works.';
      box.innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
    }
  }

  function wireSearchHits() {
    $$('[data-open]', $('#searchResults')).forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        openPath(a.dataset.open);
      });
    });
  }

  /* ---------------- new branch ---------------- */

  function openNewBranch() {
    closeMenus();
    $('#nbName').value = '';
    $('#nbErr').hidden = true;
    $('#nbHint').textContent = 'Starts from ' + state.branch + '.';
    $('#newBranchDialog').showModal();
    setTimeout(function () { $('#nbName').focus(); }, 60);
  }

  async function createNewBranch() {
    var name = ($('#nbName').value || '').trim();
    if (!name) return;
    var btn = $('#nbSubmit');
    busy(btn, true, 'Creating…');
    $('#nbErr').hidden = true;
    try {
      var head = await GH.getHead(repoFull(), state.branch);
      if (!head) throw new Error('This branch has no commits yet.');
      await GH.createBranch(repoFull(), name, head.commit);
      updateRate();
      $('#newBranchDialog').close();
      await loadBranches();
      switchBranch(name);
    } catch (err) {
      $('#nbErr').textContent = err.message;
      $('#nbErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  /* ================= round 3: logo states, issues, palette, repo tools ================= */

  var LOGO_SVG = '<svg class="empty-logo" width="40" height="40" viewBox="0 0 32 32" aria-hidden="true">' +
    '<rect x="5.2" y="5.5" width="4.6" height="21" rx="2.3" fill="currentColor"/>' +
    '<rect x="22.2" y="5.5" width="4.6" height="21" rx="2.3" fill="currentColor"/>' +
    '<path d="M16 9.2 22.8 16 16 22.8 9.2 16Z" fill="var(--accent-fg)"/></svg>';

  /* ---------------- banners ---------------- */

  function renderBanner() {
    var el = $('#banner');
    var out = [];
    var r = GH.rate();
    if (state.user && r && r.remaining <= 100) {
      out.push({
        id: 'rate',
        kind: 'flash-warn',
        text: 'Only ' + r.remaining + ' GitHub API requests left this hour. They reset at ' + new Date(r.reset).toLocaleTimeString() + '.'
      });
    }
    if (state.user && state.scopes && !/repo/.test(state.scopes)) {
      out.push({
        id: 'scope',
        kind: 'flash-warn',
        text: 'This token was granted "' + state.scopes + '". Reading works, but writing needs the repo scope (classic) or Contents: Read and write (fine-grained).'
      });
    }
    var dismissed = {};
    try { dismissed = JSON.parse(sessionStorage.getItem('haidarhub.dismissed') || '{}'); } catch (e) { dismissed = {}; }
    out = out.filter(function (m) { return !dismissed[m.id]; });
    if (!out.length) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    el.innerHTML = out.map(function (m) {
      return '<div class="flash ' + m.kind + '" data-banner="' + m.id + '">' + esc(m.text) +
        ' <button class="btn btn-sm" data-dismiss="' + m.id + '">Dismiss</button></div>';
    }).join('');
    $$('[data-dismiss]', el).forEach(function (b) {
      b.addEventListener('click', function () {
        var d = {};
        try { d = JSON.parse(sessionStorage.getItem('haidarhub.dismissed') || '{}'); } catch (e) { d = {}; }
        d[b.dataset.dismiss] = 1;
        try { sessionStorage.setItem('haidarhub.dismissed', JSON.stringify(d)); } catch (e) {}
        renderBanner();
      });
    });
  }

  /* ---------------- star ---------------- */

  async function loadStar() {
    if (!state.repo) return;
    try {
      state.starred = await GH.getStar(repoFull());
    } catch (err) {
      state.starred = null;
    }
    updateRate();
    renderStar();
  }

  function renderStar() {
    var btn = $('#starBtn');
    if (!btn) return;
    var on = state.starred === true;
    btn.classList.toggle('is-starred', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('#starLabel').textContent = on ? 'Starred' : 'Star';
    var count = state.repo && state.repo.stargazers_count;
    var el = $('#starCount');
    if (count) { el.hidden = false; el.textContent = count; } else { el.hidden = true; }
  }

  async function toggleStar() {
    if (!state.repo) return;
    var btn = $('#starBtn');
    var want = !(state.starred === true);
    btn.disabled = true;
    try {
      await GH.setStar(repoFull(), want);
      state.starred = want;
      if (state.repo) state.repo.stargazers_count = Math.max(0, (state.repo.stargazers_count || 0) + (want ? 1 : -1));
      renderStar();
      toast(want ? 'Starred ' + repoFull() + '.' : 'Removed the star.');
    } catch (err) {
      fail(err, 'toggleStar');
    } finally {
      btn.disabled = false;
    }
  }

  /* ---------------- repository settings ---------------- */

  function openRepoSettings() {
    if (!state.repo) return;
    $('#rsName').value = state.repo.name;
    $('#rsDesc').value = state.repo.description || '';
    var vis = state.repo.private ? 'private' : 'public';
    var radio = document.querySelector('input[name="rsVis"][value="' + vis + '"]');
    if (radio) radio.checked = true;
    $('#rsWarn').hidden = true;
    $('#rsErr').hidden = true;
    $('#repoSettingsDialog').showModal();
    setTimeout(function () { $('#rsName').focus(); $('#rsName').select(); }, 60);
  }

  async function saveRepoSettings() {
    if (!state.repo) return;
    var repo = state.repo;
    var name = ($('#rsName').value || '').trim();
    var desc = $('#rsDesc').value.trim();
    var priv = document.querySelector('input[name="rsVis"]:checked').value === 'private';
    var body = {};
    if (name && name !== repo.name) body.name = name;
    if (desc !== (repo.description || '')) body.description = desc;
    if (priv !== !!repo.private) body.private = priv;
    if (!Object.keys(body).length) { $('#repoSettingsDialog').close(); return toast('Nothing changed.'); }
    var btn = $('#rsSubmit');
    busy(btn, true, 'Saving…');
    $('#rsErr').hidden = true;
    try {
      var updated = await GH.updateRepo(repo.full_name, body);
      updateRate();
      var oldFull = repo.full_name;
      Object.keys(updated).forEach(function (k) { repo[k] = updated[k]; });
      repo.full_name = updated.full_name || repo.full_name;
      try { localStorage.setItem(LS.lastRepo, repo.full_name); } catch (e) {}
      $('#repoSettingsDialog').close();
      renderRepoHead();
      renderStar();
      var idx = -1;
      state.repos.forEach(function (r, i) { if (r.full_name === oldFull) idx = i; });
      if (idx !== -1) state.repos[idx] = repo;
      toast('Saved ' + repo.full_name + '.');
      loadRepos();
    } catch (err) {
      $('#rsErr').textContent = err.message;
      $('#rsErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  /* ---------------- download the whole repository ---------------- */

  async function downloadRepoZip() {
    if (!state.repo) return;
    var btn = $('#downloadRepoBtn');
    busy(btn, true, 'Packing…');
    try {
      var tree = await loadTree(true);
      var blobs = tree.filter(function (e) { return e.type === 'blob'; });
      if (!blobs.length) throw new Error('This branch has no files to download.');
      var entries = [];
      var skipped = [];
      for (var i = 0; i < blobs.length; i++) {
        var b = blobs[i];
        if (b.size && b.size > 25 * 1024 * 1024) { skipped.push(b.path); continue; }
        var bytes = await GH.getBlob(repoFull(), b.sha);
        entries.push({ path: b.path, bytes: bytes });
        busy(btn, true, 'Packing ' + (i + 1) + '/' + blobs.length + '…');
      }
      if (!entries.length) throw new Error('Every file in this branch is over 25 MB.');
      var zip = await HaidarZip.create(entries);
      downloadBytes(zip, (state.repo.name || 'repository') + '-' + state.branch + '.zip');
      toast('Downloaded ' + entries.length + ' files' + (skipped.length ? ', skipped ' + skipped.length + ' over 25 MB' : '') + '.');
      if (skipped.length) toast('Skipped (over 25 MB): ' + skipped.slice(0, 3).join(', '), 'warn', 8000);
    } catch (err) {
      fail(err, 'downloadRepoZip');
    } finally {
      busy(btn, false);
    }
  }

  /* ---------------- issues ---------------- */

  var ISSUE_OPEN = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"/><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"/></svg>';
  var ISSUE_CLOSED = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11.28 6.78a.75.75 0 0 0-1.06-1.06L7.25 8.69 5.78 7.22a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0Z"/><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z"/></svg>';

  async function loadIssues() {
    if (!state.repo) return;
    var box = $('#issueList');
    box.innerHTML = '<div class="empty-state">Loading issues…</div>';
    try {
      var list = await GH.listIssues(repoFull(), { state: $('#issueState').value, perPage: 50 });
      updateRate();
      state.issues = list;
      renderIssues();
    } catch (err) {
      box.innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
      fail(err, 'loadIssues');
    }
  }

  function renderIssues() {
    var box = $('#issueList');
    if (!state.issues.length) {
      box.innerHTML = '<div class="empty-state">' + LOGO_SVG + 'No issues here yet. Open one to start a list of things to fix.</div>';
      return;
    }
    box.innerHTML = state.issues.map(function (i) {
      return '<div class="issue-row' + (i.state === 'closed' ? ' closed' : '') + '" data-issue="' + i.number + '">' +
        '<span class="issue-icon">' + (i.state === 'closed' ? ISSUE_CLOSED : ISSUE_OPEN) + '</span>' +
        '<div>' +
          '<div class="issue-title">' + esc(i.title) + ' <span class="color-fg-muted">#' + i.number + '</span></div>' +
          '<div class="issue-meta"><span>opened ' + esc(relTime(i.created)) + ' by ' + esc(i.user) + '</span>' +
          '<span>' + i.comments + ' comment' + (i.comments === 1 ? '' : 's') + '</span></div>' +
        '</div>' +
      '</div>';
    }).join('');
    $$('.issue-row', box).forEach(function (row) {
      row.addEventListener('click', function () { openIssue(Number(row.dataset.issue)); });
    });
  }

  async function openIssue(number) {
    $('#issueListBox').hidden = true;
    $('#issueDetail').hidden = false;
    $('#issueErr').hidden = true;
    $('#issueComment').value = '';
    $('#issueComments').innerHTML = '<div class="empty-state">Loading…</div>';
    $('#issueBody').textContent = '';
    try {
      var found = state.issues.filter(function (i) { return i.number === number; });
      var issue = found[0];
      if (!issue) {
        var all = await GH.listIssues(repoFull(), { state: 'all', perPage: 100 });
        issue = all.filter(function (i) { return i.number === number; })[0];
      }
      if (!issue) throw new Error('That issue is no longer available.');
      state.issue = issue;
      $('#issueTitle').textContent = '#' + issue.number + ' ' + issue.title;
      $('#issueStateLabel').textContent = issue.state === 'closed' ? 'Closed' : 'Open';
      $('#issueToggle').textContent = issue.state === 'closed' ? 'Reopen issue' : 'Close issue';
      $('#issueMeta').textContent = 'Opened by ' + issue.user + ' ' + relTime(issue.created);
      $('#issueBody').textContent = issue.body || '(no description)';
      $('#issueGithubLink').href = issue.url;
      var comments = await GH.listComments(repoFull(), number);
      updateRate();
      renderComments(comments);
    } catch (err) {
      $('#issueErr').textContent = err.message;
      $('#issueErr').hidden = false;
      $('#issueComments').innerHTML = '';
    }
  }

  function renderComments(list) {
    var box = $('#issueComments');
    if (!list.length) { box.innerHTML = '<p class="text-small color-fg-muted">No comments yet.</p>'; return; }
    box.innerHTML = list.map(function (c) {
      return '<div class="comment">' +
        '<div class="comment-head">' + (c.avatar ? '<img src="' + esc(c.avatar) + '" alt="">' : '') +
          '<strong>' + esc(c.user) + '</strong><span>commented ' + esc(relTime(c.created)) + '</span></div>' +
        '<div class="comment-body">' + esc(c.body) + '</div>' +
      '</div>';
    }).join('');
  }

  async function commentOnIssue() {
    if (!state.issue) return;
    var text = ($('#issueComment').value || '').trim();
    if (!text) { toast('Write a comment first.', 'warn'); return; }
    var btn = $('#issueCommentBtn');
    busy(btn, true, 'Posting…');
    $('#issueErr').hidden = true;
    try {
      await GH.addComment(repoFull(), state.issue.number, text);
      updateRate();
      $('#issueComment').value = '';
      var comments = await GH.listComments(repoFull(), state.issue.number);
      renderComments(comments);
      toast('Comment posted.');
    } catch (err) {
      $('#issueErr').textContent = err.message;
      $('#issueErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  async function toggleIssueState() {
    if (!state.issue) return;
    var next = state.issue.state === 'closed' ? 'open' : 'closed';
    var btn = $('#issueToggle');
    busy(btn, true, 'Saving…');
    try {
      var updated = await GH.setIssueState(repoFull(), state.issue.number, next);
      updateRate();
      state.issue = updated;
      $('#issueStateLabel').textContent = updated.state === 'closed' ? 'Closed' : 'Open';
      $('#issueToggle').textContent = updated.state === 'closed' ? 'Reopen issue' : 'Close issue';
      toast(next === 'closed' ? 'Issue closed.' : 'Issue reopened.');
      loadIssues();
    } catch (err) {
      fail(err, 'toggleIssueState');
    } finally {
      busy(btn, false);
    }
  }

  function openNewIssue() {
    $('#niTitle').value = '';
    $('#niBody').value = '';
    $('#niErr').hidden = true;
    $('#newIssueDialog').showModal();
    setTimeout(function () { $('#niTitle').focus(); }, 60);
  }

  async function createIssue() {
    var title = ($('#niTitle').value || '').trim();
    if (!title) return;
    var btn = $('#niSubmit');
    busy(btn, true, 'Creating…');
    $('#niErr').hidden = true;
    try {
      var issue = await GH.createIssue(repoFull(), { title: title, body: $('#niBody').value });
      updateRate();
      $('#newIssueDialog').close();
      toast('Opened issue #' + issue.number + '.');
      await loadIssues();
      openIssue(issue.number);
    } catch (err) {
      $('#niErr').textContent = err.message;
      $('#niErr').hidden = false;
    } finally {
      busy(btn, false);
    }
  }

  /* ---------------- per-file history ---------------- */

  async function openHistory(path) {
    if (!path) return;
    $('#histPath').textContent = path + ' · ' + state.branch;
    $('#histList').innerHTML = '<div class="empty-state">Loading…</div>';
    $('#histGithub').href = 'https://github.com/' + repoFull() + '/commits/' + encodeURIComponent(state.branch) + '/' + path;
    $('#historyDialog').showModal();
    try {
      var list = await GH.listCommits(repoFull(), { branch: state.branch, path: path, perPage: 40 });
      updateRate();
      if (!list.length) { $('#histList').innerHTML = '<div class="empty-state">No commits touch this file yet.</div>'; return; }
      $('#histList').innerHTML = list.map(function (c) {
        return '<div class="commit-item">' +
          (c.avatar ? '<img class="commit-avatar" src="' + esc(c.avatar) + '" alt="">' : '<div class="commit-avatar"></div>') +
          '<div class="commit-main">' +
            '<a class="commit-title" href="' + esc(c.url) + '" target="_blank" rel="noopener noreferrer">' + esc(c.message || '(no message)') + '</a>' +
            '<div class="commit-meta">' + esc(c.author) + ' committed ' + esc(relTime(c.date)) +
              ' <span class="commit-sha">' + esc(c.shortSha) + '</span></div>' +
          '</div>' +
        '</div>';
      }).join('');
    } catch (err) {
      $('#histList').innerHTML = '<div class="empty-state">' + esc(err.message) + '</div>';
    }
  }

  /* ---------------- command palette ---------------- */

  var paletteState = { items: [], index: 0, open: false };

  function paletteItems() {
    var list = [];
    var add = function (group, label, hint, icon, run) {
      list.push({ group: group, label: label, hint: hint || '', icon: icon || '', run: run });
    };
    add('Go', 'Repositories', '', ICON.dir, function () { showRepos(); });
    if (state.repo) {
      add('Go', 'Code', state.repo.name, ICON.file, function () { switchTab('code'); });
      add('Go', 'Upload', '', ICON.file, function () { switchTab('upload'); });
      add('Go', 'Issues', '', ISSUE_OPEN, function () { switchTab('issues'); });
      add('Go', 'Commits', '', ICON.file, function () { switchTab('commits'); });
      add('Go', 'Search', '', ICON.file, function () { switchTab('search'); });
      add('Repository', 'New file', '', ICON.file, openNewFile);
      add('Repository', 'New folder', '', ICON.dir, openNewFolder);
      add('Repository', 'Extract a ZIP…', 'one click', ICON.unzip, function () {
        switchTab('code');
        var zips = state.entries.filter(function (e) { return e.type === 'file' && /\.zip$/i.test(e.name); });
        if (zips.length === 1) return extractZip(zips[0].path);
        if (!zips.length) return toast('No .zip in this folder. Open the folder that has one.', 'warn');
        var row = $$('.file-row').filter(function (r) { return /\.zip$/i.test(r.dataset.path); })[0];
        if (row) row.scrollIntoView({ block: 'center' });
        toast('Several ZIPs here — press the extract button on the one you want.', 'warn');
      });
      add('Repository', 'Download repository as ZIP', '', ICON.download, downloadRepoZip);
      add('Repository', 'Copy clone URL', '', ICON.file, function () {
        copyText('https://github.com/' + repoFull() + '.git').then(function () { toast('Clone URL copied.'); }).catch(fail);
      });
      add('Repository', 'Star or unstar', state.starred ? 'unstar' : 'star', ICON.file, toggleStar);
      add('Repository', 'Repository settings', '', ICON.rename, openRepoSettings);
      add('Repository', 'New issue', '', ISSUE_OPEN, openNewIssue);
      add('Repository', 'Create branch…', '', ICON.rename, openNewBranch);
      add('Repository', 'Delete repository', 'danger', ICON.trash, askDeleteRepo);
    }
    add('App', 'New repository', '', ICON.dir, function () {
      showRepos();
      $('#newRepoBtn').click();
    });
    add('App', 'Switch theme (system / light / dark)', currentTheme(), ICON.file, cycleTheme);
    add('App', 'Sign out', '', ICON.trash, function () { signOut(false); });
    return list;
  }

  function openPalette() {
    paletteState.open = true;
    $('#paletteInput').value = '';
    $('#paletteDialog').showModal();
    renderPalette('');
    if (state.repo && !state.tree) {
      loadTree().then(function () {
        if (paletteState.open) renderPalette($('#paletteInput').value);
      }).catch(function () {});
    }
    setTimeout(function () { $('#paletteInput').focus(); }, 30);
  }

  function closePalette() {
    paletteState.open = false;
    if ($('#paletteDialog').open) $('#paletteDialog').close();
  }

  function renderPalette(q) {
    var query = (q || '').trim().toLowerCase();
    var items = paletteItems();
    if (state.repo && state.tree) {
      state.tree.filter(function (e) { return e.type === 'blob'; }).slice(0, 400).forEach(function (e) {
        items.push({
          group: 'Files', label: e.path, hint: fmtSize(e.size), icon: ICON.file,
          run: function () { openPath(e.path); }
        });
      });
    }
    var shown = query
      ? items.filter(function (i) { return i.label.toLowerCase().indexOf(query) !== -1; })
      : items;
    shown = shown.slice(0, 60);
    paletteState.items = shown;
    paletteState.index = 0;
    var box = $('#paletteList');
    if (!shown.length) {
      box.innerHTML = '<div class="palette-empty">No command matches "' + esc(q) + '".</div>';
      return;
    }
    var html = '';
    var lastGroup = '';
    shown.forEach(function (item, i) {
      if (item.group !== lastGroup) { html += '<div class="palette-group">' + esc(item.group) + '</div>'; lastGroup = item.group; }
      html += '<div class="palette-item' + (i === 0 ? ' is-active' : '') + '" data-i="' + i + '" role="option">' +
        '<span class="pi-icon">' + item.icon + '</span><span>' + esc(item.label) + '</span>' +
        (item.hint ? '<span class="pi-hint">' + esc(item.hint) + '</span>' : '') + '</div>';
    });
    box.innerHTML = html;
    $$('.palette-item', box).forEach(function (el) {
      el.addEventListener('mouseenter', function () { setPaletteIndex(Number(el.dataset.i)); });
      el.addEventListener('click', function () { runPalette(Number(el.dataset.i)); });
    });
  }

  function setPaletteIndex(i) {
    paletteState.index = i;
    $$('.palette-item', $('#paletteList')).forEach(function (el) {
      el.classList.toggle('is-active', Number(el.dataset.i) === i);
    });
    var active = $('#paletteList .palette-item.is-active');
    if (active && active.scrollIntoView) active.scrollIntoView({ block: 'nearest' });
  }

  function runPalette(i) {
    var item = paletteState.items[i];
    if (!item) return;
    closePalette();
    setTimeout(function () {
      try { item.run(); } catch (err) { fail(err, 'palette'); }
    }, 10);
  }

  function paletteKey(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setPaletteIndex(Math.min(paletteState.index + 1, paletteState.items.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setPaletteIndex(Math.max(paletteState.index - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(paletteState.index); }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  }

  var IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');

  /* ---------------- wiring ---------------- */

  function wire() {
    $('#themeBtn').addEventListener('click', cycleTheme);
    $('#deleteAll').addEventListener('click', deleteAllFiles);
    $('#pickAll').addEventListener('change', function () {
      var on = this.checked;
      $$('.file-row .pick').forEach(function (c) { c.checked = on; });
      updateSelection();
    });
    $$('#selBar [data-bulk]').forEach(function (b) {
      b.addEventListener('click', function () { bulk(b.dataset.bulk); });
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () { if (currentTheme() === 'system') applyTheme('system'); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
    }

    $('#brandLink').addEventListener('click', function (e) {
      e.preventDefault();
      if (state.user) showRepos();
    });

    $('#loginForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var val = $('#tokenInput').value.trim();
      var err = $('#loginErr');
      err.hidden = true;
      if (!val) { err.textContent = 'Paste a token first.'; err.hidden = false; return; }
      var btn = $('#loginBtn');
      busy(btn, true, 'Checking…');
      try {
        await signIn(val);
        toast('Signed in as ' + (state.user.name || state.user.login) + '.');
      } catch (ex) {
        state.token = '';
        GH.setToken('');
        try { localStorage.removeItem(LS.token); sessionStorage.removeItem(LS.token); } catch (e2) {}
        err.textContent = ex.status === 401 ? 'GitHub rejected that token. Check that it is complete and not expired.' : ex.message;
        err.hidden = false;
      } finally {
        busy(btn, false);
      }
    });

    $('#toggleToken').addEventListener('click', function () {
      var i = $('#tokenInput');
      var show = i.type === 'password';
      i.type = show ? 'text' : 'password';
      this.textContent = show ? 'Hide' : 'Show';
    });

    $('#signOut').addEventListener('click', function () { signOut(false); });

    $('#repoFilter').addEventListener('input', renderRepos);
    $('#newRepoBtn').addEventListener('click', function () {
      $('#nrName').value = '';
      $('#nrDesc').value = '';
      $('#nrInit').checked = true;
      document.querySelector('input[name="nrVis"][value="public"]').checked = true;
      $('#nrErr').hidden = true;
      $('#newRepoDialog').showModal();
      setTimeout(function () { $('#nrName').focus(); }, 60);
    });
    $('#newRepoForm').addEventListener('submit', function (e) { e.preventDefault(); createRepo(); });

    $('#repoList').addEventListener('click', function (e) {
      var item = e.target.closest('.repo-item');
      if (!item) return;
      if (e.target.closest('[data-open]') || !e.target.closest('a')) {
        e.preventDefault();
        openRepo(item.dataset.repo);
      }
    });

    $('#backToRepos').addEventListener('click', showRepos);
    $('#repoDeleteBtn').addEventListener('click', askDeleteRepo);
    $('#starBtn').addEventListener('click', toggleStar);
    $('#downloadRepoBtn').addEventListener('click', downloadRepoZip);
    $('#repoSettingsBtn').addEventListener('click', openRepoSettings);
    $('#repoSettingsForm').addEventListener('submit', function (e) { e.preventDefault(); saveRepoSettings(); });
    $('#issuesReload').addEventListener('click', loadIssues);
    $('#issueState').addEventListener('change', loadIssues);
    $('#newIssueBtn').addEventListener('click', openNewIssue);
    $('#newIssueForm').addEventListener('submit', function (e) { e.preventDefault(); createIssue(); });
    $('#issueBack').addEventListener('click', function () {
      $('#issueDetail').hidden = true;
      $('#issueListBox').hidden = false;
    });
    $('#issueCommentBtn').addEventListener('click', commentOnIssue);
    $('#issueToggle').addEventListener('click', toggleIssueState);
    $('#edHistory').addEventListener('click', function () {
      if (state.editing && state.editing.path) openHistory(state.editing.path);
    });
    $('#paletteBtn').addEventListener('click', openPalette);
    var keyLabel = $('#paletteKey');
    if (keyLabel && !IS_MAC) keyLabel.textContent = 'Ctrl K';
    $('#paletteInput').addEventListener('input', function () { renderPalette(this.value); });
    $('#paletteInput').addEventListener('keydown', paletteKey);
    window.addEventListener('unhandledrejection', function (e) {
      if (e.reason && e.reason.name === 'ApiError') { fail(e.reason, 'unhandled'); e.preventDefault(); }
    });
    $('#cloneBtn').addEventListener('click', function () {
      copyText('https://github.com/' + repoFull() + '.git').then(function () {
        toast('Clone URL copied.');
      }).catch(fail);
    });

    $$('.UnderlineNav-item').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });

    $('#branchBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu($('#branchMenu'), this);
    });
    $('#branchList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-branch]');
      if (b) switchBranch(b.dataset.branch);
    });
    $('#newBranchBtn').addEventListener('click', openNewBranch);
    $('#newBranchForm').addEventListener('submit', function (e) { e.preventDefault(); createNewBranch(); });

    $('#addFileBtn').addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu($('#addFileMenu'), this);
    });
    $('#addFileMenu').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      closeMenus();
      if (b.dataset.act === 'newfile') openNewFile();
      if (b.dataset.act === 'newfolder') openNewFolder();
      if (b.dataset.act === 'upload') switchTab('upload');
    });

    $('#pathFilter').addEventListener('input', renderFiles);

    $('#newFileForm').addEventListener('submit', function (e) { e.preventDefault(); createNewFile(); });
    $('#newFolderForm').addEventListener('submit', function (e) { e.preventDefault(); createNewFolder(); });

    $('#cfInput').addEventListener('input', function () {
      $('#cfSubmit').disabled = !confirmCtx || !confirmCtx.expect || this.value.trim() !== confirmCtx.expect;
    });
    $('#cfSubmit').addEventListener('click', runConfirm);
    $('#confirmDialog').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !$('#cfSubmit').disabled) { e.preventDefault(); runConfirm(); }
    });

    /* upload */
    var dz = $('#dropzone');
    $('#pickFiles').addEventListener('click', function (e) { e.stopPropagation(); $('#filesInput').click(); });
    $('#pickFolder').addEventListener('click', function (e) { e.stopPropagation(); $('#folderInput').click(); });
    $('#pickZip').addEventListener('click', function (e) { e.stopPropagation(); $('#zipInput').click(); });
    dz.addEventListener('click', function () { $('#filesInput').click(); });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#filesInput').click(); }
    });
    $('#filesInput').addEventListener('change', function () { if (this.files.length) stageFiles(this.files); this.value = ''; });
    $('#folderInput').addEventListener('change', function () { if (this.files.length) stageFiles(this.files); this.value = ''; });
    $('#zipInput').addEventListener('change', function () { if (this.files[0]) stageZip(this.files[0]); });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('is-over'); });
    });
    ['dragleave', 'dragend'].forEach(function (ev) {
      dz.addEventListener(ev, function () { dz.classList.remove('is-over'); });
    });
    dz.addEventListener('drop', function (e) {
      e.preventDefault();
      e.stopPropagation();
      dragDepth = 0;
      showDropOverlay(false);
      dz.classList.remove('is-over');
      if (e.dataTransfer) handleDrop(e.dataTransfer);
    });

    window.addEventListener('dragenter', function (e) {
      if (!e.dataTransfer || Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') === -1) return;
      dragDepth++;
      if (state.repo) showDropOverlay(true);
    });
    window.addEventListener('dragleave', function () {
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) showDropOverlay(false);
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) {
      e.preventDefault();
      dragDepth = 0;
      showDropOverlay(false);
      if (!state.repo) { toast('Open a repository first, then drop files anywhere.', 'warn'); return; }
      if (!e.dataTransfer) return;
      if (!$('#uploadTarget').value.trim() && state.path) $('#uploadTarget').value = state.path;
      switchTab('upload');
      handleDrop(e.dataTransfer);
    });

    $('#stripRoot').addEventListener('change', renderStaging);
    $('#uploadTarget').addEventListener('input', renderStaging);
    $('#clearStage').addEventListener('click', function () { setStaging([], []); });
    $('#doUpload').addEventListener('click', doUpload);

    /* extract */

    /* commits */
    $('#commitsReload').addEventListener('click', function () { loadCommits(true); });
    $('#loadMoreCommits').addEventListener('click', function () { state.commitPage++; loadCommits(false); });

    /* search */
    $('#searchForm').addEventListener('submit', function (e) { e.preventDefault(); runSearch(); });

    /* editor */
    $('#edSave').addEventListener('click', saveEditor);
    $('#edCopy').addEventListener('click', function () {
      if (!state.editing || !state.editing.path) return toast('Open a file first.', 'warn');
      copyText(ed ? ed.getText() : '').then(function () { toast('Copied the whole file.'); }).catch(fail);
    });
    $('#edDownload').addEventListener('click', function () {
      if (state.editing && state.editing.path) downloadPath(state.editing.path);
    });
    $('#edRename').addEventListener('click', function () {
      if (!state.editing || !state.editing.path) return;
      var p = state.editing.path;
      $('#editorDialog').close();
      revealAndRename(p, false);
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if ($('#paletteDialog').open) closePalette(); else openPalette();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 's' && $('#editorDialog').open) {
        e.preventDefault();
        saveEditor();
      }
      if (e.key === 'Escape') closeMenus();
    });

    $$('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.closest('dialog');
        if (d) d.close();
      });
    });

    document.addEventListener('click', function (e) {
      if (!e.target.closest('.dropdown')) closeMenus();
    });
  }

  Object.assign(window.HH, {
    renderBanner: renderBanner, loadStar: loadStar, toggleStar: toggleStar,
    openRepoSettings: openRepoSettings, saveRepoSettings: saveRepoSettings,
    downloadRepoZip: downloadRepoZip, loadIssues: loadIssues, openIssue: openIssue,
    createIssue: createIssue, commentOnIssue: commentOnIssue, toggleIssueState: toggleIssueState,
    openHistory: openHistory, openPalette: openPalette, closePalette: closePalette,
    renderPalette: renderPalette, runPalette: runPalette, 
    LOGO_SVG: LOGO_SVG
  });

  /* ---------------- boot ---------------- */

  async function boot() {
    applyTheme(currentTheme());
    wire();
    var saved = '';
    try { saved = sessionStorage.getItem(LS.token) || localStorage.getItem(LS.token) || ''; } catch (e) {}
    if (!saved) { showLogin(); return; }
    GH.setToken(saved);
    try {
      var res = await GH.getUser();
      state.token = saved;
      state.user = res.user;
      state.scopes = res.scopes;
      showApp();
      await loadRepos();
      var last = '';
      try { last = localStorage.getItem(LS.lastRepo) || ''; } catch (e) {}
      if (last && state.repos.some(function (r) { return r.full_name === last; })) {
        openRepo(last);
      } else {
        showRepos();
      }
    } catch (err) {
      GH.setToken('');
      try { localStorage.removeItem(LS.token); sessionStorage.removeItem(LS.token); } catch (e) {}
      showLogin(err.status === 401 ? 'The saved token expired. Paste a new one.' : err.message);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
