const fs = require('fs');
const path = require('path');

const txt = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const m = txt.match(/const SCHEDULE_DATA = (\{[\s\S]*?\});/);
const data = eval('(' + m[1] + ')');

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

const cats = {};
for (const e of data.events) {
  if (!e.subject.includes('коммуникац') && !e.subject.includes('чтение')) continue;
  const cat = categorizeType(e.type, e.subgroup);
  if (!cats[e.subject]) cats[e.subject] = {};
  if (!cats[e.subject][cat]) cats[e.subject][cat] = 0;
  cats[e.subject][cat]++;
}

for (const subj of Object.keys(cats).sort()) {
  console.log('\n' + subj);
  for (const cat of Object.keys(cats[subj]).sort()) {
    console.log('  ' + cat + ' (' + cats[subj][cat] + ' events)');
  }
}