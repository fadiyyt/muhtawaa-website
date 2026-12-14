#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=require('../assets/js/tools/date-family.js');
const table=JSON.parse(fs.readFileSync(require.resolve('../data/ummalqura-1356-1500.json'),'utf8'));
const data=api.buildHijriIndex(table);
for(const slug of Object.keys(api.tools)) assert.ok(api.tools[slug],`${slug} registered`);
{
 const s='date-offset-calculator';
 assert.equal(api.calculate(s,{date:'2024-02-28',days:'1',operation:'add'})['التاريخ الناتج'],'2024-02-29');
 assert.equal(api.calculate(s,{date:'2024-02-29',days:'1',operation:'add'})['التاريخ الناتج'],'2024-03-01');
 assert.equal(api.calculate(s,{date:'2025-01-01',days:'1',operation:'subtract'})['التاريخ الناتج'],'2024-12-31');
 assert.throws(()=>api.calculate(s,{date:'2025-02-30',days:'1',operation:'add'}),/تاريخًا ميلاديًا صالحًا/);
 assert.throws(()=>api.calculate(s,{date:'2024-01-01',days:'1.5',operation:'add'}),/أيام صحيحًا/);
 assert.throws(()=>api.calculate(s,{date:'9999-12-31',days:'1',operation:'add'}),/خارج النطاق/);
}
{
 const s='business-days-calculator';
 assert.equal(api.tools[s].fields.find(field=>field.id==='weekend').value,'fri-sat');
 assert.deepEqual(api.businessDays('2026-01-05','2026-01-11','sat-sun'),{business:5,weekend:2,total:7,weekendName:'السبت والأحد'});
 assert.deepEqual(api.businessDays('2026-01-08','2026-01-11','fri-sat'),{business:2,weekend:2,total:4,weekendName:'الجمعة والسبت'});
 assert.deepEqual(api.businessDays('2026-11-15','2026-11-26'),{business:10,weekend:2,total:12,weekendName:'الجمعة والسبت'});
 assert.equal(api.calculate(s,{start:'2026-11-15',end:'2026-11-26'})['أيام العمل'],'10');
 assert.deepEqual(api.businessDays('2026-01-05','2026-01-05','sat-sun'),{business:1,weekend:0,total:1,weekendName:'السبت والأحد'});
 assert.throws(()=>api.businessDays('2026-01-11','2026-01-05','fri-sat'),/البداية تاريخ النهاية/);
 assert.throws(()=>api.businessDays('2026-01-05','2026-01-07','invalid'),/عطلة نهاية أسبوع/);
 assert.throws(()=>api.businessDays('bad','2026-01-07','fri-sat'),/تاريخي بداية/);
}
{
 const s='iso-week-calculator';
 assert.deepEqual(api.isoWeek('2024-01-04'),{week:1,weekYear:2024,monday:'2024-01-01',sunday:'2024-01-07'});
 assert.deepEqual(api.isoWeek('2024-02-29'),{week:9,weekYear:2024,monday:'2024-02-26',sunday:'2024-03-03'});
 assert.deepEqual(api.isoWeek('2020-12-28'),{week:53,weekYear:2020,monday:'2020-12-28',sunday:'2021-01-03'});
 assert.equal(api.isoWeek('2021-01-01').weekYear,2020);
 assert.throws(()=>api.isoWeek('2023-02-29'),/تاريخًا ميلاديًا صالحًا/);
}
{
 const s='date-countdown';
 assert.equal(api.countdown('2027-06-10','2027-06-10').signed,0);
 assert.equal(api.countdown('2028-03-04','2028-03-03').signed,1);
 assert.equal(api.countdown('2026-01-17','2026-01-20').signed,-3);
 assert.equal(api.calculate(s,{target:'2028-03-04',reference:'2028-03-03'})['عدد الأيام'],'1');
 assert.equal(api.calculate(s,{target:'2028-03-04',reference:'2028-03-03'})['الحالة'],'متبقٍ');
 assert.throws(()=>api.countdown('bad','2026-01-01'),/تاريخًا مستهدفًا/);
}
{
 const s='hijri-days-difference';
 const first={day1:'1',month1:'1',year1:'1445'},second={day2:'1',month2:'2',year2:'1445'};
 assert.equal(api.hijriDifference({...first,...second},data)['الفرق المطلق'],'29 يومًا');
 assert.equal(api.hijriDifference({day1:'1',month1:'2',year1:'1445',day2:'1',month2:'1',year2:'1445'},data)['الفرق الموقّع'],'-29 يومًا (الثاني قبل الأول)');
 assert.equal(api.hijriDifference({day1:'10',month1:'9',year1:'1445',day2:'20',month2:'9',year2:'1445'},data)['الفرق المطلق'],'10 يومًا');
 const boundary=api.hijriDifference({day1:'1',month1:'1',year1:'1356',day2:'30',month2:'12',year2:'1500'},data);
 assert.equal(boundary['الفرق المطلق'],`${table.dayCount-1} يومًا`);
 assert.throws(()=>api.hijriDifference({day1:'31',month1:'1',year1:'1445',day2:'1',month2:'2',year2:'1445'},data),/غير موجود أو خارج النطاق/);
 assert.throws(()=>api.hijriDifference({day1:'1',month1:'1',year1:'1355',day2:'1',month2:'2',year2:'1445'},data),/غير موجود أو خارج النطاق/);
 assert.throws(()=>api.hijriDifference({...first,...second},null),/تعذر قراءة جدول/);
}
{
 const reference='2026-12-14';
 const ramadan=api.ramadanCountdown(reference,data);
 assert.equal(ramadan.hijriLabel,'1 رمضان 1448 هـ');
 assert.equal(ramadan.date,'2027-02-08');
 assert.equal(ramadan.daysRemaining,56);
 assert.equal(ramadan.sighting.hijriLabel,'29 شعبان 1448 هـ');
 assert.equal(ramadan.sighting.date,'2027-02-06');
 assert.equal(api.calculate('ramadan-countdown',{reference},data)['الأيام المتبقية'],'56');
 assert.equal(api.calculate('ramadan-countdown',{reference},data)['ليلة تحري هلال رمضان'],'2027-02-06');
 assert.equal(api.ramadanCountdown('2027-02-08',data).daysRemaining,0);
 const nextRamadan=api.ramadanCountdown('2027-02-09',data);
 assert.equal(nextRamadan.hijriLabel,'1 رمضان 1449 هـ');
 assert.equal(nextRamadan.date,'2028-01-28');
 assert.equal(nextRamadan.daysRemaining,353);

 const eids=api.eidDates(reference,data);
 assert.equal(eids.fitr.hijriLabel,'1 شوال 1448 هـ');
 assert.equal(eids.fitr.date,'2027-03-09');
 assert.equal(eids.fitr.daysRemaining,85);
 assert.equal(eids.observations.shawwal.hijriLabel,'29 رمضان 1448 هـ');
 assert.equal(eids.observations.shawwal.date,'2027-03-08');
 assert.equal(eids.observations.dhulHijjah.date,'2027-05-06');
 assert.equal(eids.arafah.hijriLabel,'9 ذو الحجة 1448 هـ');
 assert.equal(eids.arafah.date,'2027-05-15');
 assert.equal(eids.adha.hijriLabel,'10 ذو الحجة 1448 هـ');
 assert.equal(eids.adha.date,'2027-05-16');
 assert.equal(eids.adha.daysRemaining,153);
 assert.equal(api.calculate('eid-dates',{reference},data)['الأيام حتى عيد الأضحى'],'153');
 assert.equal(api.calculate('eid-dates',{reference},data)['يوم عرفة — ميلادي متوقع'],'2027-05-15');
 assert.equal(api.calculate('eid-dates',{reference},data)['ليلة تحري هلال شوال'],'2027-03-08');
 const eidDay=api.eidDates('2027-03-09',data);
 assert.equal(eidDay.fitr.daysRemaining,0);
 assert.equal(eidDay.adha.daysRemaining,68);

 assert.deepEqual(api.hijriForGregorian('1937-03-14',data),{day:1,month:1,year:1356});
 assert.deepEqual(api.hijriForGregorian('2077-11-16',data),{day:30,month:12,year:1500});
 assert.throws(()=>api.ramadanCountdown('1937-03-13',data),/خارج نطاق جدول/);
 assert.throws(()=>api.eidDates('2077-11-16',data),/الموعد التالي خارج نطاق/);
 assert.throws(()=>api.ramadanCountdown('2027-02-30',data),/تاريخ مقارنة ميلاديًا صالحًا/);
}
console.log('PASS: 7 date tools; Gregorian edges, ISO boundaries, signed countdowns, and Ramadan/Eid Umm al-Qura cases.');
