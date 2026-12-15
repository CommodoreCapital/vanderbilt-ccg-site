/* ==========================================================================
   CCG dashboard — "Edit site" tab.
   Loads the live site content, lets the exec board change it in a form, and
   saves it back through /api/content. Uploaded pictures go to /api/upload.
   Exposed as window.CCGAdmin.init({ getPassword, mount }).
   ========================================================================== */
(function () {
'use strict';

var data = null, mount = null, dirty = false, original = '';

var esc = function (s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
};
// Build a detached element from an HTML string. admin.js runs in its own
// scope, so it cannot borrow the dashboard's copy of this helper.
var el = function (html) {
  var t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
};

var $  = function (s, c) { return (c || mount).querySelector(s); };
var $$ = function (s, c) { return Array.prototype.slice.call((c || mount).querySelectorAll(s)); };

function imgSrc(dir, val) {
  val = String(val || '');
  if (!val) return '';
  return val.indexOf('asset:') === 0
    ? '/api/asset/' + val.slice(6).replace(/[^a-zA-Z0-9]/g, '')
    : dir + val;
}

function markDirty() {
  dirty = true;
  var b = $('#saveBar');
  if (b) b.classList.add('is-on');
}

/* ---------------- loading ---------------- */
function load() {
  mount.innerHTML = '<div class="empty">Loading the site content…</div>';
  // Only a 204 means "nothing has been saved yet", when the repo's copy is the
  // right starting point. On any other failure, stop: opening the repo's older
  // copy here would let one click of Save replace the live site with it.
  fetch('/api/content', { cache: 'no-store' })
    .then(function (r) {
      if (r.status === 200) return r.json();
      if (r.status !== 204) throw new Error('HTTP ' + r.status);
      return fetch('data/site.json').then(function (x) {
        if (!x.ok) throw new Error('HTTP ' + x.status);
        return x.json();
      });
    })
    .then(function (d) {
      data = d;
      original = JSON.stringify(d);
      render();
    })
    .catch(function (e) {
      mount.innerHTML = '<div class="setup"><strong>Could not load the current site content.</strong><br>' +
        'Editing is switched off so the live site cannot be overwritten by an older copy. ' +
        'Nothing has changed on the website. (' + esc(String(e && e.message || e)) + ')<br><br>' +
        '<button class="btn" id="retryLoad">Try again</button></div>';
      $('#retryLoad').addEventListener('click', load);
    });
}

/* ---------------- saving ---------------- */
function save(btn) {
  var msg = $('#saveMsg');
  if (data.apply.isOpen && !/^https?:\/\/\S+$/i.test(String(data.apply.url || '').trim())) {
    msg.textContent = 'Not saved: applications are set to Open but there is no form link. Add the link, or switch to Closed.';
    msg.className = 'savemsg is-bad';
    return;
  }
  btn.disabled = true; msg.textContent = 'Saving…'; msg.className = 'savemsg';
  fetch('/api/admin/content', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: data })
  }).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, status: r.status, j: j }; });
  }).then(function (res) {
    btn.disabled = false;
    if (res.ok) {
      dirty = false; original = JSON.stringify(data);
      $('#saveBar').classList.remove('is-on');
      msg.textContent = 'Saved. The website updates within about 30 seconds.';
      msg.className = 'savemsg is-good';
    } else if (res.status === 401) {
      msg.textContent = 'Your sign-in expired. Reload the page to sign in again.'; msg.className = 'savemsg is-bad';
    } else {
      msg.textContent = res.j.message || 'Could not save (' + res.status + ').'; msg.className = 'savemsg is-bad';
    }
  }).catch(function () {
    btn.disabled = false;
    msg.textContent = 'Could not reach the server.'; msg.className = 'savemsg is-bad';
  });
}

