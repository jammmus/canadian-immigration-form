/*!
 * CRS Score Calculator (unofficial)
 * Estimates an Express Entry Comprehensive Ranking System (CRS) score.
 *
 * The questions, flow and point values mirror IRCC's official calculator
 * as updated for the rules in effect from November 3, 2026:
 * https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score.html
 *
 * Usage:
 *   <div data-crs-calculator></div>
 *   <link rel="stylesheet" href="crs-calculator.css">
 *   <script src="crs-calculator.js"></script>
 *
 * Every mounted calculator fires a "crs:calculated" event (bubbles) with
 * event.detail = { total, breakdown, answers } each time a score is shown.
 * Scoring alone: CRSCalculator.score(answers).
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * Scoring tables
   * ------------------------------------------------------------------ */

  var LINKS = {
    official: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score.html',
    criteria: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score/crs-criteria.html',
    highWage: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score/high-wage.html#list',
    noc: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/find-national-occupation-code.html',
    jobOffer: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/job-offer.html',
    ineligibleEmployers: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/work-canada/employers-non-compliant.html',
    languageTest: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/documents/language-test.html'
  };

  // Every language-score dropdown uses the CLB/NCLC level as its value.
  // All per-level point tables below are indexed in this order.
  var CLB_LEVELS = [10, 9, 8, 7, 6, 5, 4, 0];

  var FOL_POINTS = { withSpouse: [32, 29, 22, 16, 8, 6, 6, 0], single: [34, 31, 23, 17, 9, 6, 6, 0] };
  var SOL_POINTS = [6, 6, 3, 3, 1, 1, 0, 0];
  var SPOUSE_LANG_POINTS = [5, 5, 3, 3, 1, 1, 0, 0];

  // Score ranges per test, one row per CLB level: [speaking, listening, reading, writing].
  var TESTS = {
    celpip: {
      name: 'CELPIP-G', lang: 'en',
      ranges: [
        ['10 - 12', '10 - 12', '10 - 12', '10 - 12'],
        ['9', '9', '9', '9'],
        ['8', '8', '8', '8'],
        ['7', '7', '7', '7'],
        ['6', '6', '6', '6'],
        ['5', '5', '5', '5'],
        ['4', '4', '4', '4'],
        ['M, 0 - 3', 'M, 0 - 3', 'M, 0 - 3', 'M, 0 - 3']
      ]
    },
    ielts: {
      name: 'IELTS General Training', lang: 'en',
      ranges: [
        ['7.5 - 9.0', '8.5 - 9.0', '8.0 - 9.0', '7.5 - 9.0'],
        ['7.0', '8.0', '7.0 - 7.5', '7.0'],
        ['6.5', '7.5', '6.5', '6.5'],
        ['6.0', '6.0 - 7.0', '6.0', '6.0'],
        ['5.5', '5.5', '5.0 - 5.5', '5.5'],
        ['5.0', '5.0', '4.0 - 4.5', '5.0'],
        ['4.0 - 4.5', '4.5', '3.5', '4.0 - 4.5'],
        ['0 - 3.5', '0 - 4.0', '0 - 3.0', '0 - 3.5']
      ]
    },
    pte: {
      name: 'PTE Core', lang: 'en',
      ranges: [
        ['89 - 90', '89 - 90', '88 - 90', '90'],
        ['84 - 88', '82 - 88', '78 - 87', '88 - 89'],
        ['76 - 83', '71 - 81', '69 - 77', '79 - 87'],
        ['68 - 75', '60 - 70', '60 - 68', '69 - 78'],
        ['59 - 67', '50 - 59', '51 - 59', '60 - 68'],
        ['51 - 58', '39 - 49', '42 - 50', '51 - 59'],
        ['42 - 50', '28 - 38', '33 - 41', '41 - 50'],
        ['0 - 41', '0 - 27', '0 - 32', '0 - 40']
      ]
    },
    tef: {
      name: 'TEF Canada', lang: 'fr',
      ranges: [
        ['393 - 450', '316 - 360', '263 - 300', '393 - 450'],
        ['371 - 392', '298 - 315', '248 - 262', '371 - 392'],
        ['349 - 370', '280 - 297', '233 - 247', '349 - 370'],
        ['310 - 348', '249 - 279', '207 - 232', '310 - 348'],
        ['271 - 309', '217 - 248', '181 - 206', '271 - 309'],
        ['226 - 270', '181 - 216', '151 - 180', '226 - 270'],
        ['181 - 225', '145 - 180', '121 - 150', '181 - 225'],
        ['0 - 180', '0 - 144', '0 - 120', '0 - 180']
      ]
    },
    tcf: {
      name: 'TCF Canada', lang: 'fr',
      ranges: [
        ['16 - 20', '549 - 699', '549 - 699', '16 - 20'],
        ['14 - 15', '523 - 548', '524 - 548', '14 - 15'],
        ['12 - 13', '503 - 522', '499 - 523', '12 - 13'],
        ['10 - 11', '458 - 502', '453 - 498', '10 - 11'],
        ['7 - 9', '398 - 457', '406 - 452', '7 - 9'],
        ['6', '369 - 397', '375 - 405', '6'],
        ['4 - 5', '331 - 368', '342 - 374', '4 - 5'],
        ['0 - 3', '0 - 330', '0 - 341', '0 - 3']
      ]
    }
  };
  var ABILITIES = ['speaking', 'listening', 'reading', 'writing'];
  var ABILITY_LABELS = { speaking: 'Speaking', listening: 'Listening', reading: 'Reading', writing: 'Writing' };

  // [with accompanying spouse, without], index = age - 17 (17 = "17 or less", 45 = "45 or more").
  var AGE_POINTS = [
    [0, 0], [90, 99], [95, 105],
    [100, 110], [100, 110], [100, 110], [100, 110], [100, 110],
    [100, 110], [100, 110], [100, 110], [100, 110], [100, 110],
    [95, 105], [90, 99], [85, 94], [80, 88], [75, 83], [70, 77], [65, 72],
    [60, 66], [55, 61], [50, 55], [45, 50], [35, 39], [25, 28], [15, 17], [5, 6],
    [0, 0]
  ];

  // tier: 0 = no transferability points, 1 = 1–3 year post-secondary, 2 = two+ credentials / master's / PhD
  var EDUCATION = {
    'none':        { label: 'None, or less than secondary (high school)', points: [0, 0], spouse: 0, tier: 0 },
    'secondary':   { label: 'Secondary diploma (high school graduation)', points: [28, 30], spouse: 2, tier: 0 },
    'one-year':    { label: 'One-year program at a university, college, trade or technical school, or other institute', points: [84, 90], spouse: 6, tier: 1 },
    'two-year':    { label: 'Two-year program at a university, college, trade or technical school, or other institute', points: [91, 98], spouse: 7, tier: 1 },
    'bachelors':   { label: "Bachelor's degree (three or more year program at a university, college, trade or technical school, or other institute)", points: [112, 120], spouse: 8, tier: 1 },
    'two-or-more': { label: 'Two or more certificates, diplomas or degrees. One must be for a program of three or more years', points: [119, 128], spouse: 9, tier: 2 },
    'masters':     { label: "Master's degree, or professional degree needed to practice in a licensed profession", points: [126, 135], spouse: 10, tier: 2 },
    'phd':         { label: 'Doctoral level university degree (PhD)', points: [140, 150], spouse: 10, tier: 2 }
  };

  // Index = years of Canadian skilled work experience (5 = "5 years or more").
  var CANADIAN_WORK_POINTS = { withSpouse: [0, 35, 46, 56, 63, 70], single: [0, 40, 53, 64, 72, 80] };
  var SPOUSE_WORK_POINTS = [0, 5, 7, 8, 9, 10];
  var JOB_OFFER_POINTS = { '2x': 100, '1.5x': 70, '1.3x': 50 };
  var STUDY_BONUS = { 'secondary': 0, 'one-two-year': 15, 'three-year-plus': 30 };

  /* ------------------------------------------------------------------ *
   * Scoring
   * ------------------------------------------------------------------ */

  function hasAccompanyingSpouse(a) {
    return (a.maritalStatus === 'married' || a.maritalStatus === 'common-law') &&
      a.spouseCitizen === 'no' && a.spouseJoining === 'yes';
  }

  function levelIndex(clb) { return CLB_LEVELS.indexOf(Number(clb)); }
  function clbs(a, prefix) { return ABILITIES.map(function (ab) { return Number(a[prefix + cap(ab)]); }); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function minOf(arr) { return Math.min.apply(null, arr); }
  function sumPoints(levels, table) {
    return levels.reduce(function (t, clb) { return t + (table[levelIndex(clb)] || 0); }, 0);
  }
  // 0 = any ability below CLB 7, 1 = all CLB 7+, 2 = all CLB 9+
  function languageTier(levels) { var m = minOf(levels); return m >= 9 ? 2 : m >= 7 ? 1 : 0; }

  function score(a) {
    var withSpouse = hasAccompanyingSpouse(a);
    var col = withSpouse ? 0 : 1;
    var hasSol = a.solTest && a.solTest !== 'none';
    var fol = clbs(a, 'fol');
    var sol = hasSol ? clbs(a, 'sol') : [];
    var edu = EDUCATION[a.education];
    var canWork = Number(a.canadianWork) || 0;
    var foreignWork = Number(a.foreignWork) || 0;

    /* Core / human capital */
    var age = AGE_POINTS[Number(a.age) - 17][col];
    var education = edu.points[col];
    var firstLanguage = sumPoints(fol, withSpouse ? FOL_POINTS.withSpouse : FOL_POINTS.single);
    var secondLanguage = hasSol ? sumPoints(sol, SOL_POINTS) : 0;
    if (withSpouse && secondLanguage > 22) secondLanguage = 22;

    // Labour market integration factor (replaces Canadian work experience from Nov 3, 2026):
    // the higher of (Canadian work experience + high-wage experience) or a high-wage job offer.
    var canadianWork = (withSpouse ? CANADIAN_WORK_POINTS.withSpouse : CANADIAN_WORK_POINTS.single)[canWork];
    var highWage = 0;
    if (canWork >= 1 && a.highWage === 'yes') {
      highWage = a.highWage2x === 'yes' ? 70 : a.highWage15x === 'yes' ? 40 : 20;
    }
    var jobOffer = a.jobOffer === 'yes' ? (JOB_OFFER_POINTS[a.jobOfferLevel] || 0) : 0;
    var labourMarket = Math.max(canadianWork + highWage, jobOffer);
    var core = age + education + firstLanguage + secondLanguage + labourMarket;

    /* Spouse / common-law partner */
    var spouseEducation = 0, spouseLanguage = 0, spouseWork = 0;
    if (withSpouse) {
      spouseEducation = EDUCATION[a.spouseEducation].spouse;
      spouseWork = SPOUSE_WORK_POINTS[Number(a.spouseCanadianWork)];
      if (a.spouseTest && a.spouseTest !== 'none') spouseLanguage = sumPoints(clbs(a, 'spouse'), SPOUSE_LANG_POINTS);
    }
    var spouse = spouseEducation + spouseLanguage + spouseWork;

    /* Skill transferability */
    var langTier = languageTier(fol);
    var minFol = minOf(fol);
    var eduLanguage = 0, eduCanadianWork = 0;
    if (edu.tier > 0) {
      if (langTier > 0) eduLanguage = edu.tier === 1 ? (langTier === 2 ? 25 : 13) : (langTier === 2 ? 50 : 25);
      if (canWork > 0) eduCanadianWork = edu.tier === 1 ? (canWork === 1 ? 13 : 25) : (canWork === 1 ? 25 : 50);
    }
    var educationSubtotal = Math.min(50, eduLanguage + eduCanadianWork);

    var foreignLanguage = 0, foreignCanadian = 0;
    if (foreignWork >= 1) {
      var big = foreignWork >= 3; // 3+ years doubles both grids
      if (langTier > 0) foreignLanguage = big ? (langTier === 2 ? 50 : 25) : (langTier === 2 ? 25 : 13);
      if (canWork > 0) foreignCanadian = big ? (canWork === 1 ? 25 : 50) : (canWork === 1 ? 13 : 25);
    }
    var foreignSubtotal = Math.min(50, foreignLanguage + foreignCanadian);

    var certificate = 0;
    if (a.certificate === 'yes') certificate = minFol >= 7 ? 50 : minFol >= 5 ? 25 : 0;

    var skill = Math.min(100, educationSubtotal + foreignSubtotal + certificate);

    /* Additional points */
    var study = a.canadianEducation === 'yes' ? (STUDY_BONUS[a.canadianEducationLevel] || 0) : 0;
    var nomination = a.nomination === 'yes' ? 600 : 0;
    var sibling = a.sibling === 'yes' ? 15 : 0;
    var french = 0;
    if (TESTS[a.folTest].lang === 'fr') {
      // French first: NCLC 7+ in all four = 25, or 50 with CLB 5+ in all four English abilities.
      if (minFol >= 7) french = hasSol ? (minOf(sol) >= 5 ? 50 : 25) : 25;
    } else if (hasSol && TESTS[a.solTest].lang === 'fr' && minOf(sol) >= 7) {
      // English first, French second: NCLC 7+ in French = 25, or 50 with CLB 5+ in English.
      french = minFol >= 5 ? 50 : 25;
    }
    var additional = Math.min(600, study + nomination + sibling + french);

    return {
      total: core + spouse + skill + additional,
      withSpouse: withSpouse,
      core: { age: age, education: education, firstLanguage: firstLanguage, secondLanguage: secondLanguage,
        labourMarket: labourMarket, subtotal: core },
      spouse: { education: spouseEducation, language: spouseLanguage, canadianWork: spouseWork, subtotal: spouse },
      skill: {
        educationLanguage: eduLanguage, educationCanadianWork: eduCanadianWork, educationSubtotal: educationSubtotal,
        foreignLanguage: foreignLanguage, foreignCanadianWork: foreignCanadian, foreignSubtotal: foreignSubtotal,
        certificate: certificate, subtotal: skill
      },
      additional: { nomination: nomination, study: study, sibling: sibling, french: french, subtotal: additional }
    };
  }

  /* ------------------------------------------------------------------ *
   * Questions
   * Each field is shown only when show(answers) is true, where answers
   * holds only the fields currently shown above it.
   * ------------------------------------------------------------------ */

  var YES_NO = [['no', 'No'], ['yes', 'Yes']];
  var EDUCATION_OPTIONS = Object.keys(EDUCATION).map(function (k) { return [k, EDUCATION[k].label]; });
  var WORK_YEARS = [['0', 'None or less than a year'], ['1', '1 year'], ['2', '2 years'], ['3', '3 years'], ['4', '4 years'], ['5', '5 years or more']];
  var AGE_OPTIONS = [];
  for (var age = 17; age <= 45; age++) {
    AGE_OPTIONS.push([String(age), age === 17 ? '17 years of age or less' : age === 45 ? '45 years of age or more' : age + ' years of age']);
  }

  function isPartnered(a) { return a.maritalStatus === 'married' || a.maritalStatus === 'common-law'; }
  function has(a, key) { return a[key] !== undefined && a[key] !== ''; }
  function allScores(a, prefix) { return ABILITIES.every(function (ab) { return has(a, prefix + cap(ab)); }); }
  function link(href, text) { return '<a href="' + href + '" target="_blank" rel="noopener">' + text + '</a>'; }

  function scoreOptions(testKey) {
    var test = TESTS[testKey];
    return function (ability) {
      var i = ABILITIES.indexOf(ability);
      return test ? test.ranges.map(function (row, r) { return [String(CLB_LEVELS[r]), row[i]]; }) : [];
    };
  }

  var FIELDS = [
    { id: 'maritalStatus', num: '1', label: 'What is your marital status?',
      options: [['annulled', 'Annulled marriage'], ['common-law', 'Common-law'], ['divorced', 'Divorced / separated'],
        ['legally-separated', 'Legally separated'], ['married', 'Married'], ['single', 'Never married / single'], ['widowed', 'Widowed']],
      show: function () { return true; } },

    { id: 'spouseCitizen', num: '2 i', type: 'radio', options: YES_NO,
      label: 'Is your spouse or common-law partner a Canadian citizen or permanent resident?',
      show: isPartnered },

    { id: 'spouseJoining', num: '2 ii', type: 'radio', options: YES_NO,
      label: 'Will your spouse or common-law partner come with you to Canada?',
      show: function (a) { return a.spouseCitizen === 'no'; } },

    { id: 'age', num: '3', label: 'How old are you?', options: AGE_OPTIONS,
      help: 'If you’ve already been invited to apply, use your age on the date you were invited. Otherwise, use your current age.',
      show: function (a) {
        if (!has(a, 'maritalStatus')) return false;
        if (!isPartnered(a)) return true;
        return a.spouseCitizen === 'yes' || (a.spouseCitizen === 'no' && has(a, 'spouseJoining'));
      } },

    { id: 'education', num: '4', label: 'What is your highest level of education?', options: EDUCATION_OPTIONS,
      details: '<p>Choose the highest level for which you either:</p><ul>' +
        '<li>earned a Canadian degree, diploma or certificate from an accredited Canadian university, college, trade or technical school, or other institute, or</li>' +
        '<li>have an Educational Credential Assessment (ECA) from an approved agency, issued in the last five years, for study outside Canada.</li></ul>' +
        '<p>Distance learning counts toward education points, but not toward the study-in-Canada bonus.</p>' +
        '<p>Have two bachelor’s degrees, or a bachelor’s plus a two-year diploma? Choose “Two or more certificates, diplomas or degrees.”</p>',
      show: function (a) { return has(a, 'age'); } },

    { id: 'canadianEducation', num: '4 b', type: 'radio', options: YES_NO,
      label: 'Have you earned a Canadian degree, diploma or certificate?',
      details: '<p>Only answer “Yes” if all of these are true:</p><ul>' +
        '<li>English or French as a second language made up no more than half of your studies.</li>' +
        '<li>You didn’t study on an award that required you to return to your home country after graduating.</li>' +
        '<li>You studied at a school located in Canada (foreign campuses don’t count).</li>' +
        '<li>You were enrolled full time and physically in Canada for at least eight months, unless you completed the program (fully or partly) between March 2020 and August 2022.</li></ul>',
      show: function (a) { return has(a, 'education'); } },

    { id: 'canadianEducationLevel', num: '4 c', label: 'Which best describes that Canadian education?',
      options: [['secondary', 'Secondary (high school) or less'], ['one-two-year', 'One- or two-year diploma or certificate'],
        ['three-year-plus', 'Degree, diploma or certificate of three years or longer, OR a master’s, professional or doctoral degree of at least one academic year']],
      show: function (a) { return a.canadianEducation === 'yes'; } },

    { id: 'testRecent', num: '5 i', type: 'radio', options: YES_NO,
      section: 'Official languages',
      intro: 'Canada’s official languages are English and French. Every Express Entry program requires language test results that are less than two years old, even if English or French is your first language.',
      label: 'Are your language test results less than two years old?',
      show: function (a) { return a.canadianEducation === 'no' || has(a, 'canadianEducationLevel'); } },

    { id: 'folTest', num: '5 ii', label: 'Which language test did you take for your first official language?',
      options: [['celpip', 'CELPIP-G'], ['ielts', 'IELTS General Training'], ['pte', 'PTE Core'], ['tef', 'TEF Canada'], ['tcf', 'TCF Canada']],
      resets: ['folSpeaking', 'folListening', 'folReading', 'folWriting'],
      show: function (a) { return a.testRecent === 'yes'; } },

    { id: 'fol', type: 'scores', label: 'Enter your test scores',
      scoreOptions: function (a) { return scoreOptions(a.folTest); }, optionsKey: function (a) { return a.folTest; },
      show: function (a) { return has(a, 'folTest'); } },

    { id: 'solTest', num: '5 iii', label: 'Do you have results for your other official language? If so, which test?',
      help: 'Results must be less than two years old.',
      options: function (a) {
        return TESTS[a.folTest] && TESTS[a.folTest].lang === 'fr'
          ? [['celpip', 'CELPIP-G'], ['ielts', 'IELTS General Training'], ['pte', 'PTE Core'], ['none', 'Not applicable']]
          : [['tef', 'TEF Canada'], ['tcf', 'TCF Canada'], ['none', 'Not applicable']];
      },
      optionsKey: function (a) { return TESTS[a.folTest] ? TESTS[a.folTest].lang : ''; },
      resets: ['solSpeaking', 'solListening', 'solReading', 'solWriting'],
      show: function (a) { return allScores(a, 'fol'); } },

    { id: 'sol', type: 'scores', label: 'Enter your test scores',
      scoreOptions: function (a) { return scoreOptions(a.solTest); }, optionsKey: function (a) { return a.solTest; },
      show: function (a) { return has(a, 'solTest') && a.solTest !== 'none'; } },

    { id: 'canadianWork', num: '6 i', section: 'Work experience',
      label: 'In the last 10 years, how many years of skilled work experience in Canada do you have?', options: WORK_YEARS,
      details: '<ul><li>It must have been paid and full time (or the same amount in part-time hours).</li>' +
        '<li>You must have been physically in Canada, working for a Canadian employer.</li>' +
        '<li>“Skilled” means a job in NOC TEER category 0, 1, 2 or 3. Not sure of yours? ' + link(LINKS.noc, 'Find your NOC') + '.</li></ul>',
      show: function (a) { return a.solTest === 'none' || allScores(a, 'sol'); } },

    { id: 'highWage', num: '6 ii', type: 'radio', options: YES_NO,
      label: 'In the last 10 years, do you have at least 1 year (1,560 hours) of skilled work experience in Canada in one or more occupations on the high-wage occupations list?',
      details: '<ul><li>It must have been paid: by wages or commission for TEER 0–3 jobs, or for physicians (NOC 31100, 31101 and 31102) by wages, commission, fee-for-service or contract.</li>' +
        '<li>It can combine more than one job and more than one NOC (up to 30 hours per week in total).</li>' +
        '<li>You must have been physically in Canada, working for a Canadian employer.</li></ul>' +
        '<p>' + link(LINKS.highWage, 'See which occupations count as high-wage') + '.</p>',
      show: function (a) { return has(a, 'canadianWork') && a.canadianWork !== '0'; } },

    { id: 'highWage2x', num: '6 iii', type: 'radio', options: YES_NO,
      label: 'Was at least 1 year (1,560 hours) of that experience in high-wage occupations paying at least twice the median wage?',
      show: function (a) { return a.highWage === 'yes'; } },

    { id: 'highWage15x', num: '6 iv', type: 'radio', options: YES_NO,
      label: 'Was at least 1 year (1,560 hours) of that experience, combined, in high-wage occupations paying at least 1.5 times the median wage?',
      show: function (a) { return a.highWage2x === 'no'; } },

    { id: 'foreignWork', num: '6 v', label: 'In the last 10 years, how many total years of foreign skilled work experience do you have?',
      options: [['0', 'None or less than a year'], ['1', '1 year'], ['2', '2 years'], ['3', '3 years or more']],
      show: function (a) {
        return a.canadianWork === '0' || a.highWage === 'no' || a.highWage2x === 'yes' || has(a, 'highWage15x');
      } },

    { id: 'certificate', num: '7', type: 'radio', options: YES_NO,
      label: 'Do you have a certificate of qualification from a Canadian province, territory or federal body?',
      details: '<p>A certificate of qualification lets you work in certain skilled trades in Canada. Only provinces, territories and a federal body can issue one, usually after assessing your training, trade experience and skills, and after you pass a certification exam.</p>' +
        '<p>This is not the same as a provincial or territorial nomination.</p>',
      show: function (a) { return has(a, 'foreignWork'); } },

    { id: 'jobOffer', num: '8', type: 'radio', options: YES_NO,
      label: 'Do you have a valid job offer in an occupation on the high-wage occupations list?',
      details: '<p>A valid job offer must be full time, in a skilled job in a high-wage occupation, and for at least one year from the date you become a permanent resident.</p>' +
        '<p>It doesn’t count if your employer is an embassy, high commission or consulate in Canada, or is on the ' + link(LINKS.ineligibleEmployers, 'list of ineligible employers') + '. ' +
        link(LINKS.jobOffer, 'See all criteria for valid job offers') + '.</p>' +
        '<p>' + link(LINKS.highWage, 'See which occupations count as high-wage') + '.</p>',
      show: function (a) { return has(a, 'certificate'); } },

    { id: 'jobOfferLevel', num: '8 a', label: 'What wage level is the job offer?',
      options: [['2x', 'High-wage occupation paying at least twice the median wage'],
        ['1.5x', 'High-wage occupation paying at least 1.5 times, but less than twice, the median wage'],
        ['1.3x', 'High-wage occupation paying at least 1.3 times, but less than 1.5 times, the median wage']],
      help: link(LINKS.highWage, 'See which occupations count as high-wage') + '.',
      show: function (a) { return a.jobOffer === 'yes'; } },

    { id: 'nomination', num: '9', type: 'radio', options: YES_NO, section: 'Additional points',
      label: 'Do you have a nomination certificate from a province or territory?',
      show: function (a) { return a.jobOffer === 'no' || has(a, 'jobOfferLevel'); } },

    { id: 'sibling', num: '10', type: 'radio', options: YES_NO,
      label: 'Do you (or your accompanying spouse or common-law partner) have at least one brother or sister living in Canada who is a citizen or permanent resident?',
      details: '<p>To answer “Yes,” the brother or sister must be 18 or older and share at least one parent with you or your partner. They can be related by blood, adoption, or marriage or common-law partnership (a step-brother or step-sister).</p>',
      show: function (a) { return has(a, 'nomination'); } },

    { id: 'spouseEducation', num: '11', section: 'Your spouse or common-law partner', options: EDUCATION_OPTIONS,
      label: 'What is your spouse or common-law partner’s highest level of education?',
      details: '<p>Choose the highest level for which they earned a Canadian degree, diploma or certificate, or have an Educational Credential Assessment (ECA) from an approved agency issued in the last five years.</p>' +
        '<p>Two bachelor’s degrees, or a bachelor’s plus a two-year diploma? Choose “Two or more certificates, diplomas or degrees.”</p>',
      show: function (a) { return has(a, 'sibling') && hasAccompanyingSpouse(a); } },

    { id: 'spouseCanadianWork', num: '12', options: WORK_YEARS,
      label: 'In the last 10 years, how many years of skilled work experience in Canada does your spouse or common-law partner have?',
      help: 'Paid, full time (or the same amount part time), in NOC TEER 0, 1, 2 or 3 jobs.',
      show: function (a) { return has(a, 'spouseEducation'); } },

    { id: 'spouseTest', num: '13 i', label: 'Did your spouse or common-law partner take a language test? If so, which one?',
      help: 'Results must be less than two years old.',
      options: [['celpip', 'CELPIP-G'], ['ielts', 'IELTS General Training'], ['pte', 'PTE Core'], ['tef', 'TEF Canada'], ['tcf', 'TCF Canada'], ['none', 'Not applicable']],
      resets: ['spouseSpeaking', 'spouseListening', 'spouseReading', 'spouseWriting'],
      show: function (a) { return has(a, 'spouseCanadianWork'); } },

    { id: 'spouse', type: 'scores', num: '13 ii', label: 'Enter their test scores',
      scoreOptions: function (a) { return scoreOptions(a.spouseTest); }, optionsKey: function (a) { return a.spouseTest; },
      show: function (a) { return has(a, 'spouseTest') && a.spouseTest !== 'none'; } }
  ];

  // Expand "scores" groups into their four answer keys (folSpeaking, folListening, ...).
  function answerKeys(field) {
    return field.type === 'scores' ? ABILITIES.map(function (ab) { return field.id + cap(ab); }) : [field.id];
  }

  // Answers that count: only those whose question is currently shown.
  function effectiveAnswers(raw) {
    var a = {};
    FIELDS.forEach(function (f) {
      if (!f.show(a)) return;
      answerKeys(f).forEach(function (k) { if (has(raw, k)) a[k] = raw[k]; });
    });
    return a;
  }

  function isIneligible(a) { return a.testRecent === 'no'; }

  function isComplete(a) {
    if (!has(a, 'sibling')) return false;
    if (!hasAccompanyingSpouse(a)) return true;
    return a.spouseTest === 'none' || allScores(a, 'spouse');
  }

  /* ------------------------------------------------------------------ *
   * UI
   * ------------------------------------------------------------------ */

  var instanceCount = 0;

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (attrs[k] === true) node.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    if (html != null) node.innerHTML = html;
    return node;
  }

  function fillSelect(select, options) {
    select.innerHTML = '';
    select.appendChild(el('option', { value: '' }, 'Select…'));
    options.forEach(function (o) { select.appendChild(el('option', { value: o[0] }, escapeHtml(o[1]))); });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function Calculator(root, opts) {
    this.root = root;
    this.opts = opts || {};
    this.uid = 'crs' + (++instanceCount);
    this.raw = {};
    this.nodes = {};
    this.optionsKeys = {};
    this.calculated = false;
    this.build();
    this.update();
  }

  Calculator.prototype.build = function () {
    var self = this;
    var root = this.root;
    root.classList.add('crs-calc');
    root.innerHTML = '';

    var form = el('form', { class: 'crs-form', novalidate: true });
    form.addEventListener('submit', function (e) { e.preventDefault(); self.calculate(true); });
    form.addEventListener('change', function (e) { self.onChange(e.target); });

    FIELDS.forEach(function (f) {
      if (f.section) {
        var head = el('h3', { class: 'crs-section', hidden: true }, escapeHtml(f.section));
        form.appendChild(head);
        self.nodes[f.id + ':section'] = head;
      }
      form.appendChild(self.buildField(f));
    });

    var ineligible = el('div', { class: 'crs-alert crs-alert--danger', role: 'alert', hidden: true },
      '<p><strong>Based on your answers, you don’t appear to be eligible for Express Entry right now.</strong></p>' +
      '<p>To create an Express Entry profile you need results from an approved language test taken in the last two years. ' +
      link(LINKS.languageTest, 'Learn about language testing') + '.</p>');
    form.appendChild(ineligible);
    this.nodes.ineligible = ineligible;

    var error = el('p', { class: 'crs-error', role: 'alert', hidden: true });
    this.nodes.error = error;

    var actions = el('div', { class: 'crs-actions' });
    var submit = el('button', { type: 'submit', class: 'crs-btn crs-btn--primary' }, 'Calculate your score');
    var reset = el('button', { type: 'button', class: 'crs-btn crs-btn--ghost' }, 'Start over');
    reset.addEventListener('click', function () { self.reset(); });
    actions.appendChild(submit);
    actions.appendChild(reset);
    form.appendChild(error);
    form.appendChild(actions);
    this.nodes.submit = submit;

    var results = el('section', { class: 'crs-results', hidden: true, tabindex: '-1', 'aria-live': 'polite' });
    this.nodes.results = results;

    var disclaimer = el('p', { class: 'crs-disclaimer' },
      'This is an unofficial estimate, based on the Comprehensive Ranking System criteria in effect from November 3, 2026. ' +
      'It is not affiliated with Immigration, Refugees and Citizenship Canada (IRCC). Your actual score is set by IRCC when you submit an Express Entry profile. ' +
      'Check with the ' + link(LINKS.official, 'official CRS tool') + ' and ' + link(LINKS.criteria, 'CRS criteria') + '.');

    root.appendChild(form);
    root.appendChild(results);
    root.appendChild(disclaimer);
    this.form = form;
  };

  Calculator.prototype.buildField = function (f) {
    var self = this;
    var id = this.uid + '-' + f.id;
    var wrap = el('div', { class: 'crs-field', hidden: true, 'data-field': f.id });
    var helpId = id + '-help';
    var described = (f.help || f.details) ? helpId : null;

    if (f.intro) wrap.appendChild(el('p', { class: 'crs-intro' }, f.intro));

    var num = f.num ? '<span class="crs-num">' + escapeHtml(f.num) + '</span>' : '';

    if (f.type === 'scores') {
      var fs = el('fieldset', { class: 'crs-scores' });
      fs.appendChild(el('legend', { class: 'crs-label' }, num + '<span>' + escapeHtml(f.label) + '</span>'));
      var grid = el('div', { class: 'crs-scores-grid' });
      ABILITIES.forEach(function (ab) {
        var key = f.id + cap(ab);
        var cell = el('div', { class: 'crs-score' });
        cell.appendChild(el('label', { for: id + '-' + ab }, ABILITY_LABELS[ab]));
        var sel = el('select', { id: id + '-' + ab, name: key, class: 'crs-select', 'data-key': key });
        fillSelect(sel, []);
        cell.appendChild(sel);
        grid.appendChild(cell);
        self.nodes[key] = sel;
      });
      fs.appendChild(grid);
      wrap.appendChild(fs);
    } else if (f.type === 'radio') {
      var group = el('fieldset', { class: 'crs-radio', 'aria-describedby': described });
      group.appendChild(el('legend', { class: 'crs-label' }, num + '<span>' + escapeHtml(f.label) + '</span>'));
      this.appendHelp(group, f, helpId);
      var row = el('div', { class: 'crs-pills' });
      f.options.forEach(function (o) {
        var rid = id + '-' + o[0];
        var input = el('input', { type: 'radio', id: rid, name: id, value: o[0], 'data-key': f.id });
        var lab = el('label', { for: rid, class: 'crs-pill' }, escapeHtml(o[1]));
        row.appendChild(input);
        row.appendChild(lab);
      });
      group.appendChild(row);
      wrap.appendChild(group);
      this.nodes[f.id] = group;
    } else {
      wrap.appendChild(el('label', { class: 'crs-label', for: id }, num + '<span>' + escapeHtml(f.label) + '</span>'));
      this.appendHelp(wrap, f, helpId);
      var select = el('select', { id: id, name: f.id, class: 'crs-select', 'data-key': f.id, 'aria-describedby': described });
      fillSelect(select, typeof f.options === 'function' ? [] : f.options);
      wrap.appendChild(select);
      this.nodes[f.id] = select;
    }

    this.nodes[f.id + ':wrap'] = wrap;
    return wrap;
  };

  Calculator.prototype.appendHelp = function (parent, f, helpId) {
    if (f.help) parent.appendChild(el('p', { class: 'crs-help', id: helpId }, f.help));
    if (f.details) {
      var d = el('details', { class: 'crs-details', id: f.help ? null : helpId });
      d.appendChild(el('summary', null, 'More info'));
      d.appendChild(el('div', { class: 'crs-details-body' }, f.details));
      parent.appendChild(d);
    }
  };

  Calculator.prototype.onChange = function (target) {
    var key = target.getAttribute('data-key');
    if (!key) return;
    this.raw[key] = target.value;
    var field = FIELDS.filter(function (f) { return f.id === key; })[0];
    var self = this;
    if (field && field.resets) field.resets.forEach(function (k) { delete self.raw[k]; });
    this.nodes.error.hidden = true;
    this.update();
    if (this.calculated) this.calculate(false);
  };

  // Sync visibility, dynamic option lists and control values with the current answers.
  Calculator.prototype.update = function () {
    var self = this;
    var a = {};
    var ineligible = false;
    FIELDS.forEach(function (f) {
      var visible = !ineligible && f.show(a);
      var wrap = self.nodes[f.id + ':wrap'];
      if (wrap.hidden === visible) {
        wrap.hidden = !visible;
        if (visible) wrap.classList.add('crs-enter');
      }
      if (f.section) self.nodes[f.id + ':section'].hidden = !visible;
      if (!visible) return;

      // Rebuild option lists that depend on earlier answers (test score ranges, second-language tests).
      if (f.optionsKey) {
        var optKey = f.optionsKey(a);
        if (self.optionsKeys[f.id] !== optKey) {
          self.optionsKeys[f.id] = optKey;
          if (f.type === 'scores') {
            var opts = f.scoreOptions(a);
            ABILITIES.forEach(function (ab) { fillSelect(self.nodes[f.id + cap(ab)], opts(ab)); });
          } else {
            fillSelect(self.nodes[f.id], f.options(a));
          }
        }
      }

      answerKeys(f).forEach(function (k) {
        var node = self.nodes[k];
        var value = has(self.raw, k) ? self.raw[k] : '';
        if (node.tagName === 'SELECT') {
          node.value = value;
          if (node.value !== value) { node.value = ''; delete self.raw[k]; } // value no longer offered
        } else {
          [].forEach.call(node.querySelectorAll('input'), function (r) { r.checked = r.value === value; });
        }
        if (has(self.raw, k)) a[k] = self.raw[k];
      });
      if (isIneligible(a)) ineligible = true;
    });

    this.nodes.ineligible.hidden = !ineligible;
    this.nodes.submit.disabled = ineligible;
    this.answers = a;
  };

  Calculator.prototype.firstMissing = function () {
    var a = {};
    for (var i = 0; i < FIELDS.length; i++) {
      var f = FIELDS[i];
      if (!f.show(a)) continue;
      var keys = answerKeys(f);
      for (var j = 0; j < keys.length; j++) {
        if (!has(this.raw, keys[j])) return keys[j];
        a[keys[j]] = this.raw[keys[j]];
      }
    }
    return null;
  };

  Calculator.prototype.calculate = function (fromSubmit) {
    var a = this.answers;
    var results = this.nodes.results;
    if (isIneligible(a)) return;
    if (!isComplete(a)) {
      results.hidden = true;
      if (fromSubmit) {
        var missing = this.firstMissing();
        this.nodes.error.textContent = 'Please answer every question above to calculate your score.';
        this.nodes.error.hidden = false;
        var node = missing && this.nodes[missing];
        if (node) (node.querySelector ? node.querySelector('input') || node : node).focus();
      }
      return;
    }
    var result = score(a);
    this.calculated = true;
    this.renderResults(result);
    results.hidden = false;
    if (fromSubmit) {
      results.focus({ preventScroll: true });
      results.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    var detail = { total: result.total, breakdown: result, answers: JSON.parse(JSON.stringify(a)) };
    this.root.dispatchEvent(new CustomEvent('crs:calculated', { bubbles: true, detail: detail }));
    if (typeof this.opts.onResult === 'function') this.opts.onResult(detail);
  };

  Calculator.prototype.renderResults = function (r) {
    function row(label, value, sub) {
      return '<div class="crs-row' + (sub ? ' crs-row--sub' : '') + '"><span>' + label + '</span><span>' + value + '</span></div>';
    }
    function total(label, value) { return '<div class="crs-row crs-row--total"><span>' + label + '</span><span>' + value + '</span></div>'; }

    this.nodes.results.innerHTML =
      '<div class="crs-score-card">' +
        '<p class="crs-score-label">Your estimated CRS score</p>' +
        '<p class="crs-score-total">' + r.total + '</p>' +
        '<p class="crs-score-max">Maximum possible score: 1,270</p>' +
      '</div>' +
      '<div class="crs-breakdown">' +
        '<div class="crs-group"><h4>Core / human capital factors</h4>' +
          row('Age', r.core.age) +
          row('Level of education', r.core.education) +
          row('Official languages', r.core.firstLanguage + r.core.secondLanguage) +
          row('First official language', r.core.firstLanguage, true) +
          row('Second official language', r.core.secondLanguage, true) +
          row('Labour market integration factor', r.core.labourMarket) +
          total('Subtotal', r.core.subtotal) +
        '</div>' +
        '<div class="crs-group"><h4>Spouse factors</h4>' +
          row('Level of education', r.spouse.education) +
          row('First official language', r.spouse.language) +
          row('Canadian work experience', r.spouse.canadianWork) +
          total('Subtotal', r.spouse.subtotal) +
        '</div>' +
        '<div class="crs-group"><h4>Skill transferability factors</h4>' +
          '<p class="crs-group-note">Education (max 50)</p>' +
          row('Official language proficiency and education', r.skill.educationLanguage, true) +
          row('Canadian work experience and education', r.skill.educationCanadianWork, true) +
          row('Subtotal', r.skill.educationSubtotal) +
          '<p class="crs-group-note">Foreign work experience (max 50)</p>' +
          row('Official language proficiency and foreign work experience', r.skill.foreignLanguage, true) +
          row('Canadian and foreign work experience', r.skill.foreignCanadianWork, true) +
          row('Subtotal', r.skill.foreignSubtotal) +
          row('Certificate of qualification', r.skill.certificate) +
          total('Subtotal (max 100)', r.skill.subtotal) +
        '</div>' +
        '<div class="crs-group"><h4>Additional points (max 600)</h4>' +
          row('Provincial nomination', r.additional.nomination) +
          row('Study in Canada', r.additional.study) +
          row('Sibling in Canada', r.additional.sibling) +
          row('French-language skills', r.additional.french) +
          total('Subtotal', r.additional.subtotal) +
        '</div>' +
        '<div class="crs-grand">' + total('Comprehensive Ranking System grand total', r.total) + '</div>' +
      '</div>';
  };

  Calculator.prototype.reset = function () {
    this.raw = {};
    this.calculated = false;
    this.nodes.results.hidden = true;
    this.nodes.error.hidden = true;
    this.update();
    var first = this.nodes[FIELDS[0].id];
    this.root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    first.focus({ preventScroll: true });
  };

  /* ------------------------------------------------------------------ *
   * Public API
   * ------------------------------------------------------------------ */

  var api = {
    mount: function (target, opts) {
      var node = typeof target === 'string' ? document.querySelector(target) : target;
      if (!node) throw new Error('CRSCalculator: mount target not found');
      if (node.__crsCalculator) return node.__crsCalculator;
      node.__crsCalculator = new Calculator(node, opts);
      return node.__crsCalculator;
    },
    score: score,
    effectiveAnswers: effectiveAnswers,
    isComplete: isComplete,
    fields: FIELDS,
    tests: TESTS
  };
  global.CRSCalculator = api;

  function autoMount() {
    [].forEach.call(document.querySelectorAll('[data-crs-calculator]'), function (n) { api.mount(n); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', autoMount);
  else autoMount();
})(window);
