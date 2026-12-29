/* GitHub REST wrapper — every request goes from the browser to api.github.com */
window.GH = (function () {
  'use strict';

  var API = 'https://api.github.com';
  var token = '';
  var lastRate = null;

  function ApiError(status, message, data) {
    var e = new Error(message);
    e.name = 'ApiError';
    e.status = status;
    e.data = data || null;
    return e;
  }

  function setToken(t) { token = t || ''; }
  function getToken() { return token; }
  function rate() { return lastRate; }

  function readRate(h) {
    if (!h || !h.get) return lastRate;
    var limit = h.get('x-ratelimit-limit');
    if (!limit) return lastRate;
    lastRate = {
      limit: Number(limit),
      remaining: Number(h.get('x-ratelimit-remaining')),
      reset: Number(h.get('x-ratelimit-reset')) * 1000
    };
    return lastRate;
  }

  function repoPath(full) {
    return String(full).split('/').map(encodeURIComponent).join('/');
  }
  function encPath(p) {
    return String(p).split('/').map(encodeURIComponent).join('/');
  }

  function describe(status, data) {
    var serverMsg = data && data.message ? String(data.message) : '';
    if (status === 401) return 'This token is invalid or expired. Sign out and paste a new one.';
    if (status === 403 && /not accessible/i.test((data && data.message) || '')) {
      return 'Your token is not allowed to do this. On GitHub, edit the token: give it access to this repository and set Contents, Administration, Issues and Workflows to Read and write.';
    }
    if (status === 403) {
      if (lastRate && lastRate.remaining === 0) {
        return 'GitHub rate limit reached. It resets at ' + whenReset(lastRate.reset) + '.';
      }
      if (/secondary rate limit/i.test(serverMsg)) return 'GitHub asked to slow down (secondary rate limit). Try again in a minute.';
      return 'The token lacks permission for this action' + (serverMsg ? ' (' + serverMsg + ')' : '') + '.';
    }
    if (status === 404) return 'Not found. Check the repository name and that the token can reach it.';
    if (status === 409) return 'The repository is empty, or the branch moved while working. Reload and try again.';
    if (status === 422) {
      var extra = '';
      if (data && data.errors && data.errors.length) {
        extra = data.errors.map(function (e) { return e.message || e.code || ''; }).filter(Boolean).join('; ');
      }
      return 'GitHub rejected this: ' + (serverMsg || 'invalid data') + (extra ? ' — ' + extra : '');
    }
    if (status === 451) return 'Content unavailable for legal reasons.';
    if (status >= 500) return 'GitHub had a temporary problem. Try again shortly.';
    return 'Request failed (' + status + ')' + (serverMsg ? ': ' + serverMsg : '');
  }

  function whenReset(ms) {
    if (!ms) return 'soon';
    try {
      return new Intl.DateTimeFormat('en', { hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
    } catch (e) { return 'soon'; }
  }

  async function request(method, path, body, opts) {
    opts = opts || {};
    var headers = {
      'Accept': opts.accept || 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) headers['Authorization'] = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    var res;
    try {
      res = await fetch(API + path, {
        method: method,
        headers: headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store'
      });
    } catch (err) {
      throw ApiError(0, 'Could not reach GitHub. Check your connection and try again.', null);
    }

    readRate(res.headers);
    if (opts.onRate) opts.onRate(lastRate);

    var text = await res.text();
    var data = null;
    if (text) {
      try { data = JSON.parse(text); } catch (err) { data = { message: text }; }
    }
    if (!res.ok) throw ApiError(res.status, describe(res.status, data), data);
    return { data: data, headers: res.headers };
  }

  function bytesToBase64(bytes) {
    var s = '';
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(s);
  }

  function base64ToBytes(b64) {
    var bin = atob(String(b64).replace(/[\r\n\s]/g, ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function pool(items, limit, fn) {
    var queue = items.slice();
    var firstErr = null;
    var workers = [];
    var size = Math.min(limit, Math.max(1, items.length));
    for (var w = 0; w < size; w++) {
      workers.push((async function () {
        while (queue.length) {
          if (firstErr) return;
          var item = queue.shift();
          try { await fn(item); } catch (err) { if (!firstErr) firstErr = err; }
        }
      })());
    }
    await Promise.all(workers);
    if (firstErr) throw firstErr;
  }

  /* ---------- user & repos ---------- */

  async function getUser() {
    var r = await request('GET', '/user');
    return {
      user: r.data,
      scopes: (r.headers.get('x-oauth-scopes') || '').trim(),
      tokenType: (r.headers.get('x-github-authentication-token-type') || '').trim()
    };
  }

  async function listRepos(onPage) {
    var all = [];
    for (var page = 1; page <= 5; page++) {
      var r = await request('GET', '/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member&page=' + page);
      all = all.concat(r.data);
      if (onPage) onPage(all.length);
      if (r.data.length < 100) break;
    }
    return all;
  }

  function getRepo(full) {
    return request('GET', '/repos/' + repoPath(full)).then(function (r) { return r.data; });
  }

  function createRepo(o) {
    return request('POST', '/user/repos', {
      name: o.name,
      description: o.description || '',
      private: !!o.private,
      auto_init: !!o.autoInit
    }).then(function (r) { return r.data; });
  }

  function deleteRepo(full) {
    return request('DELETE', '/repos/' + repoPath(full)).then(function () { return true; });
  }

  /** Rename, re-describe or change the visibility of a repository. */
  function updateRepo(full, o) {
    var body = {};
    if (o.name !== undefined) body.name = o.name;
    if (o.description !== undefined) body.description = o.description;
    if (o.private !== undefined) body.private = !!o.private;
    return request('PATCH', '/repos/' + repoPath(full), body).then(function (r) { return r.data; });
  }

  /** true when the signed-in user has starred this repository. */
  async function getStar(full) {
    try {
      await request('GET', '/user/starred/' + repoPath(full));
      return true;
    } catch (err) {
      if (err.status === 404) return false;
      throw err;
    }
  }

  function setStar(full, on) {
    return request(on ? 'PUT' : 'DELETE', '/user/starred/' + repoPath(full))
      .then(function () { return !!on; });
  }

  /* ---------- issues ---------- */

  function mapIssue(i) {
    return {
      number: i.number,
      title: i.title,
      body: i.body || '',
      state: i.state,
      user: (i.user && i.user.login) || 'unknown',
      avatar: i.user && i.user.avatar_url,
      comments: i.comments || 0,
      created: i.created_at,
      updated: i.updated_at,
      url: i.html_url,
      labels: (i.labels || []).map(function (l) { return typeof l === 'string' ? l : l.name; })
    };
  }

  async function listIssues(full, o) {
    o = o || {};
    var q = '?state=' + (o.state || 'open') + '&per_page=' + (o.perPage || 30) + '&page=' + (o.page || 1);
    var r = await request('GET', '/repos/' + repoPath(full) + '/issues' + q);
    return (r.data || []).filter(function (i) { return !i.pull_request; }).map(mapIssue);
  }

  function createIssue(full, o) {
    return request('POST', '/repos/' + repoPath(full) + '/issues', {
      title: o.title,
      body: o.body || ''
    }).then(function (r) { return mapIssue(r.data); });
  }

  function setIssueState(full, number, stateName) {
    return request('PATCH', '/repos/' + repoPath(full) + '/issues/' + number, { state: stateName })
      .then(function (r) { return mapIssue(r.data); });
  }

  async function listComments(full, number) {
    var r = await request('GET', '/repos/' + repoPath(full) + '/issues/' + number + '/comments?per_page=100');
    return (r.data || []).map(function (c) {
      return {
        id: c.id,
        body: c.body || '',
        user: (c.user && c.user.login) || 'unknown',
        avatar: c.user && c.user.avatar_url,
        created: c.created_at,
        url: c.html_url
      };
    });
  }

  function addComment(full, number, body) {
    return request('POST', '/repos/' + repoPath(full) + '/issues/' + number + '/comments', { body: body })
      .then(function (r) { return r.data; });
  }

  /* ---------- raw blobs (for whole-repo downloads) ---------- */

  async function getBlob(full, sha) {
    var r = await request('GET', '/repos/' + repoPath(full) + '/git/blobs/' + sha);
    if (r.data && r.data.encoding === 'base64') return base64ToBytes(r.data.content);
    return new Uint8Array(0);
  }

  /* ---------- branches & git data ---------- */

  async function listBranches(full) {
    var out = [];
    for (var page = 1; page <= 3; page++) {
      var r = await request('GET', '/repos/' + repoPath(full) + '/branches?per_page=100&page=' + page);
      out = out.concat(r.data);
      if (r.data.length < 100) break;
    }
    return out;
  }

  async function getHead(full, branch) {
    try {
      var r = await request('GET', '/repos/' + repoPath(full) + '/git/ref/heads/' + encodeURIComponent(branch));
      var sha = r.data.object.sha;
      var c = await request('GET', '/repos/' + repoPath(full) + '/git/commits/' + sha);
      return { commit: sha, tree: c.data.tree.sha };
    } catch (err) {
      if (err.status === 409 || err.status === 404) return null;
      throw err;
    }
  }

  async function createBranch(full, name, fromSha) {
    return request('POST', '/repos/' + repoPath(full) + '/git/refs', {
      ref: 'refs/heads/' + name,
      sha: fromSha
    }).then(function (r) { return r.data; });
  }

  async function listAllBlobs(full, treeSha, onCount) {
    var out = [];
    var queue = [{ sha: treeSha, prefix: '' }];
    var guard = 0;
    while (queue.length) {
      if (++guard > 1000) throw new Error('This tree is too large to walk here.');
      var node = queue.shift();
      var r = await request('GET', '/repos/' + repoPath(full) + '/git/trees/' + node.sha);
      var list = r.data.tree || [];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        if (e.type === 'blob') out.push({ path: node.prefix + e.path, mode: e.mode || '100644', sha: e.sha, size: e.size });
        else if (e.type === 'tree') queue.push({ sha: e.sha, prefix: node.prefix + e.path + '/' });
      }
      if (onCount) onCount(out.length);
    }
    return out;
  }

  /** Full recursive tree; falls back to a walk when GitHub truncates it. */
  async function listTree(full, ref) {
    var r = await request('GET', '/repos/' + repoPath(full) + '/git/trees/' + encodeURIComponent(ref) + '?recursive=1');
    if (r.data.truncated) {
      var head = await getHead(full, ref);
      if (!head) return [];
      return listAllBlobs(full, head.tree);
    }
    return (r.data.tree || []).map(function (e) {
      return { path: e.path, type: e.type, mode: e.mode, sha: e.sha, size: e.size };
    });
  }

  /**
   * One commit for a mixed set of writes and deletions.
   * puts: [{ path, bytes } | { path, sha }]   dels: [path]
   */
  async function commitChanges(full, o) {
    var onProgress = o.onProgress || function () {};
    var puts = o.puts || [];
    var dels = o.dels || [];
    if (!puts.length && !dels.length) throw new Error('Nothing to commit.');

    onProgress({ step: 'ref', pct: 3, text: 'Resolving branch…' });
    var repo = await getRepo(full);
    var branch = o.branch || repo.default_branch;
    var head = await getHead(full, branch);

    // A brand-new repository has no commits, and GitHub refuses blobs and trees until it has one.
    if (!head && puts.length) {
      try {
        await request('PUT', '/repos/' + repoPath(full) + '/contents/.gitkeep', { message: 'Initialize repository', content: '' });
      } catch (err) {
        if (err.status !== 422) throw err;
      }
      branch = repo.default_branch;
      head = await getHead(full, branch);
      if (!head) throw new Error('Could not initialize the empty repository. Try again.');
      if (!puts.some(function (f) { return f.path === '.gitkeep'; })) dels = dels.concat('.gitkeep');
    }

    var entries = [];
    var done = 0;
    var total = puts.length;

    onProgress({ step: 'blobs', pct: 6, text: 'Uploading 0 / ' + total + ' files…' });
    await pool(puts, 6, async function (f) {
      if (f.sha) {
        entries.push({ path: f.path, mode: f.mode || '100644', type: 'blob', sha: f.sha });
      } else {
        var bytes = await f.bytes();
        var blob = await request('POST', '/repos/' + repoPath(full) + '/git/blobs', {
          content: bytesToBase64(bytes),
          encoding: 'base64'
        });
        entries.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.data.sha });
      }
      done++;
      onProgress({ step: 'blobs', path: f.path, pct: 6 + Math.round((done / Math.max(1, total)) * 74), text: 'Uploading ' + done + ' / ' + total + ' — ' + f.path });
    });

    dels.forEach(function (p) {
      entries.push({ path: p, mode: '100644', type: 'blob', sha: null });
    });
    entries.sort(function (a, b) { return a.path < b.path ? -1 : a.path > b.path ? 1 : 0; });

    onProgress({ step: 'tree', pct: 84, text: 'Building tree…' });
    var treeBody = { tree: entries };
    if (head) treeBody.base_tree = head.tree;
    // GitHub rejects a tree request that removes every file, so use git's empty tree instead.
    var emptied = false;
    if (head && !puts.length) {
      var now = (await request('GET', '/repos/' + repoPath(full) + '/git/trees/' + head.tree + '?recursive=1')).data;
      var gone = new Set(dels);
      emptied = !now.truncated && now.tree.every(function (e) { return e.type === 'tree' || gone.has(e.path); });
    }
    var tree = emptied
      ? { data: { sha: '4b825dc642cb6eb9a060e54bf8d69288fbee4904' } }
      : await request('POST', '/repos/' + repoPath(full) + '/git/trees', treeBody);

    onProgress({ step: 'commit', pct: 91, text: 'Creating commit…' });
    var commitBody = { message: o.message || 'Update files', tree: tree.data.sha };
    if (head) commitBody.parents = [head.commit];
    var commit = await request('POST', '/repos/' + repoPath(full) + '/git/commits', commitBody);

    onProgress({ step: 'push', pct: 96, text: 'Updating branch…' });
    if (head) {
      await request('PATCH', '/repos/' + repoPath(full) + '/git/refs/heads/' + encodeURIComponent(branch), {
        sha: commit.data.sha,
        force: false
      });
    } else {
      await request('POST', '/repos/' + repoPath(full) + '/git/refs', {
        ref: 'refs/heads/' + branch,
        sha: commit.data.sha
      });
    }

    onProgress({ step: 'done', pct: 100, text: 'Done.' });
    return {
      commit: commit.data.sha,
      branch: branch,
      url: 'https://github.com/' + full + '/commit/' + commit.data.sha,
      written: puts.length,
      deleted: dels.length
    };
  }

  async function deleteAllFiles(full, o) {
    o = o || {};
    var repo = await getRepo(full);
    var branch = o.branch || repo.default_branch;
    var head = await getHead(full, branch);
    if (!head) throw new Error('This repository is already empty.');
    var blobs = await listAllBlobs(full, head.tree, o.onCount);
    if (!blobs.length) throw new Error('There are no files to delete.');
    return commitChanges(full, {
      branch: branch,
      message: o.message || 'Delete all files',
      dels: blobs.map(function (b) { return b.path; }),
      onProgress: o.onProgress
    });
  }

  /* ---------- contents ---------- */

  async function listContents(full, path, ref) {
    var q = ref ? '?ref=' + encodeURIComponent(ref) : '';
    var p = path ? '/' + encPath(path) : '';
    try {
      var r = await request('GET', '/repos/' + repoPath(full) + '/contents' + p + q);
      return Array.isArray(r.data) ? r.data : [r.data];
    } catch (err) {
      if (err.status === 404) return [];
      throw err;
    }
  }

  async function getFile(full, path, ref) {
    var q = ref ? '?ref=' + encodeURIComponent(ref) : '';
    var r = await request('GET', '/repos/' + repoPath(full) + '/contents/' + encPath(path) + q);
    var f = r.data;
    if (Array.isArray(f)) throw new Error('That path is a folder, not a file.');
    var bytes = null;
    if (f.content && f.encoding === 'base64') bytes = base64ToBytes(f.content);
    return {
      path: f.path,
      name: f.name,
      sha: f.sha,
      size: f.size,
      bytes: bytes,
      htmlUrl: f.html_url,
      downloadUrl: f.download_url
    };
  }

  /** Raw bytes for any file, including files over 1 MB. */
  async function getRawFile(full, path, ref) {
    var q = ref ? '?ref=' + encodeURIComponent(ref) : '';
    var res = await fetch(API + '/repos/' + repoPath(full) + '/contents/' + encPath(path) + q, {
      headers: {
        'Authorization': 'Bearer ' + token,
        'Accept': 'application/vnd.github.raw'
      },
      cache: 'no-store'
    });
    if (!res.ok) {
      var msg = '';
      try { msg = (await res.json()).message; } catch (e) {}
      throw ApiError(res.status, describe(res.status, msg ? { message: msg } : null), null);
    }
    var buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }

  function putFile(full, o) {
    var body = { message: o.message || 'Update file', content: bytesToBase64(o.bytes) };
    if (o.sha) body.sha = o.sha;
    if (o.branch) body.branch = o.branch;
    return request('PUT', '/repos/' + repoPath(full) + '/contents/' + encPath(o.path), body)
      .then(function (r) { return r.data; });
  }

  function deleteFile(full, o) {
    var body = { message: o.message || 'Delete file', sha: o.sha };
    if (o.branch) body.branch = o.branch;
    return request('DELETE', '/repos/' + repoPath(full) + '/contents/' + encPath(o.path), body)
      .then(function (r) { return r.data; });
  }

  /* ---------- commits ---------- */

  async function listCommits(full, o) {
    o = o || {};
    var q = '?per_page=' + (o.perPage || 30) + '&page=' + (o.page || 1);
    if (o.branch) q += '&sha=' + encodeURIComponent(o.branch);
    if (o.path) q += '&path=' + encodeURIComponent(o.path);
    var r = await request('GET', '/repos/' + repoPath(full) + '/commits' + q);
    return r.data.map(function (c) {
      return {
        sha: c.sha,
        shortSha: c.sha.slice(0, 7),
        message: (c.commit.message || '').split('\n')[0],
        body: c.commit.message || '',
        author: (c.author && c.author.login) || (c.commit.author && c.commit.author.name) || 'unknown',
        avatar: c.author && c.author.avatar_url,
        date: c.commit.author && c.commit.author.date,
        url: c.html_url
      };
    });
  }

  async function getCommit(full, sha) {
    var r = await request('GET', '/repos/' + repoPath(full) + '/commits/' + sha);
    return {
      sha: r.data.sha,
      files: (r.data.files || []).map(function (f) {
        return { filename: f.filename, status: f.status, additions: f.additions, deletions: f.deletions, previous: f.previous_filename };
      }),
      stats: r.data.stats || null
    };
  }

  /* ---------- search ---------- */

  async function searchCode(full, q) {
    var query = encodeURIComponent(q + ' repo:' + full);
    var r = await request('GET', '/search/code?per_page=30&q=' + query);
    return {
      total: r.data.total_count,
      items: (r.data.items || []).map(function (i) {
        return { path: i.path, sha: i.sha, url: i.html_url };
      })
    };
  }

  return {
    setToken: setToken,
    getToken: getToken,
    rate: rate,
    ApiError: ApiError,
    getUser: getUser,
    listRepos: listRepos,
    getRepo: getRepo,
    createRepo: createRepo,
    deleteRepo: deleteRepo,
    updateRepo: updateRepo,
    getStar: getStar,
    setStar: setStar,
    listIssues: listIssues,
    createIssue: createIssue,
    setIssueState: setIssueState,
    listComments: listComments,
    addComment: addComment,
    getBlob: getBlob,
    listBranches: listBranches,
    getHead: getHead,
    createBranch: createBranch,
    listAllBlobs: listAllBlobs,
    listTree: listTree,
    commitChanges: commitChanges,
    deleteAllFiles: deleteAllFiles,
    listContents: listContents,
    getFile: getFile,
    getRawFile: getRawFile,
    putFile: putFile,
    deleteFile: deleteFile,
    listCommits: listCommits,
    getCommit: getCommit,
    searchCode: searchCode,
    bytesToBase64: bytesToBase64,
    base64ToBytes: base64ToBytes
  };
})();
