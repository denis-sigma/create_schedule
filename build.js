const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'расписание');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.ics'));

function unescapeICS(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

function parseICSDateTime(val) {
  // val like 20261002T141500
  const y = val.slice(0, 4), mo = val.slice(4, 6), d = val.slice(6, 8);
  const h = val.slice(9, 11), mi = val.slice(11, 13), s = val.slice(13, 15);
  return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
}

const events = [];
const subjectSet = new Map(); // subject -> meta

for (const f of files) {
  const txt = fs.readFileSync(path.join(dir, f), 'utf8');
  if (!txt.trim()) continue;
  const blocks = txt.split(/(?=BEGIN:VEVENT)/);
  for (const b of blocks) {
    if (!b.includes('BEGIN:VEVENT')) continue;
    const get = (re) => { const m = b.match(re); return m ? m[1] : null; };
    const summaryRaw = get(/^SUMMARY:(.*)$/m);
    const startRaw = get(/^DTSTART[^:]*:(\d{8}T\d{6})/m);
    const endRaw = get(/^DTEND[^:]*:(\d{8}T\d{6})/m);
    const locationRaw = get(/^LOCATION:(.*)$/m);
    const uid = get(/^UID:(.*)$/m);
    if (!summaryRaw || !startRaw || !endRaw) continue;

    const summary = unescapeICS(summaryRaw);
    const parts = summary.split(' / ').map(s => s.trim());
    const subject = parts[0];
    const typePart = parts[1] || '';
    const groupPart = parts[2] || '';

    const typeMatch = typePart.match(/Лекционное занятие|Практическое занятие|Лабораторное занятие|Экзамен|Зачёт|Консультация/i);
    const type = typeMatch ? typeMatch[0] : typePart;

    // Извлекаем короткое имя подгруппы: убираем название предмета (без скобок) из начала группы
    const subjectBase = subject.replace(/\s*\([^)]*\)\s*$/, '').trim();
    let subgroup = groupPart;
    if (subgroup.startsWith(subjectBase)) {
      subgroup = subgroup.slice(subjectBase.length).trim();
    }
    // Если после этого осталась запятая в начале — убираем
    subgroup = subgroup.replace(/^[\s,]+/, '').trim();

    const start = parseICSDateTime(startRaw);
    const end = parseICSDateTime(endRaw);

    // extract teacher from description
    let teacher = '';
    const descMatch = b.match(/DESCRIPTION:([\s\S]*?)(?:\r?\n[A-Z]|\r?\nEND)/);
    if (descMatch) {
      const desc = unescapeICS(descMatch[1]);
      const tm = desc.match(/Преподаватель:\s*(.+)/);
      if (tm) teacher = tm[1].trim();
    }

    events.push({
      uid,
      subject,
      type: type || '',
      group: groupPart,
      subgroup: subgroup || groupPart,
      teacher,
      location: locationRaw ? unescapeICS(locationRaw) : '',
      summary,
      startISO: start.toISOString(),
      endISO: end.toISOString(),
    });

    if (!subjectSet.has(subject)) {
      subjectSet.set(subject, { subject, count: 0 });
    }
    subjectSet.get(subject).count++;
  }
}

// Sort events by start time
events.sort((a, b) => a.startISO.localeCompare(b.startISO));

const subjects = [...subjectSet.values()].sort((a, b) => a.subject.localeCompare(b.subject, 'ru'));

const out = `// Автогенерируется build.js из ICS-файлов папки "расписание".
// Не редактируйте вручную.
const SCHEDULE_DATA = {
  subjects: ${JSON.stringify(subjects, null, 2)},
  events: ${JSON.stringify(events, null, 2)}
};
`;

fs.writeFileSync(path.join(__dirname, 'data.js'), out, 'utf8');
console.log(`Готово: ${events.length} событий, ${subjects.length} предметов.`);
console.log('Файл data.js создан.');