function revert(btn) {
  if (!confirm('Undo the last save and go back to the previous version of the site?')) return;
  btn.disabled = true;
  fetch('/api/admin/revert', { method: 'POST' }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
    .then(function (res) {
      btn.disabled = false;
      if (res.ok) { load(); }
      else alert(res.j.message || 'Could not undo.');
    }).catch(function () { btn.disabled = false; alert('Could not reach the server.'); });
}

/* ---------------- image upload ---------------- */
function upload(file, onDone, onErr) {
  var fd = new FormData();
  fd.append('file', file);
  fetch('/api/admin/upload', { method: 'POST', body: fd })
    .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
    .then(function (res) { res.ok ? onDone(res.j.ref) : onErr(res.j.message || 'Upload failed.'); })
    .catch(function () { onErr('Could not reach the server.'); });
}

function pickFile(onDone, accept) {
  var input = document.createElement('input');
  input.type = 'file';
  input.accept = accept || 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml';
  input.addEventListener('change', function () {
    var f = input.files && input.files[0];
    if (!f) return;
    onDone.busy && onDone.busy();
    upload(f, function (ref) { onDone(ref, f.name); },
              function (m) { alert(m); onDone.fail && onDone.fail(); });
  });
  input.click();
}
function pickImage(onDone) { pickFile(onDone); }
function pickPdf(onDone)   { pickFile(onDone, 'application/pdf'); }

/* ---------------- render ---------------- */
function render() {
  mount.innerHTML =
    '<div class="ed-tabs" role="tablist">' +
      '<button class="ed-tab is-on" data-sec="apply">Apply link</button>' +
      '<button class="ed-tab" data-sec="exec">Exec team</button>' +
      '<button class="ed-tab" data-sec="classes">Analyst classes</button>' +
      '<button class="ed-tab" data-sec="reports">Deal reports</button>' +
      '<button class="ed-tab" data-sec="slider">Logo slider</button>' +
      '<button class="ed-tab" data-sec="text">Mission &amp; FAQs</button>' +
    '</div>' +
    '<div id="edBody"></div>' +
    '<div class="savebar" id="saveBar">' +
      '<span class="savemsg" id="saveMsg">You have unsaved changes.</span>' +
      '<div class="savebar__actions">' +
        '<button class="btn--quiet toggle" id="undoBtn">Undo last save</button>' +
        '<button class="btn" id="saveBtn">Save changes</button>' +
      '</div>' +
    '</div>';

  $$('.ed-tab').forEach(function (t) {
    t.addEventListener('click', function () {
      $$('.ed-tab').forEach(function (x) { x.classList.remove('is-on'); });
      t.classList.add('is-on');
      section(t.getAttribute('data-sec'));
    });
  });
  $('#saveBtn').addEventListener('click', function () { save(this); });
  $('#undoBtn').addEventListener('click', function () { revert(this); });
  if (dirty) $('#saveBar').classList.add('is-on');
  section('apply');
}

function section(name) {
  var b = $('#edBody');
  if (name === 'apply')   return secApply(b);
  if (name === 'exec')    return secExec(b);
  if (name === 'classes') return secClasses(b);
  if (name === 'reports') return secReports(b);
  if (name === 'slider')  return secSlider(b);
  if (name === 'text')    return secText(b);
}

function field(label, value, hint, key, type) {
  return '<label class="fld"><span class="fld__l">' + esc(label) + '</span>' +
    '<input class="fld__i" type="' + (type || 'text') + '"' +
    (key ? ' data-k="' + esc(key) + '"' : '') +
    ' value="' + esc(value || '') + '">' +
    (hint ? '<span class="fld__h">' + esc(hint) + '</span>' : '') + '</label>';
}

function area(label, value, hint, key, rows) {
  return '<label class="fld"><span class="fld__l">' + esc(label) + '</span>' +
    '<textarea class="fld__i fld__t" rows="' + (rows || 3) + '" data-k="' + esc(key) + '">' +
    esc(value || '') + '</textarea>' +
    (hint ? '<span class="fld__h">' + esc(hint) + '</span>' : '') + '</label>';
}

/* Read/write data by a dotted path, so a field can bind itself: "closed.body"
   means data.apply.closed.body. */
function setPath(obj, path, value) {
  var parts = path.split('.'), o = obj;
  for (var i = 0; i < parts.length - 1; i++) {
    if (typeof o[parts[i]] !== 'object' || o[parts[i]] === null) o[parts[i]] = {};
    o = o[parts[i]];
  }
  o[parts[parts.length - 1]] = value;
}

/* Content saved before the closed screen existed has no "closed" block. */
function closedDefaults(a) {
  if (!a.closed || typeof a.closed !== 'object') a.closed = {};
  var c = a.closed;
  if (c.headline == null) c.headline = "We're between application cycles";
  if (c.body     == null) c.body     = a.closedMessage || '';
  if (c.reopens  == null) c.reopens  = '';
  if (c.ctaLabel == null) c.ctaLabel = 'Follow us on Instagram';
  if (c.ctaUrl   == null) c.ctaUrl   = '';
  if (c.showFaqs == null) c.showFaqs = true;
  return c;
}

/* ---- Apply link ---- */
function secApply(b) {
  var a = data.apply;
  var c = closedDefaults(a);

  b.innerHTML =
    '<div class="card">' +
      '<h3 class="card__title">The Apply button</h3>' +
      '<p class="card__note" style="margin-bottom:18px">This one link is used by every Apply button on the site. ' +
        'Change it here when you make a new Google Form — click tracking keeps working automatically.</p>' +
      '<label class="fld"><span class="fld__l">Application form link</span>' +
        '<input class="fld__i" data-k="url" type="url" value="' + esc(a.url) + '" placeholder="https://forms.gle/…"></label>' +
      '<div class="fld"><span class="fld__l">Are applications open?</span>' +
        '<div class="seg"><button class="seg__b' + (a.isOpen ? ' is-on' : '') + '" data-open="1">Open</button>' +
        '<button class="seg__b' + (!a.isOpen ? ' is-on' : '') + '" data-open="0">Closed</button></div>' +
        '<span class="fld__h">Closed swaps the Apply page for the closed screen below, and replaces every ' +
          'Apply button elsewhere on the site with your short message.</span></div>' +
      field('Headline', a.headline, 'Shown on the Apply page and in the banner, e.g. "Fall 2027 Applications Open Now"', 'headline') +
      field('Sub-heading', a.subhead, '', 'subhead') +
      field('Button text', a.buttonLabel, '', 'buttonLabel') +
    '</div>' +

    '<div class="card" id="closedCard">' +
      '<div class="card__head"><div>' +
        '<h3 class="card__title">The closed screen</h3>' +
        '<div class="card__note" id="closedState"></div>' +
      '</div>' +
      '<a class="toggle" href="/apply" target="_blank" rel="noopener">Preview the Apply page ↗</a></div>' +

      field('Heading', c.headline, 'The badge above it always reads "Applications closed".', 'closed.headline') +
      area('Main paragraph', c.body, 'The first thing a visitor reads. Say what happened and what comes next.', 'closed.body', 3) +
      area('When we reopen', c.reopens, 'Optional. Leave blank to hide this line.', 'closed.reopens', 2) +
      field('Button text', c.ctaLabel, 'Leave this blank to hide the button altogether.', 'closed.ctaLabel') +
      field('Button link', c.ctaUrl, 'Leave blank to use your Instagram page.', 'closed.ctaUrl', 'url') +
      '<label class="fld" style="display:flex;align-items:center;gap:9px">' +
        '<input type="checkbox" id="closedFaqs"' + (c.showFaqs ? ' checked' : '') + '>' +
        '<span class="fld__l" style="margin:0">Keep the FAQs on the page while closed</span></label>' +
      '<hr style="border:0;border-top:1px solid var(--line);margin:20px 0">' +
      area('Short message for the other pages', a.closedMessage,
        'Replaces the Apply button on the home, team and deal report pages. One or two sentences.',
        'closedMessage', 2) +
    '</div>';

  function paintState() {
    var n = $('#closedState');
    if (!n) return;
    n.textContent = data.apply.isOpen
      ? 'Not showing right now — applications are open. You can still write it here, ready for when they close.'
      : 'Live now. This is what visitors see on the Apply page.';
  }
  paintState();

  $$('[data-k]', b).forEach(function (inp) {
    var k = inp.getAttribute('data-k');
    inp.addEventListener('input', function () {
      setPath(data.apply, k, inp.type === 'url' ? this.value.trim() : this.value);
      markDirty();
    });
  });

  $('#closedFaqs').addEventListener('change', function () {
    data.apply.closed.showFaqs = this.checked;
    markDirty();
  });

  $$('.seg__b', b).forEach(function (btn) {
    btn.addEventListener('click', function () {
      $$('.seg__b', b).forEach(function (x) { x.classList.remove('is-on'); });
      btn.classList.add('is-on');
      data.apply.isOpen = btn.getAttribute('data-open') === '1';
      paintState();
      markDirty();
    });
  });
}

/* ---- Exec team + Senior Advisory Board ---- */
function secExec(b) {
  b.innerHTML =
    '<div class="card"><h3 class="card__title">Contact email</h3>' +
      '<p class="card__note" style="margin-bottom:18px">Where the "Email us" link at the bottom of every page goes.</p>' +
      '<label class="fld"><input class="fld__i" id="contactEmail" type="email" aria-label="Contact email" value="' +
        esc(data.org.contactEmail || '') + '">' +
      '<span class="fld__h">Leave blank to use the first board member below who lists an email.</span></label></div>' +
    group('executiveBoard', 'Executive board') +
    group('managingDirectors', 'Senior advisory board');

  ['executiveBoard', 'managingDirectors'].forEach(function (g) {
    wireGroup(b, g);
  });

  $('#contactEmail').addEventListener('input', function () {
    data.org.contactEmail = this.value.trim(); markDirty();
  });
}

function group(g, title) {
  var members = data[g].members;
  return '<div class="card" data-group="' + g + '">' +
    '<div class="card__head"><div><h3 class="card__title">' + esc(title) + '</h3>' +
      '<div class="card__note">Drag is not needed — use the arrows to reorder.</div></div>' +
      '<button class="toggle" data-add="' + g + '">+ Add person</button></div>' +
    '<label class="fld"><span class="fld__l">Heading on the Our Team page</span>' +
      '<input class="fld__i" data-heading="' + g + '" value="' + esc(data[g].heading || '') + '"></label>' +
    '<div class="people">' + members.map(function (m, i) { return personCard(g, m, i, members.length); }).join('') + '</div>' +
  '</div>';
}

function personCard(g, m, i, n) {
  var src = imgSrc('assets/img/team/', m.photo);
  return '<div class="person" data-i="' + i + '">' +
    '<div class="person__pic">' +
      (src ? '<img src="' + esc(src) + '" alt="">' : '<span class="person__empty">No photo</span>') +
      '<button class="person__pick" data-photo="' + i + '">Change</button>' +
    '</div>' +
    '<div class="person__fields">' +
      '<input class="fld__i" data-k="name"     value="' + esc(m.name || '') + '" placeholder="Full name">' +
      '<input class="fld__i" data-k="role"     value="' + esc(m.role || '') + '" placeholder="Role, e.g. President">' +
      '<input class="fld__i" data-k="email"    value="' + esc(m.email || '') + '" placeholder="Email (optional)">' +
      '<input class="fld__i" data-k="linkedin" value="' + esc(m.linkedin || '') + '" placeholder="LinkedIn URL (optional)">' +
      '<textarea class="fld__i fld__t" data-k="bio" rows="3" placeholder="Short bio (optional)">' + esc(m.bio || '') + '</textarea>' +
    '</div>' +
    '<div class="person__ops">' +
      '<button class="iconbtn" data-mv="-1" ' + (i === 0 ? 'disabled' : '') + ' title="Move up">↑</button>' +
      '<button class="iconbtn" data-mv="1" '  + (i === n - 1 ? 'disabled' : '') + ' title="Move down">↓</button>' +
      '<button class="iconbtn iconbtn--del" data-del="1" title="Remove">✕</button>' +
    '</div>' +
  '</div>';
}

function wireGroup(root, g) {
  var card = root.querySelector('[data-group="' + g + '"]');
  var members = data[g].members;

  card.querySelector('[data-heading]').addEventListener('input', function () {
    data[g].heading = this.value; markDirty();
  });

  card.querySelector('[data-add="' + g + '"]').addEventListener('click', function () {
    members.push({ name: '', role: '', email: '', linkedin: '', photo: '', bio: '' });
    markDirty(); secExec($('#edBody'));
  });

  $$('.person', card).forEach(function (row) {
    var i = +row.getAttribute('data-i');
    $$('[data-k]', row).forEach(function (inp) {
      inp.addEventListener('input', function () {
        members[i][inp.getAttribute('data-k')] = inp.value;
        markDirty();
      });
    });
    row.querySelector('[data-photo]').addEventListener('click', function () {
      var btn = this, old = btn.textContent;
      var cb = function (ref) { members[i].photo = ref; markDirty(); secExec($('#edBody')); };
      cb.busy = function () { btn.textContent = 'Uploading…'; btn.disabled = true; };
      cb.fail = function () { btn.textContent = old; btn.disabled = false; };
      pickImage(cb);
    });
    $$('[data-mv]', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var d = +btn.getAttribute('data-mv'), j = i + d;
        if (j < 0 || j >= members.length) return;
        var t = members[i]; members[i] = members[j]; members[j] = t;
        markDirty(); secExec($('#edBody'));
      });
    });
    row.querySelector('[data-del]').addEventListener('click', function () {
      if (!confirm('Remove ' + (members[i].name || 'this person') + '?')) return;
      members.splice(i, 1); markDirty(); secExec($('#edBody'));
    });
  });
}

