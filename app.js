(function () {
  'use strict';

  var data = typeof SCHEDULE_DATA !== 'undefined' ? SCHEDULE_DATA : { subjects: [], events: [] };
  var events = data.events || [];
  var subjects = data.subjects || [];

  // selectedSubjects: Map<subjectName, Map<typeName, subgroupName>>
  // empty Map = subject selected, all types default to first subgroup
  var selectedSubjects = new Map();
  var filterText = '';

  var subjectListEl = document.getElementById('subjectList');
  var scheduleEl = document.getElementById('schedule');
  var conflictsEl = document.getElementById('conflicts');
  var searchEl = document.getElementById('search');
  var selectAllBtn = document.getElementById('selectAll');
  var clearAllBtn = document.getElementById('clearAll');

  var DAY_NAMES = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  var TYPE_COLORS = {
    'Лекция': '#3b82f6',
    'Практика': '#10b981',
    'Лаборатория': '#f59e0b',
    'Теория': '#6b7280',
    'Лекционное занятие': '#3b82f6',
    'Практическое занятие': '#10b981',
    'Лабораторное занятие': '#f59e0b',
    'Лабораторная': '#f59e0b',
    'Лекция 3': '#3b82f6',
    'Экзамен': '#ef4444',
    'Зачёт': '#a855f7',
    'Консультация': '#6b7280',
    'Изучение теоретического материала': '#6b7280'
  };

  function categorizeType(type, subgroup) {
    var t = type.toLowerCase();
    if (/^лекц|^лекция/i.test(t)) return 'Лекция';
    if (/^практическое занятие|^практика/i.test(t)) return 'Практика';
    if (/^лабораторное занятие|^лабораторная/i.test(t)) return 'Лаборатория';
    if (/^изучение теоретического материала/i.test(t)) return 'Теория';
    if (/[,\s]Л[,\s-]|Л[,\s-]$|^Л[,\s-]/.test(subgroup) && !/[,\s]П[,\s-]|П[,\s-]$|^П[,\s-]/.test(subgroup)) return 'Лекция';
    if (/[,\s]П[,\s-]|П[,\s-]$|^П[,\s-]/.test(subgroup)) return 'Практика';
    return type;
  }

  function fmtTime(iso) {
    var d = new Date(iso);
    var h = d.getUTCHours().toString().padStart(2, '0');
    var m = d.getUTCMinutes().toString().padStart(2, '0');
    return h + ':' + m;
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    var dd = d.getUTCDate().toString().padStart(2, '0');
    var mm = (d.getUTCMonth() + 1).toString().padStart(2, '0');
    var yy = d.getUTCFullYear();
    return dd + '.' + mm + '.' + yy;
  }

  function fmtDayName(iso) {
    var d = new Date(iso);
    return DAY_NAMES[d.getUTCDay()];
  }

  function dateKey(iso) {
    return iso.slice(0, 10);
  }

  // Build a map: subject -> category -> [{subgroup, events[]}]
  function buildSubgroupStructure() {
    var map = {};
    for (var i = 0; i < events.length; i++) {
      var e = events[i];
      if (!map[e.subject]) map[e.subject] = {};
      var cat = categorizeType(e.type, e.subgroup);
      if (!map[e.subject][cat]) map[e.subject][cat] = {};
      if (!map[e.subject][cat][e.subgroup]) map[e.subject][cat][e.subgroup] = [];
      map[e.subject][cat][e.subgroup].push(e);
    }
    return map;
  }

  var subgroupMap = buildSubgroupStructure();

  function getSubgroupsFor(subject, category) {
    if (!subgroupMap[subject] || !subgroupMap[subject][category]) return [];
    var set = {};
    var list = [];
    var subMap = subgroupMap[subject][category];
    for (var sg in subMap) {
      if (!set[sg]) { set[sg] = true; list.push(sg); }
    }
    return list.sort();
  }

  function getCategoriesFor(subject) {
    if (!subgroupMap[subject]) return [];
    return Object.keys(subgroupMap[subject]).sort();
  }

  function renderSubjectList() {
    subjectListEl.innerHTML = '';
    var q = filterText.trim().toLowerCase();
    for (var i = 0; i < subjects.length; i++) {
      var s = subjects[i];
      if (q && s.subject.toLowerCase().indexOf(q) === -1) continue;

      var wrapper = document.createElement('div');
      wrapper.className = 'subject-wrapper';

      var label = document.createElement('label');
      label.className = 'subject-item';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = s.subject;
      cb.checked = selectedSubjects.has(s.subject);
      cb.addEventListener('change', function (subj) {
        return function (e) {
          if (e.target.checked) {
            // Initialize with default (first) subgroup for each category
            var cats = getCategoriesFor(subj);
            var init = new Map();
            for (var t = 0; t < cats.length; t++) {
              var subs = getSubgroupsFor(subj, cats[t]);
              if (subs.length > 0) init.set(cats[t], subs[0]);
            }
            selectedSubjects.set(subj, init);
          } else {
            selectedSubjects.delete(subj);
          }
          renderSubjectList();
          renderSchedule();
        };
      }(s.subject));
      var text = document.createElement('span');
      text.className = 'subject-name';
      text.textContent = s.subject;
      var cnt = document.createElement('span');
      cnt.className = 'subject-count';
      cnt.textContent = s.count;
      label.appendChild(cb);
      label.appendChild(text);
      label.appendChild(cnt);
      wrapper.appendChild(label);

      // If subject is selected, show subgroup selectors
      if (selectedSubjects.has(s.subject)) {
        var panel = document.createElement('div');
        panel.className = 'subgroup-panel';
        var cats = getCategoriesFor(s.subject);
        for (var ci = 0; ci < cats.length; ci++) {
          var cat = cats[ci];
          var subs = getSubgroupsFor(s.subject, cat);
          var typeSection = document.createElement('div');
          typeSection.className = 'type-section';
          var typeLabel = document.createElement('div');
          typeLabel.className = 'type-label';
          typeLabel.textContent = cat + (subs.length > 1 ? ' (' + subs.length + ' подгруппы)' : '');
          typeSection.appendChild(typeLabel);
          if (subs.length > 1) {
            for (var si = 0; si < subs.length; si++) {
              var sg = subs[si];
              var sgLabel = document.createElement('label');
              sgLabel.className = 'subgroup-item';
              var radio = document.createElement('input');
              radio.type = 'radio';
              radio.name = 'sg-' + i + '-' + ci;
              radio.value = sg;
              radio.checked = (selectedSubjects.get(s.subject).get(cat) === sg);
              radio.addEventListener('change', (function (subj, catVal, sgVal) {
                return function () {
                  if (selectedSubjects.has(subj)) {
                    selectedSubjects.get(subj).set(catVal, sgVal);
                  }
                  renderSchedule();
                };
              })(s.subject, cat, sg));
              var sgText = document.createElement('span');
              sgText.textContent = sg;
              sgLabel.appendChild(radio);
              sgLabel.appendChild(sgText);
              typeSection.appendChild(sgLabel);
            }
          } else {
            var single = document.createElement('div');
            single.className = 'subgroup-single';
            single.textContent = subs[0] || '—';
            typeSection.appendChild(single);
          }
          panel.appendChild(typeSection);
        }
        wrapper.appendChild(panel);
      }

      subjectListEl.appendChild(wrapper);
    }
    if (subjectListEl.children.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Ничего не найдено';
      subjectListEl.appendChild(empty);
    }
  }

  function getSelectedEvents() {
    var result = [];
    var seen = Object.create(null);
    selectedSubjects.forEach(function (catMap, subject) {
      catMap.forEach(function (subgroup, category) {
        var evs = subgroupMap[subject] && subgroupMap[subject][category] && subgroupMap[subject][category][subgroup];
        if (evs) {
          for (var i = 0; i < evs.length; i++) {
            var e = evs[i];
            var key = e.startISO + '|' + e.endISO + '|' + e.subject + '|' + e.subgroup;
            if (!seen[key]) {
              seen[key] = true;
              result.push(e);
            }
          }
        }
      });
    });
    return result;
  }

  function findConflicts(evts) {
    var byDay = {};
    for (var i = 0; i < evts.length; i++) {
      var key = dateKey(evts[i].startISO);
      if (!byDay[key]) byDay[key] = [];
      byDay[key].push(evts[i]);
    }
    var conflicts = [];
    var keys = Object.keys(byDay);
    for (var d = 0; d < keys.length; d++) {
      var day = byDay[keys[d]];
      for (var a = 0; a < day.length; a++) {
        for (var b = a + 1; b < day.length; b++) {
          var s1 = new Date(day[a].startISO).getTime();
          var e1 = new Date(day[a].endISO).getTime();
          var s2 = new Date(day[b].startISO).getTime();
          var e2 = new Date(day[b].endISO).getTime();
          if (s1 < e2 && s2 < e1) {
            conflicts.push({ a: day[a], b: day[b], date: keys[d] });
          }
        }
      }
    }
    return conflicts;
  }

  function renderConflicts(evts) {
    var conflicts = findConflicts(evts);
    if (conflicts.length === 0) {
      conflictsEl.classList.add('hidden');
      conflictsEl.innerHTML = '';
      return 0;
    }
    conflictsEl.classList.remove('hidden');
    var html = '<h3>⚠ Найдены пересечения (' + conflicts.length + ')</h3><ul>';
    for (var i = 0; i < conflicts.length; i++) {
      var c = conflicts[i];
      html += '<li><strong>' + fmtDayName(c.a.startISO) + ', ' + fmtDate(c.a.startISO) +
        '</strong> — ' + fmtTime(c.a.startISO) + '–' + fmtTime(c.a.endISO) +
        ' совпадает с ' + fmtTime(c.b.startISO) + '–' + fmtTime(c.b.endISO) + '<br>' +
        '<span class="conf-subj">' + c.a.subject + ' (' + c.a.type + (c.a.subgroup ? ', ' + c.a.subgroup : '') + ')</span><br>' +
        '<span class="conf-subj">' + c.b.subject + ' (' + c.b.type + (c.b.subgroup ? ', ' + c.b.subgroup : '') + ')</span></li>';
    }
    html += '</ul>';
    conflictsEl.innerHTML = html;
    return conflicts.length;
  }

  function renderSchedule() {
    var evts = getSelectedEvents();
    scheduleEl.innerHTML = '';
    if (evts.length === 0) {
      var p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Выберите предметы слева, чтобы увидеть расписание.';
      scheduleEl.appendChild(p);
      conflictsEl.classList.add('hidden');
      return;
    }

    renderConflicts(evts);

    evts.sort(function (a, b) { return a.startISO.localeCompare(b.startISO); });
    var byDay = {};
    for (var i = 0; i < evts.length; i++) {
      var key = dateKey(evts[i].startISO);
      if (!byDay[key]) byDay[key] = [];
      byDay[key].push(evts[i]);
    }
    var days = Object.keys(byDay).sort();

    for (var d = 0; d < days.length; d++) {
      var dayEvts = byDay[days[d]];
      var section = document.createElement('div');
      section.className = 'day';
      var header = document.createElement('h3');
      header.className = 'day-header';
      header.textContent = fmtDayName(dayEvts[0].startISO) + ', ' + fmtDate(dayEvts[0].startISO);
      section.appendChild(header);
      for (var j = 0; j < dayEvts.length; j++) {
        var e = dayEvts[j];
        var card = document.createElement('div');
        card.className = 'event';
        var color = TYPE_COLORS[categorizeType(e.type, e.subgroup)] || '#6b7280';
        card.style.borderLeftColor = color;
        var time = document.createElement('div');
        time.className = 'event-time';
        time.textContent = fmtTime(e.startISO) + ' – ' + fmtTime(e.endISO);
        var subj = document.createElement('div');
        subj.className = 'event-subject';
        subj.textContent = e.subject;
        var type = document.createElement('div');
        type.className = 'event-type';
        type.textContent = e.type + (e.subgroup ? ' · ' + e.subgroup : '');
        type.style.color = color;
        var info = '';
        if (e.teacher) info = e.teacher;
        if (info) {
          var meta = document.createElement('div');
          meta.className = 'event-meta';
          meta.textContent = info;
          card.appendChild(meta);
        }
        card.appendChild(time);
        card.appendChild(subj);
        card.appendChild(type);
        section.appendChild(card);
      }
      scheduleEl.appendChild(section);
    }
  }

  searchEl.addEventListener('input', function () {
    filterText = searchEl.value;
    renderSubjectList();
  });

  selectAllBtn.addEventListener('click', function () {
    for (var i = 0; i < subjects.length; i++) {
      var subj = subjects[i].subject;
      if (selectedSubjects.has(subj)) continue;
      var cats = getCategoriesFor(subj);
      var init = new Map();
      for (var t = 0; t < cats.length; t++) {
        var subs = getSubgroupsFor(subj, cats[t]);
        if (subs.length > 0) init.set(cats[t], subs[0]);
      }
      selectedSubjects.set(subj, init);
    }
    renderSubjectList();
    renderSchedule();
  });

  clearAllBtn.addEventListener('click', function () {
    selectedSubjects.clear();
    renderSubjectList();
    renderSchedule();
  });

  renderSubjectList();
  renderSchedule();
})();
