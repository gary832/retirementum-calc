/*! RetireMentum Readiness Check page app rmq-page 1.0.8 (from 1.0.7; contact details are collected before the score is shown, owner request Dec 10). Needs rm-quiz-1.2.1.js and rm-quiz-data-1.3.9-cp1.4.3.js loaded first. */
(function () {
const MANIFEST = null;
const RMQD = window.RMQuizData || {};
const SETTINGS_TEXT = RMQD.settings, COPY_TEXT = RMQD.copy;
let S = null, C = null; try { S = JSON.parse(SETTINGS_TEXT); C = JSON.parse(COPY_TEXT); } catch (e) { S = null; C = null; }
const E = S && C ? window.RMQuiz : null;
const QS = S ? Object.fromEntries(S.questions.map(q => [q.id, q])) : {};
const STATES = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"]];
const STORE_KEY = 'rm_quiz_v1', DAY = 864e5, CONSENT_VERSION = 'rm-quiz-consent-2026-12-10';
const PAGE_VERSION = 'rmq-page 1.0.8', SNAPSHOT_URL = 'https://testdrive.retirementum.org/', REPORT_URL = location.origin + location.pathname;   // the page's own address (testdrive.retirementum.org/readiness in production)
const BOOKING_URL = 'https://api.leadconnectorhq.com/widget/bookings/retirementum-review';   // same Retirement Clarity Review calendar as the Snapshot (D-034)
const GHL_WEBHOOK = 'https://services.leadconnectorhq.com/hooks/ib9TGvnWQmkpVf1htkge/webhook-trigger/50ee0b9d-20e3-45d1-8139-0afb0c39a6fb';   // workflow 'RetireMentum - Readiness Check intake'

const st = { view: 'quiz', answers: {}, pos: 0, result: null, timings: [], shownAt: performance.now(), capture: null, consent: null, sid: null, video: null, returnView: null, utm: readUtm(), storage: 'unknown', completedAt: null, send: null, standalone: false, qcFired: false };

// ---------- helpers ----------
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function get(path) { return path.split('.').reduce((o, k) => (o && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined), C); }
function ready(v) { return typeof v === 'string' && v !== '' && v !== '[[TBD]]'; }
// Copy as HTML: approved text escaped; a missing slot shows a visible marker so Gate B can see what's pending.
function t(path, vars) {
  const v = get(path);
  if (!ready(v)) return `<span class="pending">[copy pending: ${esc(path)}]</span>`;
  return esc(v).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? esc(vars[k]) : m));
}
function txt(path, fb) { const v = get(path); return ready(v) ? v.replace(/\*\*/g, '') : fb; }
function promptFor(q) {
  const ret = st.answers.A1 === 'retired', cpl = st.answers.A2 === 'couple', base = 'questions.' + q.id;
  for (const [cond, key] of [[ret && cpl, 'prompt_retired_couple'], [ret, 'prompt_retired'], [cpl, 'prompt_couple']])
    if (cond && ready(get(base + '.' + key))) return t(base + '.' + key);
  return t(base + '.prompt');
}
function say(msg) { const l = document.getElementById('live'); l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); }
function readUtm() {
  const p = new URLSearchParams(location.search), u = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']) if (p.get(k)) u[k] = p.get(k);
  return u;
}
function store(op, val) {
  try { if (op === 'get') return localStorage.getItem(STORE_KEY); if (op === 'set') localStorage.setItem(STORE_KEY, val); if (op === 'del') localStorage.removeItem(STORE_KEY); st.storage = 'available'; }
  catch (e) { st.storage = 'blocked in this viewer'; return null; }
}
function fmtPhone(d) { return d ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : ''; }
function newId() { const b = new Uint8Array(12); crypto.getRandomValues(b); return Array.from(b, x => x.toString(16).padStart(2, '0')).join(''); }

// Remove answers to questions that are no longer shown (back-navigation can hide follow-ups).
function prune() {
  for (let i = 0; i < 5; i++) {
    const shown = new Set(E.shownQuestions(st.answers, S)); let removed = false;
    for (const k of Object.keys(st.answers)) if (!shown.has(k)) { delete st.answers[k]; removed = true; }
    if (!removed) break;
  }
}
function seq() { return E.shownQuestions(st.answers, S); }