/* ---- Analyst classes ---- */
function secClasses(b) {
  b.innerHTML =
    '<div class="card">' +
      '<div class="card__head"><div><h3 class="card__title">Analyst classes</h3>' +
      '<div class="card__note">One name per line. The top class shows first on the Our Team page.</div></div>' +
      '<button class="toggle" id="addClass">+ Add a class</button></div>' +
      '<div id="classList">' + data.analystClasses.map(function (c, i) {
        return '<div class="klass" data-i="' + i + '">' +
          '<div class="klass__head">' +
            '<input class="fld__i klass__term" value="' + esc(c.term) + '" placeholder="e.g. Fall 2026">' +
            '<span class="klass__n">' + c.members.length + ' analysts</span>' +
            '<button class="iconbtn" data-mv="-1" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
            '<button class="iconbtn" data-mv="1" ' + (i === data.analystClasses.length - 1 ? 'disabled' : '') + '>↓</button>' +
            '<button class="iconbtn iconbtn--del" data-del="1">✕</button>' +
          '</div>' +
          '<textarea class="fld__i klass__names" rows="8" placeholder="Aaron Ferber&#10;Adam Shamloul">' +
            esc(c.members.join('\n')) + '</textarea>' +
        '</div>';
      }).join('') + '</div>' +
    '</div>';

  $('#addClass').addEventListener('click', function () {
    data.analystClasses.unshift({ term: '', members: [] });
    markDirty(); secClasses($('#edBody'));
  });

  $$('.klass', b).forEach(function (row) {
    var i = +row.getAttribute('data-i');
    row.querySelector('.klass__term').addEventListener('input', function () {
      data.analystClasses[i].term = this.value; markDirty();
    });
    var ta = row.querySelector('.klass__names');
    ta.addEventListener('input', function () {
      data.analystClasses[i].members = this.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      row.querySelector('.klass__n').textContent = data.analystClasses[i].members.length + ' analysts';
      markDirty();
    });
    $$('[data-mv]', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = i + (+btn.getAttribute('data-mv'));
        if (j < 0 || j >= data.analystClasses.length) return;
        var t = data.analystClasses[i]; data.analystClasses[i] = data.analystClasses[j]; data.analystClasses[j] = t;
        markDirty(); secClasses($('#edBody'));
      });
    });
    row.querySelector('[data-del]').addEventListener('click', function () {
      if (!confirm('Delete the "' + (data.analystClasses[i].term || 'untitled') + '" class?')) return;
      data.analystClasses.splice(i, 1); markDirty(); secClasses($('#edBody'));
    });
  });
}

