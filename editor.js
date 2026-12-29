/* Light syntax highlighting + a line-numbered editor layer */
window.Editor = (function () {
  'use strict';

  var MAX_HIGHLIGHT = 200000; // characters; bigger files are shown plain

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  var KW_JS = 'break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|finally|for|from|function|get|if|import|in|instanceof|let|new|of|return|set|static|super|switch|this|throw|try|typeof|var|void|while|with|yield|async|await|interface|type|enum|implements|public|private|protected|readonly|as|namespace|declare|abstract';
  var KW_PY = 'def|class|import|from|return|if|elif|else|for|while|try|except|finally|with|as|lambda|pass|raise|yield|global|nonlocal|assert|del|not|and|or|in|is|async|await|self';
  var KW_SH = 'if|then|else|elif|fi|for|while|do|done|case|esac|function|echo|export|local|return|exit|set|source';

  var RULES = {
    js: [
      ['com', /\/\*[\s\S]*?\*\/|\/\/[^\n]*/y],
      ['str', /`(?:\\[\s\S]|[^\\`])*`|"(?:\\[\s\S]|[^\\"\n])*"|'(?:\\[\s\S]|[^\\'\n])*'/y],
      ['num', /\b(?:0[xX][\da-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|\b(?:true|false|null|undefined|NaN|Infinity)\b/y],
      ['kw', new RegExp('\\b(?:' + KW_JS + ')\\b', 'y')],
      ['fn', /\b[A-Za-z_$][\w$]*(?=\s*\()/y],
      ['punc', /[{}()[\]]/y]
    ],
    json: [
      ['str', /"(?:\\[\s\S]|[^\\"\n])*"/y],
      ['num', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b(?:true|false|null)\b/y],
      ['punc', /[{}[\],:]/y]
    ],
    html: [
      ['com', /<!--[\s\S]*?-->/y],
      ['kw', /<!DOCTYPE[^>]*>/iy],
      ['tag', /<\/?[A-Za-z][\w:-]*/y],
      ['attr', /\s[A-Za-z_:][-\w:.]*(?==)/y],
      ['str', /"[^"]*"|'[^']*'/y],
      ['punc', /\/?>/y]
    ],
    css: [
      ['com', /\/\*[\s\S]*?\*\//y],
      ['str', /"[^"]*"|'[^']*'/y],
      ['kw', /@[\w-]+/y],
      ['num', /#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr|pt)?\b/y],
      ['attr', /[-a-zA-Z]+(?=\s*:)/y],
      ['punc', /[{}();:,]/y]
    ],
    md: [
      ['str', /```[\s\S]*?```|`[^`\n]*`/y],
      ['kw', /^#{1,6} .*$/my],
      ['fn', /\*\*[^*\n]+\*\*|__[^_\n]+__/y],
      ['attr', /\[[^\]\n]*\]\([^)\n]*\)/y],
      ['punc', /^\s*[-*+] /my]
    ],
    py: [
      ['com', /#[^\n]*/y],
      ['str', /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^\\"\n])*"|'(?:\\[\s\S]|[^\\'\n])*'/y],
      ['num', /\b\d+(?:\.\d+)?\b|\b(?:True|False|None)\b/y],
      ['kw', new RegExp('\\b(?:' + KW_PY + ')\\b', 'y')],
      ['fn', /@[\w.]+|\b[A-Za-z_]\w*(?=\s*\()/y],
      ['punc', /[{}()[\]:]/y]
    ],
    yml: [
      ['com', /#[^\n]*/y],
      ['str', /"[^"\n]*"|'[^'\n]*'/y],
      ['attr', /^[\s-]*[\w.$-]+(?=\s*:)/my],
      ['num', /\b\d+(?:\.\d+)?\b|\b(?:true|false|null|yes|no)\b/y],
      ['punc', /[-:{}[\]]/y]
    ],
    sh: [
      ['com', /#[^\n]*/y],
      ['str', /"(?:\\[\s\S]|[^\\"\n])*"|'[^'\n]*'/y],
      ['num', /\$\{[^}]*\}|\$\w+/y],
      ['kw', new RegExp('\\b(?:' + KW_SH + ')\\b', 'y')],
      ['punc', /[{}()[\];|&]/y]
    ]
  };

  var EXT = {
    js: 'js', mjs: 'js', cjs: 'js', jsx: 'js', ts: 'js', tsx: 'js',
    json: 'json', jsonc: 'json',
    html: 'html', htm: 'html', xml: 'html', svg: 'html', vue: 'html',
    css: 'css', scss: 'css', less: 'css',
    md: 'md', markdown: 'md', mdx: 'md',
    py: 'py',
    yml: 'yml', yaml: 'yml', toml: 'yml', ini: 'yml', conf: 'yml', env: 'yml',
    sh: 'sh', bash: 'sh', zsh: 'sh'
  };

  function languageFor(path) {
    var name = String(path || '').split('/').pop();
    var ext = name.indexOf('.') === -1 ? name.toLowerCase() : name.split('.').pop().toLowerCase();
    return EXT[ext] || 'plain';
  }

  function tokenize(code, lang) {
    var rules = RULES[lang];
    if (!rules) return [{ t: '', s: code }];
    var out = [];
    var plain = '';
    var i = 0;
    var len = code.length;

    while (i < len) {
      var matched = false;
      for (var r = 0; r < rules.length; r++) {
        var re = rules[r][1];
        re.lastIndex = i;
        var m = re.exec(code);
        if (m && m.index === i && m[0].length) {
          if (plain) { out.push({ t: '', s: plain }); plain = ''; }
          out.push({ t: rules[r][0], s: m[0] });
          i += m[0].length;
          matched = true;
          break;
        }
      }
      if (!matched) { plain += code.charAt(i); i++; }
    }
    if (plain) out.push({ t: '', s: plain });
    return out;
  }

  function highlight(code, lang) {
    if (!code) return '';
    if (code.length > MAX_HIGHLIGHT || lang === 'plain') return esc(code);
    var tokens = tokenize(code, lang);
    var html = '';
    for (var i = 0; i < tokens.length; i++) {
      var tk = tokens[i];
      html += tk.t ? '<span class="tok-' + tk.t + '">' + esc(tk.s) + '</span>' : esc(tk.s);
    }
    return html;
  }

  function mount(els) {
    var gutter = els.gutter;
    var code = els.code;
    var pre = els.highlight;
    var ta = els.textarea;
    var lang = 'plain';
    var lastLines = -1;

    function paintGutter(lines) {
      if (lines === lastLines) return;
      lastLines = lines;
      var html = '';
      for (var i = 1; i <= lines; i++) html += '<div>' + i + '</div>';
      gutter.innerHTML = html;
    }

    function render() {
      var text = ta.value;
      code.innerHTML = highlight(text, lang);
      paintGutter(text.split('\n').length);
      syncScroll();
    }

    function syncScroll() {
      pre.scrollTop = ta.scrollTop;
      pre.scrollLeft = ta.scrollLeft;
      gutter.scrollTop = ta.scrollTop;
    }

    ta.addEventListener('input', render);
    ta.addEventListener('scroll', syncScroll);
    ta.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') {
        e.preventDefault();
        var start = ta.selectionStart;
        var end = ta.selectionEnd;
        ta.value = ta.value.slice(0, start) + '  ' + ta.value.slice(end);
        ta.selectionStart = ta.selectionEnd = start + 2;
        render();
      }
    });

    return {
      setText: function (text, path) {
        lang = languageFor(path);
        ta.value = text;
        ta.scrollTop = 0;
        ta.scrollLeft = 0;
        lastLines = -1;
        render();
      },
      getText: function () { return ta.value; },
      setReadOnly: function (on) {
        ta.readOnly = !!on;
        ta.style.caretColor = on ? 'transparent' : '';
      },
      focus: function () { ta.focus(); },
      refresh: render
    };
  }

  return { mount: mount, highlight: highlight, languageFor: languageFor };
})();
