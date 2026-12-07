/*! RetireMentum Retirement Income Readiness Check — scoring engine rm-quiz 1.2.1
 *  1.2.1 (Nov 29): defensive input handling (own-property maps, plain-object answers) and loaded-copy
 *  version stamping, per RV-QUIZ-001. No scoring change from 1.2.0.
 *  Pure function: score(answers, settings) -> result. No page code, no network, no storage.
 *  Same answers + same settings version => same result.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RMQuiz = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ENGINE_VERSION = 'rm-quiz 1.2.1';
  var hasOwn = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // Accept only a plain object; copy its own enumerable properties into a prototype-free map.
  function normalizeAnswers(answers) {
    if (answers === null || typeof answers !== 'object' || Array.isArray(answers)) return null;
    var proto = Object.getPrototypeOf(answers);
    if (proto !== Object.prototype && proto !== null) return null;
    var out = Object.create(null), keys = Object.keys(answers);
    for (var i = 0; i < keys.length; i++) out[keys[i]] = answers[keys[i]];
    return out;
  }

  function byId(list) {
    var m = Object.create(null);
    for (var i = 0; i < list.length; i++) m[list[i].id] = list[i];
    return m;
  }

  // Which questions a visitor sees, given the answers so far.
  function isShown(q, answers) {
    if (!q.showIf) return true;
    var a = answers[q.showIf.question];
    return q.showIf.in.indexOf(a) !== -1;
  }

  function shownQuestions(answers, settings) {
    var out = [];
    for (var i = 0; i < settings.questions.length; i++) {
      var q = settings.questions[i];
      if (isShown(q, answers)) out.push(q.id);
    }
    return out;
  }

  function optionOf(q, value) {
    if (!q.options) return null;
    for (var i = 0; i < q.options.length; i++) if (q.options[i].id === value) return q.options[i];
    return null;
  }

  function validate(answers, settings) {
    var errors = [], qs = byId(settings.questions), shown = shownQuestions(answers, settings);
    for (var i = 0; i < shown.length; i++) {
      var q = qs[shown[i]], v = answers[q.id];
      if (v === undefined || v === null || v === '') { errors.push({ question: q.id, error: 'missing' }); continue; }
      if (q.kind === 'scale') {
        if (typeof v !== 'number' || v % 1 !== 0 || v < q.min || v > q.max) errors.push({ question: q.id, error: 'out_of_range' });
      } else if (q.kind === 'state') {
        var r = settings.routing;
        if (v !== r.outsideUS && r.states.indexOf(v) === -1) errors.push({ question: q.id, error: 'unknown_state' });
      } else if (!optionOf(q, v)) {
        errors.push({ question: q.id, error: 'unknown_option' });
      }
    }
    var keys = Object.keys(answers);
    for (var j = 0; j < keys.length; j++) {
      var k = keys[j];
      if (!hasOwn(qs, k)) errors.push({ question: k, error: 'unknown_question' });
      else if (shown.indexOf(k) === -1) errors.push({ question: k, error: 'answered_but_not_shown' });
    }
    return errors;
  }

  function topicRank(settings, id) {
    var i = settings.topicOrder.indexOf(id);
    return i === -1 ? 999 : i;
  }

  function matches(rule, answers) {
    return rule && rule.in.indexOf(answers[rule.question]) !== -1;
  }

  // context (optional): { copy: <loaded copy-library object> } so the result records what was actually loaded.
  function score(rawAnswers, settings, context) {
    var answers = normalizeAnswers(rawAnswers);
    var loadedCopy = context && context.copy && typeof context.copy.version === 'string' ? context.copy.version : null;
    var errors = answers ? validate(answers, settings) : [{ question: null, error: 'answers_not_plain_object' }];
    var versions = {
      engine: ENGINE_VERSION,
      questionSet: settings.versions.questionSet,
      scoringRules: settings.versions.scoringRules,
      thresholds: settings.versions.thresholds,
      copyLibrary: settings.versions.copyLibraryExpected,
      copyLibraryLoaded: loadedCopy,
      copyLibraryMatches: loadedCopy === null ? null : loadedCopy === settings.versions.copyLibraryExpected
    };
    if (errors.length) return { ok: false, errors: errors, versions: versions };

    var qs = byId(settings.questions), shown = shownQuestions(answers, settings), t = settings.thresholds;

    // Per-question points for scored, shown, applicable questions.
    var scored = {};   // id -> { points, max }
    var notApplicable = [];
    for (var i = 0; i < shown.length; i++) {
      var q = qs[shown[i]];
      if (!q.scored) continue;
      var opt = optionOf(q, answers[q.id]);
      if (opt.notScored) { notApplicable.push(q.id); continue; }
      scored[q.id] = { points: opt.points, max: q.max };
    }

    // Areas (weights scale points; all 1.0 at launch).
    var areas = [], earnedW = 0, possibleW = 0;
    for (var a = 0; a < settings.areas.length; a++) {
      var area = settings.areas[a], e = 0, p = 0;
      for (var j = 0; j < area.questions.length; j++) {
        var s = scored[area.questions[j]];
        if (s) { e += s.points; p += s.max; }
      }
      areas.push({ id: area.id, earned: e, possible: p, score: p ? Math.round(100 * e / p) : null, applicable: p > 0 });
      earnedW += area.weight * e;
      possibleW += area.weight * p;
    }
    var earned = 0, possible = 0;
    for (var id in scored) if (Object.prototype.hasOwnProperty.call(scored, id)) { earned += scored[id].points; possible += scored[id].max; }
    var readiness = possibleW ? Math.round(100 * earnedW / possibleW) : null;

    // Confidence (hidden).
    var parts = settings.confidence.parts, sum = 0;
    for (var c = 0; c < parts.length; c++) {
      var cq = qs[parts[c].question], pts;
      if (cq.kind === 'scale') pts = answers[cq.id] - 1;
      else pts = optionOf(cq, answers[cq.id]).points;
      sum += pts / parts[c].max;
    }
    var confidence = Math.round(100 * sum / parts.length);

    // Profile.
    var hiR = readiness >= t.readinessPrepared, hiC = confidence >= t.confidenceConfident, pr = settings.profiles;
    var profile = hiR ? (hiC ? pr.highReadinessHighConfidence : pr.highReadinessLowConfidence)
                      : (hiC ? pr.lowReadinessHighConfidence : pr.lowReadinessLowConfidence);

    // Gaps, closer-look items, strengths.
    var gaps = [], closer = [], strengths = [];
    for (var g in scored) {
      if (!Object.prototype.hasOwnProperty.call(scored, g)) continue;
      var item = { question: g, points: scored[g].points };
      if (item.points <= t.gapMaxPoints) gaps.push(item);
      else if (item.points === t.closerLookPoints) closer.push(item);
      if (item.points >= t.strengthMinPoints) strengths.push(item);
    }
    gaps.sort(function (x, y) { return x.points - y.points || topicRank(settings, x.question) - topicRank(settings, y.question); });
    closer.sort(function (x, y) { return topicRank(settings, x.question) - topicRank(settings, y.question); });
    strengths.sort(function (x, y) { return y.points - x.points || topicRank(settings, x.question) - topicRank(settings, y.question); });

    var shownFindings = [];
    for (var k = 0; k < gaps.length && shownFindings.length < t.gapsShown; k++) shownFindings.push({ question: gaps[k].question, points: gaps[k].points, kind: 'gap' });
    for (var m = 0; m < closer.length && shownFindings.length < t.gapsShown; m++) shownFindings.push({ question: closer[m].question, points: closer[m].points, kind: 'closer_look' });
    var stressTestMessage = gaps.length === 0 && closer.length === 0;

    // Exposure findings (separate from gaps; always shown when triggered).
    var exposure = [];
    for (var x = 0; x < settings.exposure.length; x++) if (matches(settings.exposure[x].when, answers)) exposure.push(settings.exposure[x].code);

    // Flags (internal only).
    var flags = [];
    for (var f = 0; f < settings.flags.length; f++) {
      var fr = settings.flags[f];
      if (fr.when && matches(fr.when, answers)) flags.push(fr.code);
      if (fr.whenPointsAtMost) {
        var sp = scored[fr.whenPointsAtMost.question];
        if (sp && sp.points <= fr.whenPointsAtMost.points) flags.push(fr.code);
      }
    }
    if (exposure.length) flags.push('high_reliance');
    if (settings.profileFlags[profile]) flags.push(settings.profileFlags[profile]);

    // Routing (never affects scores).
    var r = settings.routing, state = answers.D2, segment;
    if (state === r.outsideUS || r.exitStates.indexOf(state) !== -1) segment = 'exit';
    else if (r.underLineOptions.indexOf(answers.D1) !== -1) segment = 'under_line';
    else if (r.noBookingStates.indexOf(state) !== -1) segment = 'no_booking';
    else segment = 'eligible';
    var seg = r.segments[segment];

    return {
      ok: true,
      versions: versions,
      household: answers.A2,
      questionsShown: shown,
      notApplicable: notApplicable,
      points: { earned: earned, possible: possible },
      readiness: readiness,
      confidence: confidence,
      areas: areas,
      profile: profile,
      strength: strengths.length ? strengths[0].question : null,
      strengths: strengths.map(function (s) { return s.question; }),
      gaps: gaps.map(function (s) { return s.question; }),
      closerLook: closer.map(function (s) { return s.question; }),
      findingsShown: shownFindings,
      stressTestMessage: stressTestMessage,
      exposure: exposure,
      flags: flags,
      routing: { segment: segment, primary: seg.primary, secondary: seg.secondary, booking: seg.booking }
    };
  }

  return {
    version: ENGINE_VERSION,
    score: score,
    validate: function (a, st) { var n = normalizeAnswers(a); return n ? validate(n, st) : [{ question: null, error: 'answers_not_plain_object' }]; },
    shownQuestions: function (a, st) { var n = normalizeAnswers(a); return n ? shownQuestions(n, st) : []; }
  };
});