/* ---- Image cropper ----------------------------------------------------
   Logos arrive with wildly different amounts of surrounding whitespace, which
   is why the slider looks uneven. "Trim edges" finds the real bounding box of
   the artwork and cuts to it; dragging on the image crops by hand.
   Everything happens in a canvas, then uploads the result as a new PNG. */
function openCropper(src, onDone) {
  var W = 560, H = 320;                       // working canvas size on screen
  var ov = el('<div class="crop">' +
      '<div class="crop__box">' +
        '<div class="crop__head"><strong>Crop logo</strong>' +
          '<span class="crop__hint">Drag on the image to select an area</span></div>' +
        '<div class="crop__stage"><canvas class="crop__canvas"></canvas>' +
          '<div class="crop__sel" hidden></div></div>' +
        '<div class="crop__preview"><span>Preview on the site</span><div class="crop__strip"></div></div>' +
        '<div class="crop__ops">' +
          '<button class="toggle" data-a="trim">Trim edges</button>' +
          '<button class="toggle" data-a="reset">Reset</button>' +
          '<span style="flex:1"></span>' +
          '<button class="toggle" data-a="cancel">Cancel</button>' +
          '<button class="btn" data-a="apply">Apply crop</button>' +
        '</div>' +
      '</div></div>');
  document.body.appendChild(ov);

  var canvas = ov.querySelector('.crop__canvas');
  var selBox = ov.querySelector('.crop__sel');
  var strip  = ov.querySelector('.crop__strip');
  var ctx    = canvas.getContext('2d', { willReadFrequently: true });
  var img    = new Image();
  var sel    = null;                          // {x,y,w,h} in natural pixels
  var scale  = 1, offX = 0, offY = 0;

  img.crossOrigin = 'anonymous';
  img.onerror = function () { alert('Could not load that image for cropping.'); ov.remove(); };
  img.onload = function () {
    scale = Math.min(W / img.naturalWidth, H / img.naturalHeight, 1);
    canvas.width  = Math.round(img.naturalWidth  * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    draw(); preview();
  };
  img.src = src;

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (!sel) { selBox.hidden = true; return; }
    selBox.hidden = false;
    selBox.style.left   = (sel.x * scale) + 'px';
    selBox.style.top    = (sel.y * scale) + 'px';
    selBox.style.width  = (sel.w * scale) + 'px';
    selBox.style.height = (sel.h * scale) + 'px';
  }

  /* the cropped result, as a canvas */
  function output() {
    var r = sel || { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight };
    var out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(r.w));
    out.height = Math.max(1, Math.round(r.h));
    out.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, out.width, out.height);
    return out;
  }

  /* show it the way the homepage does: white, on the dark band */
  function preview() {
    strip.innerHTML = '';
    var im = document.createElement('img');
    im.src = output().toDataURL('image/png');
    strip.appendChild(im);
  }

  /* Find the artwork's real bounding box. The background is read from the
     four corners, so this copes with transparent, white, off-white and solid
     colour backgrounds alike — not just near-white. */
  function trim() {
    var c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    var cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    var d;
    try { d = cx.getImageData(0, 0, c.width, c.height).data; }
    catch (e) { alert('This image cannot be trimmed automatically.'); return; }

    var at = function (x, y) { var i = (y * c.width + x) * 4; return [d[i], d[i+1], d[i+2], d[i+3]]; };
    var corners = [at(0,0), at(c.width-1,0), at(0,c.height-1), at(c.width-1,c.height-1)];
    var opaque = corners.filter(function (p) { return p[3] >= 12; });
    var bg = opaque.length
      ? [0,1,2].map(function (k) {
          return Math.round(opaque.reduce(function (t, p) { return t + p[k]; }, 0) / opaque.length);
        })
      : null;
    var TOL = 30;
    var isBg = function (r, g, b, a) {
      if (a < 12) return true;
      if (!bg) return false;
      return Math.sqrt((r-bg[0])*(r-bg[0]) + (g-bg[1])*(g-bg[1]) + (b-bg[2])*(b-bg[2])) < TOL;
    };

    var minX = c.width, minY = c.height, maxX = -1, maxY = -1;
    for (var y = 0; y < c.height; y++) {
      for (var x = 0; x < c.width; x++) {
        var i = (y * c.width + x) * 4;
        if (isBg(d[i], d[i+1], d[i+2], d[i+3])) continue;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
    }
    if (maxX < 0) { alert('Nothing to trim — the image looks empty.'); return; }

    var w = maxX - minX + 1, h = maxY - minY + 1;
    if (w >= c.width - 2 && h >= c.height - 2) {
      alert('This logo is already cropped tight — there is no padding to remove.');
      return;
    }
    var pad = 2;
    sel = { x: Math.max(0, minX - pad), y: Math.max(0, minY - pad),
            w: Math.min(c.width,  maxX + 1 + pad) - Math.max(0, minX - pad),
            h: Math.min(c.height, maxY + 1 + pad) - Math.max(0, minY - pad) };
    draw(); preview();
  }

  /* drag to select */
  var dragging = false, sx = 0, sy = 0;
  var stage = ov.querySelector('.crop__stage');
  function pt(e) {
    var b = canvas.getBoundingClientRect();
    return { x: (e.clientX - b.left) / scale, y: (e.clientY - b.top) / scale };
  }
  canvas.addEventListener('mousedown', function (e) {
    dragging = true; var p = pt(e); sx = p.x; sy = p.y; sel = null; draw();
  });
  stage.addEventListener('mousemove', function (e) {
    if (!dragging) return;
    var p = pt(e);
    sel = { x: Math.max(0, Math.min(sx, p.x)), y: Math.max(0, Math.min(sy, p.y)),
            w: Math.min(img.naturalWidth,  Math.abs(p.x - sx)),
            h: Math.min(img.naturalHeight, Math.abs(p.y - sy)) };
    draw();
  });
  window.addEventListener('mouseup', function up() {
    if (!dragging) return;
    dragging = false;
    if (sel && (sel.w < 4 || sel.h < 4)) sel = null;
    draw(); preview();
  });

  ov.addEventListener('click', function (e) {
    var a = e.target.getAttribute && e.target.getAttribute('data-a');
    if (!a) { if (e.target === ov) ov.remove(); return; }
    if (a === 'cancel') return ov.remove();
    if (a === 'trim')   return trim();
    if (a === 'reset')  { sel = null; draw(); preview(); return; }
    if (a === 'apply') {
      var btn = e.target; btn.disabled = true; btn.textContent = 'Uploading…';
      output().toBlob(function (blob) {
        if (!blob) { alert('Could not produce the cropped image.'); ov.remove(); return; }
        var file = new File([blob], 'logo-cropped.png', { type: 'image/png' });
        upload(file, function (ref) { ov.remove(); onDone(ref); },
                     function (m) { alert(m); btn.disabled = false; btn.textContent = 'Apply crop'; });
      }, 'image/png');
    }
  });
}