// ---------- quiz ----------
// Front-loaded progress bar (owner request Dec 5, build 13): the bar moves in bigger steps early and smaller steps near the end,
// which survey research links to fewer drop-offs than an even bar. The "Question n of total" label stays exact.
// share done x = (n - 1) / total; bar = start + (100 - start) × (1 − (1 − x)^curve). curve 1 would be an even bar.
const PROGRESS = { start: 4, curve: 1.6 };
function progressPct(n, total) {
  const x = Math.min(1, Math.max(0, (n - 1) / total));
  return Math.round(PROGRESS.start + (100 - PROGRESS.start) * (1 - Math.pow(1 - x, PROGRESS.curve)));
}
// Meet Dave video (Vimeo). Click to play: nothing is requested until the visitor presses play.
// Production: the hero Meet Dave film (Dave and Linda), hosted on Vimeo with dnt=1.
const MEET_DAVE = { vimeoId: '1252580404' };
function render() {
  const app = document.getElementById('app');
  if (st.view === 'quiz') app.innerHTML = quizView();
  else if (st.view === 'results') app.innerHTML = resultsView();
  else if (st.view === 'report') app.innerHTML = reportView();
  else if (st.view === 'booking') app.innerHTML = bookingView();
  bind();
  renderFooter();
}
function quizView() {
  const order = seq(), id = order[st.pos], q = QS[id], n = st.pos + 1, total = order.length;
  let h = '';
  if (st.pos === 0) h += `<h1>${t('landing.headline')}</h1><p class="muted">${t('landing.subhead')}</p><p class="muted" data-part="privacy-note">${t('landing.privacy_note')}</p>`;
  // Build 14: the exact count is read to screen readers only; sighted visitors see the bar, plus a cue near the end.
  const left = total - n, cue = left === 0 ? t('ui.progress_last') : left <= 2 ? t('ui.progress_almost') : '';
  h += `<div class="progress"><div class="bar" aria-hidden="true"><i style="width:${progressPct(n, total)}%"></i></div><p class="sr" data-progress="count">${t('ui.progress', { n, total })}</p><div class="muted cue" data-progress="cue">${cue}</div></div>`;
  h += `<h2 id="qh" tabindex="-1">${promptFor(q)}</h2>`;
  const helperKey = st.answers.A2 === 'couple' && ready(get(`questions.${id}.helper_couple`)) ? 'helper_couple' : 'helper';
  if (ready(get(`questions.${id}.${helperKey}`))) h += `<p class="muted">${t(`questions.${id}.${helperKey}`)}</p>`;
  const cur = st.answers[id];
  if (q.kind === 'scale') {
    h += `<p id="rhint" class="sr">${t('ui.radio_hint')}</p><div class="scale" role="radiogroup" aria-labelledby="qh" aria-describedby="rhint">`;
    for (let v = q.min; v <= q.max; v++) {
      const aria = v === q.min ? txt('ui.scale_low_aria', String(v)) : v === q.max ? txt('ui.scale_high_aria', String(v)) : String(v);
      const end = v === q.min ? `<span class="end">${t(`questions.${id}.low_label`)}</span>` : v === q.max ? `<span class="end">${t(`questions.${id}.high_label`)}</span>` : '';
      h += `<button class="opt" role="radio" aria-checked="${cur === v}" tabindex="${(cur === undefined ? v === q.min : cur === v) ? 0 : -1}" aria-label="${esc(aria)}" data-v="${v}">${v}${end}</button>`;
    }
    h += `</div><div class="scale-labels" aria-hidden="true"><span>${t(`questions.${id}.low_label`)}</span><span>${t(`questions.${id}.high_label`)}</span></div>`;
  } else if (q.kind === 'state') {
    h += `<label class="sr" for="state">${promptFor(q)}</label><select id="state"><option value="">${esc(txt('ui.state_placeholder', 'Choose your state'))}</option>`;
    for (const [code, name] of STATES) h += `<option value="${code}" ${cur === code ? 'selected' : ''}>${esc(name)}</option>`;
    h += `<option value="${S.routing.outsideUS}" ${cur === S.routing.outsideUS ? 'selected' : ''}>${esc(txt('questions.D2.outside_us_label', "I don't live in the US"))}</option></select>`;
    h += `<div class="err" id="err" role="alert"></div>`;
  } else {
    h += `<p id="rhint" class="sr">${t('ui.radio_hint')}</p><div class="opts" role="radiogroup" aria-labelledby="qh" aria-describedby="rhint">`;
    for (const [oi, o] of q.options.entries()) h += `<button class="opt" role="radio" aria-checked="${cur === o.id}" tabindex="${(cur === undefined ? oi === 0 : cur === o.id) ? 0 : -1}" data-v="${esc(o.id)}">${t(`questions.${id}.options.${o.id}`)}</button>`;
    h += `</div>`;
  }
  h += `<div class="nav">`;
  if (st.pos > 0) h += `<button class="btn" id="back">${esc(txt('ui.back', 'Back'))}</button>`;
  if (q.kind === 'state') h += `<button class="btn dark" id="next">${esc(txt('ui.next', 'Next'))}</button>`;
  h += `</div>`;
  return h;
}
function answer(id, value) {
  const now = performance.now();
  st.timings.push({ step: id, ms: Math.round(now - st.shownAt) });
  st.answers[id] = value;
  prune();
  const order = seq(), i = order.indexOf(id);
  if (i === order.length - 1) return finish();
  st.pos = i + 1; st.shownAt = performance.now();
  render(); focusHeading();
}
function focusHeading() { const h = document.getElementById('qh') || document.querySelector('h1,h2'); if (h) { h.focus({ preventScroll: false }); say(h.textContent); } }
function finish() {
  const r = E.score(st.answers, S, { copy: C });
  if (!r.ok) { document.getElementById('app').innerHTML = `<div class="card" role="alert"><h2>${esc(txt('ui.error_generic', 'Something went wrong. Please try again.'))}</h2><pre>${esc(JSON.stringify(r.errors))}</pre></div>`; return; }
  st.result = r; st.completedAt = new Date().toISOString(); if (!st.sid) st.sid = newId();
  st.view = 'results'; render(); window.scrollTo(0, 0); focusHeading();
  quizCompleted();
}