/* ---- Deal reports ---- */
function reportHref(file) {
  file = String(file || '');
  return file.indexOf('asset:') === 0
    ? '/api/asset/' + file.slice(6).replace(/[^a-zA-Z0-9]/g, '')
    : 'reports/' + file;
}

function secReports(b) {
  var list = data.dealReports || (data.dealReports = []);
  b.innerHTML =
    '<div class="card">' +
      '<div class="card__head"><div><h3 class="card__title">Deal reports</h3>' +
      '<div class="card__note">The order here is the order on the Deal Reports page. ' +
        'Newest at the top. PDFs up to 8MB.</div></div>' +
      '<button class="toggle" id="addReport">+ Upload a report</button></div>' +
      (list.length ? '<div class="reps">' + list.map(function (r, i) {
        return '<div class="rep" data-i="' + i + '">' +
          '<div class="rep__fields">' +
            '<input class="fld__i" data-k="title" value="' + esc(r.title || '') + '" placeholder="Deal title, e.g. PepsiCo Acquires Poppi">' +
            '<div class="rep__row">' +
              '<input class="fld__i" data-k="date" value="' + esc(r.date || '') + '" placeholder="March 2026">' +
              '<input class="fld__i" data-k="type" value="' + esc(r.type || '') + '" placeholder="M&A">' +
            '</div>' +
            '<a class="rep__file" href="' + esc(reportHref(r.file)) + '" target="_blank" rel="noopener">' +
              (String(r.file || '').indexOf('asset:') === 0 ? 'Uploaded PDF — open' : esc(r.file || 'no file')) +
            '</a>' +
          '</div>' +
          '<div class="rep__ops">' +
            '<button class="toggle" data-replace="1">Replace PDF</button>' +
            '<button class="iconbtn" data-mv="-1" ' + (i === 0 ? 'disabled' : '') + '>&uarr;</button>' +
            '<button class="iconbtn" data-mv="1" ' + (i === list.length - 1 ? 'disabled' : '') + '>&darr;</button>' +
            '<button class="iconbtn iconbtn--del" data-del="1">&#10005;</button>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>'
      : '<div class="empty">No reports yet. Upload the first one.</div>') +
    '</div>';

  $('#addReport').addEventListener('click', function () {
    var btn = this, old = btn.textContent;
    var cb = function (ref, name) {
      var title = String(name || '').replace(/\.pdf$/i, '').replace(/[-_]+/g, ' ').trim();
      list.unshift({ title: title || 'New deal report', date: '', type: 'M&A', file: ref });
      markDirty(); secReports($('#edBody'));
    };
    cb.busy = function () { btn.textContent = 'Uploading…'; btn.disabled = true; };
    cb.fail = function () { btn.textContent = old; btn.disabled = false; };
    pickPdf(cb);
  });

  $$('.rep', b).forEach(function (row) {
    var i = +row.getAttribute('data-i');
    $$('[data-k]', row).forEach(function (inp) {
      inp.addEventListener('input', function () {
        list[i][inp.getAttribute('data-k')] = inp.value;
        markDirty();
      });
    });
    row.querySelector('[data-replace]').addEventListener('click', function () {
      var btn = this, old = btn.textContent;
      var cb = function (ref) { list[i].file = ref; markDirty(); secReports($('#edBody')); };
      cb.busy = function () { btn.textContent = 'Uploading…'; btn.disabled = true; };
      cb.fail = function () { btn.textContent = old; btn.disabled = false; };
      pickPdf(cb);
    });
    $$('[data-mv]', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = i + (+btn.getAttribute('data-mv'));
        if (j < 0 || j >= list.length) return;
        var t = list[i]; list[i] = list[j]; list[j] = t;
        markDirty(); secReports($('#edBody'));
      });
    });
    row.querySelector('[data-del]').addEventListener('click', function () {
      if (!confirm('Remove "' + (list[i].title || 'this report') + '" from the site?')) return;
      list.splice(i, 1); markDirty(); secReports($('#edBody'));
    });
  });
}

/* ---- Logo slider ---- */
function secSlider(b) {
  b.innerHTML =
    '<div class="card">' +
      '<div class="card__head"><div><h3 class="card__title">Placement logo slider</h3>' +
      '<div class="card__note">The scrolling row of firm logos on the homepage. ' +
        'Logos look best as a PNG with a transparent background.</div></div>' +
      '<button class="toggle" id="addLogo">+ Add a logo</button></div>' +
      '<div class="logos">' + data.placements.map(function (p, i) {
        return '<div class="logo" data-i="' + i + '">' +
          '<div class="logo__img">' +
            (p.logo ? '<img src="' + esc(imgSrc('assets/img/placements/', p.logo)) + '" alt="">'
                    : '<span class="person__empty">No image</span>') +
          '</div>' +
          '<input class="fld__i" data-k="name" value="' + esc(p.name) + '" placeholder="Firm name">' +
          '<div class="logo__ops">' +
            '<button class="toggle" data-crop="1">Crop</button>' +
            '<button class="toggle" data-pick="1">Change image</button>' +
            '<button class="iconbtn" data-mv="-1" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
            '<button class="iconbtn" data-mv="1" ' + (i === data.placements.length - 1 ? 'disabled' : '') + '>↓</button>' +
            '<button class="iconbtn iconbtn--del" data-del="1">✕</button>' +
          '</div>' +
        '</div>';
      }).join('') + '</div>' +
    '</div>';

  $('#addLogo').addEventListener('click', function () {
    var btn = this, old = btn.textContent;
    var cb = function (ref) {
      data.placements.push({ name: 'New firm', logo: ref });
      markDirty(); secSlider($('#edBody'));
    };
    cb.busy = function () { btn.textContent = 'Uploading…'; btn.disabled = true; };
    cb.fail = function () { btn.textContent = old; btn.disabled = false; };
    pickImage(cb);
  });

  $$('.logo', b).forEach(function (row) {
    var i = +row.getAttribute('data-i');
    row.querySelector('[data-k="name"]').addEventListener('input', function () {
      data.placements[i].name = this.value; markDirty();
    });
    row.querySelector('[data-crop]').addEventListener('click', function () {
      var current = imgSrc('assets/img/placements/', data.placements[i].logo);
      if (!current) { alert('Add an image first, then crop it.'); return; }
      openCropper(current, function (ref) {
        data.placements[i].logo = ref; markDirty(); secSlider($('#edBody'));
      });
    });
    row.querySelector('[data-pick]').addEventListener('click', function () {
      var btn = this, old = btn.textContent;
      var cb = function (ref) { data.placements[i].logo = ref; markDirty(); secSlider($('#edBody')); };
      cb.busy = function () { btn.textContent = 'Uploading…'; btn.disabled = true; };
      cb.fail = function () { btn.textContent = old; btn.disabled = false; };
      pickImage(cb);
    });
    $$('[data-mv]', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = i + (+btn.getAttribute('data-mv'));
        if (j < 0 || j >= data.placements.length) return;
        var t = data.placements[i]; data.placements[i] = data.placements[j]; data.placements[j] = t;
        markDirty(); secSlider($('#edBody'));
      });
    });
    row.querySelector('[data-del]').addEventListener('click', function () {
      if (!confirm('Remove ' + (data.placements[i].name || 'this logo') + ' from the slider?')) return;
      data.placements.splice(i, 1); markDirty(); secSlider($('#edBody'));
    });
  });
}