// ---------- results (fixed 8-part order) ----------
function findingBlock(f) {
  if (f.kind === 'closer_look') return `<div class="card" data-part="finding" data-kind="closer_look" data-q="${f.question}"><div class="badge">${esc(txt('findings.closer_look_label', 'Worth a closer look'))}</div><h3>${t(`gaps.${f.question}.title`)}</h3><p>${t(`closer_look.${f.question}.body`)}</p></div>`;
  const body = f.question === 'C4' && st.answers.C4 === 'not_sure_what' ? `gaps.C4.body_not_sure_what` : `gaps.${f.question}.body`;
  return `<div class="card" data-part="finding" data-kind="gap" data-q="${f.question}"><h3>${t(`gaps.${f.question}.title`)}</h3><p data-body="${body}">${t(body)}</p><p class="muted">${t(`gaps.${f.question}.bridge`)}</p></div>`;
}
function ctaButton(key, cls) {
  if (!key) return '';
  if (key === 'link_snapshot') return `<button class="btn link" data-cta="${key}">${t('cta.link_snapshot')}</button>`;
  const micro = key === 'cta_snapshot' ? `<p class="muted" style="text-align:center;margin-top:6px">${t('cta.cta_snapshot_micro')}</p>` : '';
  return `<button class="btn ${cls}" data-cta="${key}">${t('cta.' + key)}</button>${micro}`;
}
// Snapshot-first visitors (Snapshot is the primary call to action) get the Snapshot overview (D-025).
function snapshotFirst(routing) { return routing.primary === 'cta_snapshot'; }
function snapshotOverview(routing) {
  const steps = routing.segment === 'eligible' ? [1, 2, 3] : [1, 2];   // Alaska and Hawaii: no Review step
  const li = n => n === 1 ? `<li class="done">${t('snapshot_overview.path_step_1')}<span class="sr"> ${t('snapshot_overview.path_done')}</span></li>`
    : n === 2 ? `<li aria-current="step"><a href="#" class="path-link" data-cta="path_snapshot">${t('snapshot_overview.path_step_2')}</a><span class="sr"> ${t('snapshot_overview.path_current')}</span></li>`   // builds 15-16: a link to the Snapshot hand-off
    : `<li><a href="#" class="path-link" data-cta="path_review">${t('snapshot_overview.path_step_3')}</a></li>`;   // build 17: links to booking (eligible visitors only)
  return `<h3 data-ov="heading">${t('snapshot_overview.heading')}</h3>
    <ol class="path" aria-label="${esc(txt('snapshot_overview.path_label', 'Your planning journey'))}" data-ov="path">${steps.map(li).join('')}</ol><p data-ov="lead">${t('snapshot_overview.lead')}</p>
    <p data-ov="intro">${t('snapshot_overview.list_intro')}</p><ul class="ov-list" data-ov="list"><li>${t('snapshot_overview.item_1')}</li><li>${t('snapshot_overview.item_2')}</li><li>${t('snapshot_overview.item_3')}</li></ul>`;
}
// "What comes next?" (build 13): heading, path, Meet Dave video, Snapshot overview, then the Snapshot button and,
// for eligible visitors only (booking allowed: not Alaska or Hawaii), the Review button.
function videoBlock() {
  const playing = st.video === 'playing';
  let frame;
  if (playing && MEET_DAVE.vimeoId) frame = `<iframe src="https://player.vimeo.com/video/${encodeURIComponent(MEET_DAVE.vimeoId)}?autoplay=1&dnt=1&title=0&byline=0&portrait=0&badge=0&playsinline=1" title="${esc(txt('what_next.video_title', 'Meet Dave'))}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
  else frame = `<button class="video-btn" id="davebtn" data-video="poster"><span class="sr">${t('what_next.video_play_label')}. </span><span class="play" aria-hidden="true"></span><span class="vt">${t('what_next.video_title')}</span><span class="vl">${t('what_next.video_length')}</span></button>`;
  return `<div class="video" data-part="video"><div class="video-frame">${frame}</div><p class="vcap">${t('what_next.video_caption')}</p><p class="vdisc">${t('what_next.video_disclosure')}</p></div>`;
}
function whatNextCard(seg) {
  const ov = snapshotOverview(seg)
    .replace(`<h3 data-ov="heading">${t('snapshot_overview.heading')}</h3>`, `<h3 data-ov="heading">${t('what_next.heading')}</h3>`);
  const [head, rest] = ov.split('</ol>');
  const review = seg.booking ? `<button class="btn review" data-cta="cta_review">${t('cta.cta_review')}</button><p class="muted" style="text-align:center;margin-top:6px">${t('cta.cta_review_micro')}</p>` : '';
  return `<div class="card whatnext" data-part="bridge" data-variant="snapshot">${head}</ol>${videoBlock()}${rest}<div class="cta-stack">${ctaButton('cta_snapshot', 'primary')}${review}</div></div>`;
}
function bookingView() {
  let h = `<h1 id="qh" tabindex="-1">${t('cta.cta_review')}</h1><p class="muted">${t('cta.cta_review_micro')}</p>`;
  h += `<div class="card cal" data-part="booking"><iframe src="${esc(BOOKING_URL)}" title="${esc(txt('cta.cta_review', 'Schedule'))}"></iframe></div>`;
  h += `<div class="nav"><button class="btn" id="toresults">${t('ui.back_to_results')}</button></div>`;
  return h;
}
// Profile and score cards. On the results page (exit visitors) the profile headline is the page heading; on the report it sits under the report heading.
function headCards(inReport) {
  const r = st.result, hd = inReport ? '<h2>' : '<h2 id="qh" tabindex="-1">';
  return `<div class="card profile" data-part="profile">${hd}${t(`profiles.${r.profile}.headline`)}</h2><p>${t(`profiles.${r.profile}.description`)}</p></div>`
    + `<div class="card" data-part="score"><div class="muted">${t('score.label')}</div><div class="score"><b>${r.readiness}</b><span class="muted">${t('ui.score_out_of')}</span></div><p class="fine">${t('score.disclaimer')}</p></div>`;
}
function resultsView() {
  const r = st.result, seg = r.routing, exit = seg.segment === 'exit';
  let h = '';
  // 1.0.8 (owner request Dec 10): nothing is shown until the form is sent; the profile, score and full report open on this page
  // afterwards. Exit visitors (no follow-up offered, no form) keep the open results.
  if (!exit) {
    h += `<div class="card profile" data-part="gate"><h2 id="qh" tabindex="-1">${t('ui.gate_heading')}</h2><p>${t('ui.gate_body')}</p></div>`;
    h += captureForm(true);
    h += `<p class="fine" data-part="fine-print">${t('fine_print')}</p>`;
    h += `<div class="nav"><button class="btn link" id="restart">${esc(txt('ui.restart', 'Start over'))}</button></div>`;
    return h;
  }
  h += headCards(false);                                                                                                         // 1, 2
  if (r.strength) h += `<div class="card" data-part="strength" data-q="${r.strength}"><div class="badge">${esc(txt('findings.strength_heading', 'A strength'))}</div><p>${t(`strengths.${r.strength}.line`)}</p></div>`; // 3
  if (r.findingsShown.length) { h += `<h3 data-part="findings-heading">${t('findings.gaps_heading')}</h3>`; for (const f of r.findingsShown) h += findingBlock(f); }               // 4
  else if (r.stressTestMessage) h += `<div class="card" data-part="stress-test"><p>${t('findings.stress_test_message')}</p></div>`;
  if (r.exposure.length) { h += `<h3 data-part="exposure-heading">${t('findings.exposure_heading')}</h3>`; for (const x of r.exposure) h += `<div class="card" data-part="exposure" data-code="${x}"><h3>${t(`exposure.${x}.title`)}</h3><p>${t(`exposure.${x}.body`)}</p></div>`; } // 5
  if (snapshotFirst(seg)) h += whatNextCard(seg);   // 6-7 (D-025; build 13: "What comes next?" with the Meet Dave video, then the Snapshot and Review buttons)
  else h += `<div class="card" data-part="bridge" data-variant="${exit ? 'exit' : 'standard'}"><h3>${t('bridge.where_to_begin_heading')}</h3><p>${t(exit ? 'bridge.where_to_begin_body_exit' : 'bridge.where_to_begin_body')}</p></div>`; // 6
  if (exit) h += `<p data-part="exit-message">${t('cta.exit_message')}</p>`;
  else if (snapshotFirst(seg)) h += `<div style="text-align:center;margin-top:10px">${ctaButton(seg.secondary, '')}</div>`; // 8
  else { h += ctaButton(seg.primary, 'primary'); h += `<div style="text-align:center;margin-top:10px">${ctaButton(seg.secondary, seg.secondary === 'link_snapshot' ? '' : '')}</div>`; } // 7, 8
  if (st.capture === 'open') h += captureForm();
  h += `<p class="fine" data-part="fine-print">${t('fine_print')}</p>`;
  h += `<div class="nav"><button class="btn link" id="restart">${esc(txt('ui.restart', 'Start over'))}</button></div>`;
  return h;
}
function policyLine() {
  const link = (k) => `<a href="${esc(txt(`legal.${k}_url`, '#'))}" target="_blank" rel="noopener">${t(`legal.${k}_label`)}</a>`;
  return t('legal.policy_line').replace('{privacy_link}', link('privacy')).replace('{terms_link}', link('terms'));
}
function reportContents() {
  const r = st.result, n = r.gaps.length + r.closerLook.length, m = r.exposure.length, li = [esc(txt('ui.capture_contents_score', 'Your Retirement Income Readiness Score and planning profile'))];
  if (n) li.push(`<b>${n}</b> planning ${n === 1 ? 'area' : 'areas'} to explore, each with a question to ask yourself and a next step`);
  if (m) li.push(`<b>${m}</b> ${m === 1 ? 'item' : 'items'} worth a closer look`);
  li.push('Your score in each planning area');
  if (r.strengths.length) li.push('Your planning strengths');
  return `<div data-part="report-contents"><p class="muted" style="margin-bottom:4px">${esc(txt('ui.capture_contents_label', 'Based on your answers, your report includes:'))}</p><ul class="ov-list">${li.map(x => `<li>${x}</li>`).join('')}</ul></div>`;
}
function captureForm(withContents) {
  return `<form class="card" id="cap" novalidate data-part="capture"><h3>${t('ui.capture_heading')}</h3>${withContents ? reportContents() : ''}
    <label class="field" for="fn">${t('ui.capture_first_name_label')}</label><input id="fn" name="first_name" data-ps-title="First name" type="text" autocomplete="given-name" required aria-required="true">
    <label class="field" for="em">${t('ui.capture_email_label')}</label><input id="em" name="email" data-ps-title="Email" type="email" autocomplete="email" inputmode="email" required aria-required="true">
    <label class="field" for="ph">${t('ui.capture_phone_label')}</label><input id="ph" name="phone" data-ps-title="Phone" type="tel" autocomplete="tel-national" inputmode="tel" required aria-required="true" aria-describedby="phhint">
    <p class="hint" id="phhint">${t('ui.capture_phone_hint')}</p>
    <p class="fine" data-part="no-box-line">${t('cta.cta_report_disclosure')}</p>
    <label class="check" data-part="consent-sms"><input type="checkbox" id="c_sms"><span>${t('consent.sms_combined')}</span></label>
    <p class="fine" data-part="policy-line">${policyLine()}</p>
    <div class="err" id="caperr" role="alert"></div>
    <button class="btn primary" id="capbtn" type="submit" style="margin-top:14px">${t('cta.cta_report')}</button>
    <p class="fine" data-part="sent-note">${t('consent.sent_note')}</p></form>`;
}
// US mobile number: 10 digits after removing formatting and an optional leading 1; area code and exchange cannot start with 0 or 1.
function normalizePhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') d = d.slice(1);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d) ? d : null;
}
function renderFooter() {
  const f = document.getElementById('legal');
  if (f) f.innerHTML = `<p>${t('legal.footer')}</p><p>${policyLine()}</p><p><button type="button" class="pc" id="pc-open" aria-haspopup="dialog" aria-controls="pc-dialog">Your Privacy Choices</button></p>`;
}

// ---------- full report ----------
function reportView() {
  const r = st.result, seg = r.routing.segment;
  let h = `<h1 id="qh" tabindex="-1">${t('ui.report_heading')}</h1>`;
  if (st.send === 'failed') h += `<div class="card send-err" role="alert" data-part="send-error"><p>${t('ui.capture_error')}</p></div>${captureForm()}`;
  else if (!st.standalone) h += `<p class="muted">${t('ui.capture_confirmation')}</p>`;
  h += headCards(true);
  // 1.0.7: "your next steps" in the approved intro becomes a jump to the next-step card further down (wording unchanged). Qualified (Snapshot-first) visitors only, owner decision Dec 9.
  const jump = snapshotFirst(r.routing) ? t('report.intro').replace('your next steps', '<a href="#rmq-next" class="path-link" data-jump="next">your next steps</a>') : t('report.intro');
  h += `<p data-part="report-intro">${jump}</p>`;
  const items = [...r.gaps.map(q => ({ q, kind: 'gap' })), ...r.closerLook.map(q => ({ q, kind: 'closer_look' }))];
  for (const it of items) {
    const gapBody = it.q === 'C4' && st.answers.C4 === 'not_sure_what' ? 'gaps.C4.body_not_sure_what' : `gaps.${it.q}.body`;
    const body = it.kind === 'gap' ? gapBody : `closer_look.${it.q}.body`;
    h += `<div class="card" data-part="report-item" data-kind="${it.kind}" data-q="${it.q}">${it.kind === 'closer_look' ? `<div class="badge">${esc(txt('findings.closer_look_label', 'Worth a closer look'))}</div>` : ''}<h3>${t(`gaps.${it.q}.title`)}</h3>
      <p data-body="${body}">${t(body)}</p>
      <p><b>${t('ui.ask_yourself_label')}</b> ${t(`report.per_gap.${it.q}.ask_yourself`)}</p><p><b>${t('ui.next_step_label')}</b> ${t(`report.per_gap.${it.q}.next_step`)}</p></div>`;
  }
  for (const x of r.exposure) h += `<div class="card" data-part="report-exposure" data-code="${x}"><div class="badge">${esc(txt('findings.closer_look_label', 'Worth a closer look'))}</div><h3>${t(`exposure.${x}.title`)}</h3><p>${t(`exposure.${x}.body`)}</p></div>`;
  h += `<div class="card" data-part="areas"><h3>${t('ui.areas_heading')}</h3><table class="areas"><tbody>`;
  for (const a of r.areas) h += `<tr><th scope="row">${t(`report.areas.${a.id}.name`)}</th><td>${a.applicable ? a.score + ' ' + t('ui.score_out_of') : t(`report.areas.${a.id}.not_applicable`)}</td></tr>`;
  h += `</tbody></table></div>`;
  if (r.strengths.length) { h += `<div class="card" data-part="report-strengths"><h3>${t('ui.strengths_heading')}</h3>`; for (const s of r.strengths) h += `<p>${t(`strengths.${s}.line`)}</p>`; h += `</div>`; }
  if (snapshotFirst(r.routing)) h += whatNextCard(r.routing);   // 1.0.6: "What comes next?" (Meet Dave, Snapshot and Review buttons) moved here from the results page
  else if (seg !== 'exit') h += `<div class="card" data-part="snapshot-invite"><p>${t('report.snapshot_invitation')}</p>${ctaButton('cta_snapshot', 'primary')}</div>`;
  if (seg === 'eligible' && !snapshotFirst(r.routing)) h += `<div class="card" data-part="review-invite"><p>${t('report.review_invitation')}</p><button class="btn link" data-cta="cta_snapshot">${t('cta.cta_snapshot')}</button></div>`;
  // 1.0.7: on phones a Snapshot button stays at the bottom of the screen while the report scrolls (hidden while the next-step card is in view).
  if (snapshotFirst(r.routing)) h += `<div class="stickybar" data-part="sticky-next" id="stickynext"><button class="btn primary" data-cta="sticky_snapshot">${esc(txt('cta.sticky_snapshot', 'Next up: Your Retirement Snapshot'))}</button></div>`;
  h += `<p class="fine">${t('fine_print')}</p><div class="nav"><button class="btn link" id="restart">${esc(txt('ui.restart', 'Start over'))}</button></div>`;
  return h;
}

// ---------- Snapshot hand-off demo ----------
function buildRecord(id) {
  const r = st.result, now = Date.now();
  return { v: 1, id, versions: r.versions, answers: st.answers,
    result: { readiness: r.readiness, profile: r.profile, gaps: r.gaps, exposure: r.exposure, flags: r.flags, segment: r.routing.segment },
    utm: { first: st.utm, last: st.utm }, created: now, expires: now + 30 * DAY };
}
function snapshotUrl(id, withUtm) {
  const p = new URLSearchParams(id ? { qs: id } : {});
  if (withUtm) for (const [k, v] of Object.entries(st.utm)) p.set(k, v);
  const q = p.toString(); return SNAPSHOT_URL + (q ? '?' + q : '');
}
function handoff() {
  let id = st.sid;
  if (!st.standalone && st.result && Object.keys(st.answers).length) { id = st.sid || (st.sid = newId()); store('set', JSON.stringify(buildRecord(id))); }
  location.href = snapshotUrl(id, true);
}
// ---------- events ----------
function bind() {
  const choose = b => { const id = seq()[st.pos], q = QS[id]; answer(id, q.kind === 'scale' ? Number(b.dataset.v) : b.dataset.v); };
  document.querySelectorAll('.opt').forEach(b => b.addEventListener('click', () => choose(b)));
  document.querySelectorAll('[role=radiogroup]').forEach(g => g.addEventListener('keydown', e => {
    const opts = [...g.querySelectorAll('[role=radio]')], i = opts.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') j = (i + 1) % opts.length;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') j = (i - 1 + opts.length) % opts.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = opts.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(opts[i]); return; }
    if (j === null) return;
    e.preventDefault();
    opts.forEach((o, k) => { o.setAttribute('aria-checked', String(k === j)); o.tabIndex = k === j ? 0 : -1; });
    opts[j].focus();
  }));
  const back = document.getElementById('back');
  if (back) back.onclick = () => { st.pos = Math.max(0, st.pos - 1); st.shownAt = performance.now(); render(); focusHeading(); };
  const next = document.getElementById('next');
  if (next) next.onclick = () => { const v = document.getElementById('state').value; if (!v) { document.getElementById('err').textContent = txt('ui.error_required', 'Please choose an answer to continue.'); return; } answer('D2', v); };
  document.querySelectorAll('[data-cta]').forEach(b => b.addEventListener('click', e => {
    const k = b.dataset.cta;
    if (b.tagName === 'A') e.preventDefault();
    if (k === 'cta_snapshot' || k === 'link_snapshot' || k === 'path_snapshot' || k === 'sticky_snapshot') { track('QuizSnapshotClick', false, { placement: k === 'sticky_snapshot' ? 'sticky' : k === 'path_snapshot' ? 'path' : 'button' }); return handoff(); }
    if (k === 'cta_review' || k === 'path_review') { track('QuizReviewClick'); st.returnView = st.view; st.view = 'booking'; render(); window.scrollTo(0, 0); focusHeading(); return; }
    if (k === 'cta_report') { st.capture = 'open'; render(); const f = document.getElementById('fn'); if (f) f.focus(); }
  }));
  const cap = document.getElementById('cap');
  if (cap) cap.addEventListener('focusin', () => track('QuizReportFormStarted', true));
  if (cap) cap.onsubmit = e => {
    e.preventDefault();
    const fn = document.getElementById('fn').value.trim(), em = document.getElementById('em').value.trim(), err = document.getElementById('caperr');
    if (!fn) { err.textContent = txt('ui.capture_name_required', 'Please enter your first name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) { err.textContent = txt('ui.capture_email_invalid', 'Please enter a valid email address.'); return; }
    const ph = normalizePhone(document.getElementById('ph').value);
    if (!ph) { err.textContent = txt('ui.capture_phone_invalid', 'Enter a 10-digit US mobile number.'); document.getElementById('ph').focus(); return; }
    st.consent = { version: CONSENT_VERSION, sms_service: document.getElementById('c_sms').checked, sms_marketing: document.getElementById('c_sms').checked, at: new Date().toISOString() };
    if (!st.sid) st.sid = newId();
    document.getElementById('ph').value = ph;   // send the normalized 10-digit number
    sendReport(cap);
  };
  const nextCard = st.view === 'report' ? document.querySelector('[data-part=bridge],[data-part=snapshot-invite]') : null;
  if (nextCard) nextCard.id = 'rmq-next';
  document.querySelectorAll('[data-jump]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); track('QuizNextStepsJump');
    if (nextCard) { nextCard.scrollIntoView({ behavior: 'smooth', block: 'start' }); const hd = nextCard.querySelector('h3,button'); if (hd) { hd.tabIndex = -1; hd.focus({ preventScroll: true }); } }
  }));
  const sticky = document.getElementById('stickynext');
  document.body.classList.toggle('has-sticky', !!sticky);
  if (sticky && nextCard && 'IntersectionObserver' in window) new IntersectionObserver(en => { sticky.classList.toggle('off', en[0].isIntersecting); }).observe(nextCard);
  bindDave();
  const rs = document.getElementById('restart'); if (rs) rs.onclick = reset;
  const tr = document.getElementById('toresults'); if (tr) tr.onclick = () => { st.view = st.view === 'booking' && st.returnView ? st.returnView : 'results'; st.returnView = null; render(); focusHeading(); };
}
function reset() { Object.assign(st, { view: 'quiz', answers: {}, pos: 0, result: null, timings: [], capture: null, consent: null, sid: null, video: null, returnView: null, shownAt: performance.now(), completedAt: null, send: null, standalone: false, qcFired: false }); for (const k in tracked) delete tracked[k]; render(); focusHeading(); }

// ---------- production: Meet Dave video ----------
let vimeoApi = null;
function loadVimeoApi() {
  if (vimeoApi) return vimeoApi;
  vimeoApi = new Promise((res, rej) => {
    if (window.Vimeo && window.Vimeo.Player) return res(window.Vimeo);
    const s = document.createElement('script'); s.src = 'https://player.vimeo.com/api/player.js'; s.async = true;
    s.onload = () => res(window.Vimeo); s.onerror = rej; document.head.appendChild(s);
  });
  return vimeoApi;
}
function swapVideo() { const box = document.querySelector('[data-part=video]'); if (box) box.outerHTML = videoBlock(); bindDave(); }
function bindDave() {
  const dv = document.getElementById('davebtn');
  if (dv) dv.onclick = () => { track('QuizVideoPlay'); st.video = 'playing'; swapVideo(); watchVideoEnd(); };
}
// When the film ends, go back to the poster (ready to play from the start) instead of Vimeo's end screen.
function watchVideoEnd() {
  const f = document.querySelector('[data-part=video] iframe'); if (!f) return;
  loadVimeoApi().then(V => {
    if (!V || !V.Player || !f.isConnected) return;
    const p = new V.Player(f);
    p.on('ended', () => { if (st.video !== 'playing') return; st.video = null; swapVideo(); const b = document.getElementById('davebtn'); if (b) b.focus(); });
  }).catch(() => { /* the video still plays; only the return to the poster is lost */ });
}

// ---------- production: report delivery ----------
function hidden(f, name, title, value) {
  const i = document.createElement('input'); i.type = 'hidden'; i.name = name; i.value = value == null ? '' : String(value);
  i.setAttribute('data-ps-title', title); i.setAttribute('data-rmq-hidden', ''); f.appendChild(i);
}
function titled(list, kind) { return (list || []).map(q => q + ': ' + txt(`${kind}.${q}.title`, q)).join('; '); }
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64url(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
// Results only (no answers): profile, score, findings, areas and routing, enough to redraw the report.
function reportToken() {
  const r = st.result;
  return b64url(JSON.stringify({ v: 1, id: st.sid, ver: [r.versions.engine, r.versions.questionSet, r.versions.scoringRules, r.versions.copyLibraryLoaded],
    p: r.profile, s: r.readiness, g: r.gaps, c: r.closerLook, x: r.exposure, k: r.strengths,
    a: r.areas.map(a => [a.id, a.applicable ? a.score : null]), rt: [r.routing.segment, r.routing.primary, r.routing.secondary, r.routing.booking ? 1 : 0],
    c4: st.answers.C4 === 'not_sure_what' ? 1 : 0 }));
}
function readToken(tok) {
  try {
    const o = JSON.parse(unb64url(tok)), arr = x => Array.isArray(x) && x.every(v => typeof v === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(v));
    if (!o || o.v !== 1 || typeof o.p !== 'string' || !/^[a-z_]{1,40}$/.test(o.p) || typeof o.s !== 'number' || o.s < 0 || o.s > 100) return null;
    if (!arr(o.g) || !arr(o.c) || !arr(o.x) || !arr(o.k) || !Array.isArray(o.a) || !Array.isArray(o.rt)) return null;
    if (!get(`profiles.${o.p}.headline`)) return null;
    const segs = S.routing.segments, seg = o.rt[0];
    if (!Object.prototype.hasOwnProperty.call(segs, seg)) return null;
    const areas = o.a.filter(a => Array.isArray(a) && typeof a[0] === 'string' && /^[a-z_]{1,40}$/.test(a[0])).map(a => ({ id: a[0], applicable: typeof a[1] === 'number', score: typeof a[1] === 'number' ? a[1] : null }));
    return { id: typeof o.id === 'string' && /^[0-9a-f]{24}$/.test(o.id) ? o.id : null, c4: o.c4 === 1,
      result: { profile: o.p, readiness: o.s, gaps: o.g, closerLook: o.c, exposure: o.x, strengths: o.k, areas,
        routing: { segment: seg, primary: segs[seg].primary, secondary: segs[seg].secondary, booking: segs[seg].booking } } };
  } catch (e) { return null; }
}
// Internal test runs: ?test=1 or utm_source=internal_test on the quiz link (the intake workflow tags these and skips calls).
function isTest() { const p = new URLSearchParams(location.search); return p.get('test') === '1' || p.get('utm_source') === 'internal_test'; }
// Email-safe copy of the full report (inline styles only), dropped into the Q0 email as {{{contact.rmq_report_html}}}.
function reportHtml() {
  const r = st.result, seg = r.routing.segment, P = s => esc(txt(s, ''));
  const mail = { utm_source: 'ghl', utm_medium: 'email', utm_campaign: 'rmq_q0' };
  const snap = SNAPSHOT_URL + '?' + new URLSearchParams(Object.assign({ qs: st.sid }, mail)).toString();
  const H3 = 'font-family:Arial,Helvetica,sans-serif;font-size:18px;line-height:1.3;color:#0F2D52;margin:0 0 6px';
  const Pp = 'margin:0 0 10px';
  const btn = (href, label) => `<p style="margin:16px 0"><a href="${esc(href)}" style="display:inline-block;background:#1A56C8;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:8px">${esc(label)}</a></p>`;
  let h = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#22324A">`;
  h += `<h2 style="font-family:Arial,Helvetica,sans-serif;font-size:22px;line-height:1.3;color:#0F2D52;margin:0 0 6px">${P(`profiles.${r.profile}.headline`)}</h2><p style="${Pp}">${P(`profiles.${r.profile}.description`)}</p>`;
  h += `<p style="margin:0 0 4px"><b>${P('score.label')}:</b> ${esc(r.readiness)} ${P('ui.score_out_of')}</p><p style="margin:0 0 16px;font-size:13px;color:#4A5668">${P('score.disclaimer')}</p>`;
  h += `<p style="${Pp}">${P('report.intro')}</p>`;
  const items = [...r.gaps.map(q => ({ q, kind: 'gap' })), ...r.closerLook.map(q => ({ q, kind: 'closer_look' }))];
  for (const it of items) {
    const body = it.kind === 'gap' ? (it.q === 'C4' && st.answers.C4 === 'not_sure_what' ? 'gaps.C4.body_not_sure_what' : `gaps.${it.q}.body`) : `closer_look.${it.q}.body`;
    h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px">`;
    if (it.kind === 'closer_look') h += `<div style="font-size:13px;font-weight:bold;color:#1A56C8;margin:0 0 4px">${esc(txt('findings.closer_look_label', 'Worth a closer look'))}</div>`;
    h += `<h3 style="${H3}">${P(`gaps.${it.q}.title`)}</h3><p style="${Pp}">${P(body)}</p>`;
    h += `<p style="${Pp}"><b>${P('ui.ask_yourself_label')}</b> ${P(`report.per_gap.${it.q}.ask_yourself`)}</p><p style="${Pp}"><b>${P('ui.next_step_label')}</b> ${P(`report.per_gap.${it.q}.next_step`)}</p></div>`;
  }
  for (const x of r.exposure) h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px"><div style="font-size:13px;font-weight:bold;color:#1A56C8;margin:0 0 4px">${esc(txt('findings.closer_look_label', 'Worth a closer look'))}</div><h3 style="${H3}">${P(`exposure.${x}.title`)}</h3><p style="${Pp}">${P(`exposure.${x}.body`)}</p></div>`;
  h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px"><h3 style="${H3}">${P('ui.areas_heading')}</h3><table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">`;
  for (const a of r.areas) h += `<tr><td style="padding:6px 0;border-bottom:1px solid #EEF2F7">${P(`report.areas.${a.id}.name`)}</td><td style="padding:6px 0;border-bottom:1px solid #EEF2F7;text-align:right;white-space:nowrap">${a.applicable ? esc(a.score) + ' ' + P('ui.score_out_of') : P(`report.areas.${a.id}.not_applicable`)}</td></tr>`;
  h += `</table></div>`;
  if (r.strengths.length) { h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px"><h3 style="${H3}">${P('ui.strengths_heading')}</h3>`; for (const k of r.strengths) h += `<p style="${Pp}">${P(`strengths.${k}.line`)}</p>`; h += `</div>`; }
  if (seg !== 'exit') {
    h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px">`;
    h += snapshotFirst(r.routing) ? `<h3 style="${H3}">${P('snapshot_overview.heading')}</h3><p style="${Pp}">${P('snapshot_overview.lead')}</p><p style="${Pp}">${P('snapshot_overview.list_intro')}</p><ul style="margin:0 0 10px;padding-left:20px"><li>${P('snapshot_overview.item_1')}</li><li>${P('snapshot_overview.item_2')}</li><li>${P('snapshot_overview.item_3')}</li></ul>` : `<p style="${Pp}">${P('report.snapshot_invitation')}</p>`;
    h += btn(snap, txt('cta.cta_snapshot', 'Get My Retirement Snapshot')) + `</div>`;
  }
  if (seg === 'eligible') h += `<div style="border-top:1px solid #DDE4EE;padding:12px 0 2px"><p style="${Pp}">${P('report.review_invitation')}</p><p style="${Pp}"><a href="${esc(BOOKING_URL)}" style="color:#1A56C8;font-weight:bold">${esc(txt('cta.cta_review', 'Schedule my Retirement Clarity Review'))}</a></p></div>`;
  h += `<p style="margin:14px 0 0;font-size:13px;color:#4A5668">${P('fine_print')}</p></div>`;
  return h;
}
function sendReport(form) {
  const r = st.result, a = st.answers, btn = document.getElementById('capbtn'), err = document.getElementById('caperr');
  if (btn) { btn.disabled = true; btn.textContent = txt('ui.capture_submitting', 'Preparing your score and report…'); }
  if (err) err.textContent = '';
  form.querySelectorAll('input[data-rmq-hidden]').forEach(el => el.remove());
  const rows = [
    ['rmq_session_id', 'RMQ session id', st.sid], ['rmq_completed_at', 'RMQ completed at', st.completedAt],
    ['rmq_versions', 'RMQ versions', `rm-quiz ${r.versions.engine} / ${r.versions.questionSet} / ${r.versions.scoringRules} / ${r.versions.thresholds} / copy ${r.versions.copyLibraryLoaded} / ${PAGE_VERSION}`],   // plain text: GHL turns JSON-looking strings into objects
    ['rmq_household', 'RMQ household', a.A2], ['rmq_retirement_timing', 'RMQ retirement timing', a.A1],
    ['rmq_state', 'RMQ state', a.D2], ['rmq_savings_band', 'RMQ savings band', a.D1],
    ['rmq_segment', 'RMQ segment', r.routing.segment], ['rmq_booking_eligible', 'RMQ booking eligible', r.routing.booking ? 'yes' : 'no'],
    ['rmq_readiness_score', 'RMQ readiness score', r.readiness], ['rmq_confidence_score', 'RMQ confidence score', r.confidence],
    ['rmq_profile', 'RMQ profile', r.profile], ['rmq_profile_headline', 'RMQ profile headline', txt(`profiles.${r.profile}.headline`, r.profile)],
    ['rmq_gaps', 'RMQ gaps', titled(r.gaps, 'gaps')], ['rmq_closer_look', 'RMQ closer look', titled(r.closerLook, 'gaps')],
    ['rmq_exposure', 'RMQ exposure', titled(r.exposure, 'exposure')],
    ['rmq_strength', 'RMQ strength', r.strengths.map(q => q + ': ' + txt(`strengths.${q}.line`, q)).join('; ')],
    ['rmq_flags', 'RMQ flags', r.flags.join(', ')],
    ['rmq_snapshot_link', 'RMQ snapshot link', snapshotUrl(st.sid, false)],
    ['rmq_report_link', 'RMQ report link', REPORT_URL + '#r=' + reportToken()],
    ['rmq_consent_sms_service', 'RMQ consent sms service', st.consent.sms_service ? 'yes' : 'no'],
    ['rmq_consent_sms_service_text', 'RMQ consent sms service text', txt('consent.sms_combined', '')],
    ['rmq_consent_sms_marketing', 'RMQ consent sms marketing', st.consent.sms_marketing ? 'yes' : 'no'],
    ['rmq_consent_sms_marketing_text', 'RMQ consent sms marketing text', txt('consent.sms_combined', '')],
    ['rmq_consent_version', 'RMQ consent version', st.consent.version], ['rmq_consent_recorded_at', 'RMQ consent recorded at', st.consent.at],
    ['rmq_consent_page_url', 'RMQ consent page url', location.origin + location.pathname],
    ['rmq_utm_source', 'RMQ utm source', st.utm.utm_source], ['rmq_utm_medium', 'RMQ utm medium', st.utm.utm_medium],
    ['rmq_utm_campaign', 'RMQ utm campaign', st.utm.utm_campaign], ['rmq_utm_content', 'RMQ utm content', st.utm.utm_content],
    ['rmq_utm_term', 'RMQ utm term', st.utm.utm_term],
    ['rmq_answers_json', 'RMQ answers json', 'rm-quiz-answers/1 ' + JSON.stringify(a)],
    ['test', 'Test submission', isTest() ? 'yes' : 'no']
  ];
  for (const [n, title, v] of rows) hidden(form, n, title, v);
  const payload = { source: 'readiness-check', form: 'readiness_report', test: isTest() ? 'yes' : 'no',
    first_name: form.querySelector('#fn').value.trim(), email: form.querySelector('#em').value.trim(), phone: '+1' + form.querySelector('#ph').value };
  for (const [n, , v] of rows) if (n.indexOf('rmq_') === 0) payload[n] = v == null ? '' : String(v);
  payload.rmq_report_html = reportHtml();
  let settled = false;
  const done = ok => {
    if (settled) return; settled = true;
    st.send = ok ? 'sent' : 'failed'; st.capture = ok ? 'done' : 'open';
    if (ok) track('QuizReportRequested', true);
    st.view = 'report'; render(); window.scrollTo(0, 0); focusHeading();
  };
  const timer = setTimeout(() => done(false), 20000);
  // Perspective keeps its own contact record (best effort); GHL receives the lead and sends the report, so its answer decides success.
  try { if (window.perspective && window.perspective.submitForm) Promise.resolve(window.perspective.submitForm(form)).catch(() => {}); } catch (e) { /* tracking never blocks delivery */ }
  fetch(GHL_WEBHOOK, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    .then(r => { clearTimeout(timer); done(r.ok); }, () => { clearTimeout(timer); done(false); });
}

// ---------- production: Meta Pixel (opt-out model shared with the Snapshot; never Lead) ----------
const PIXEL_ID = '1853886582302095';
let pixelLoaded = false;
function adsAllowed() { try { return !!(window.__rmPrivacy && window.__rmPrivacy.ads()); } catch (e) { return false; } }
function loadPixel() {
  if (pixelLoaded || !adsAllowed()) return;
  pixelLoaded = true;
  !function (f, b, e, v, n, t, s) { if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0; t.src = v;
    s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s); }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  window.fbq('init', PIXEL_ID);
  window.fbq('track', 'PageView');
}
// Click tracking (1.0.6): event names only, never answers, scores or contact details. Follows the same privacy choice as the pixel.
const tracked = {};
function track(name, once, params) {
  if (once && tracked[name]) return; tracked[name] = true;
  try { if (adsAllowed()) { loadPixel(); window.fbq('trackCustom', name, params || {}); } } catch (e) { /* tracking never breaks the quiz */ }
}
function quizCompleted() {
  if (st.qcFired) return; st.qcFired = true;
  try { if (adsAllowed()) { loadPixel(); window.fbq('trackCustom', 'QuizCompleted'); } } catch (e) { /* tracking never breaks the quiz */ }
}

// ---------- start ----------
function boot() {
  if (!E || typeof SETTINGS_TEXT !== 'string' || typeof COPY_TEXT !== 'string') {
    document.getElementById('app').innerHTML = '<div class="card" role="alert"><h2>We could not load the Readiness Check.</h2><p>Please check your connection and refresh the page.</p></div>';
    return;
  }
  store('get');
  const tok = window.__rmqReport ? readToken(window.__rmqReport) : null;
  if (tok) { st.standalone = true; st.sid = tok.id; st.result = tok.result; st.answers = tok.c4 ? { C4: 'not_sure_what' } : {}; st.send = 'sent'; st.view = 'report'; }
  render();
  loadPixel();
  try { if (window.__perspectiveConsent) window.__perspectiveConsent.onGrant('marketing', loadPixel); } catch (e) { /* no consent api */ }
}
boot();

})();