/* ---- Mission pillars + FAQs ---- */
function secText(b) {
  var faqs = data.faqs;
  b.innerHTML =
    '<div class="card"><h3 class="card__title">Mission pillars</h3>' +
      '<p class="card__note" style="margin-bottom:18px">The three columns under "Our Mission" on the homepage.</p>' +
      data.pillars.map(function (p, i) {
        return '<div class="klass" data-pillar="' + i + '">' +
          field('Title', p.name, '', 'name') + area('Text', p.body, '', 'body', 4) + '</div>';
      }).join('') +
    '</div>' +
    '<div class="card" style="margin-top:12px">' +
      '<div class="card__head"><div><h3 class="card__title">Frequently asked questions</h3>' +
      '<div class="card__note">Shown on the Apply page, in this order.</div></div>' +
      '<button class="toggle" id="addFaq">+ Add a question</button></div>' +
      faqs.map(function (f, i) {
        return '<div class="klass" data-faq="' + i + '">' +
          '<div class="klass__head">' +
            '<input class="fld__i klass__term" data-k="q" value="' + esc(f.q || '') + '" placeholder="Question" aria-label="Question">' +
            '<button class="iconbtn" data-mv="-1" ' + (i === 0 ? 'disabled' : '') + ' title="Move up">↑</button>' +
            '<button class="iconbtn" data-mv="1" ' + (i === faqs.length - 1 ? 'disabled' : '') + ' title="Move down">↓</button>' +
            '<button class="iconbtn iconbtn--del" data-del="1" title="Remove">✕</button>' +
          '</div>' +
          '<textarea class="fld__i fld__t" data-k="a" rows="4" placeholder="Answer" aria-label="Answer">' + esc(f.a || '') + '</textarea>' +
        '</div>';
      }).join('') +
    '</div>';

  function bind(row, obj) {
    $$('[data-k]', row).forEach(function (inp) {
      inp.addEventListener('input', function () { obj[inp.getAttribute('data-k')] = inp.value; markDirty(); });
    });
  }
  $$('[data-pillar]', b).forEach(function (row) { bind(row, data.pillars[+row.getAttribute('data-pillar')]); });

  $('#addFaq').addEventListener('click', function () {
    faqs.push({ q: '', a: '' }); markDirty(); secText(b);
    $$('[data-faq] [data-k="q"]', b).pop().focus();
  });
  $$('[data-faq]', b).forEach(function (row) {
    var i = +row.getAttribute('data-faq');
    bind(row, faqs[i]);
    $$('[data-mv]', row).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var j = i + (+btn.getAttribute('data-mv'));
        if (j < 0 || j >= faqs.length) return;
        var t = faqs[i]; faqs[i] = faqs[j]; faqs[j] = t;
        markDirty(); secText(b);
      });
    });
    row.querySelector('[data-del]').addEventListener('click', function () {
      if (!confirm('Remove "' + (faqs[i].q || 'this question') + '"?')) return;
      faqs.splice(i, 1); markDirty(); secText(b);
    });
  });
}

/* ---------------- public API ---------------- */
window.CCGAdmin = {
  init: function (opts) {
    mount = opts.mount;
    load();
  },
  hasUnsavedChanges: function () { return dirty; }
};

window.addEventListener('beforeunload', function (e) {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});

})();
