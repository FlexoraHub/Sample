// daily module: extracted from original admin.js; logic preserved.
function formatLocalDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getDatesInRange(from, to) {
  const list = [];
  const cur = new Date(`${from}T12:00:00`);
  const end = new Date(`${to}T12:00:00`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) return [from];
  if (cur > end) return [from];
  while (cur <= end && list.length < 62) {
    list.push(formatLocalDate(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return list;
}

function countPeriodAttendance(studentIds, date, period) {
  let p = 0, a = 0;
  studentIds.forEach(sid => {
    const rec = db.studentAttendance.find(x => x.studentId === sid && x.date === date && (x.period || 'FN') === period);
    if (rec?.status === 'Present') p++;
    else if (rec?.status === 'Absent') a++;
  });
  return { p, a };
}

function renderDaily() {
  const from = document.getElementById('dailyFromDate').value || todayStr();
  const to = document.getElementById('dailyToDate').value || from;
  const periodFilter = document.getElementById('dailyPeriod')?.value || 'ALL';
  const busFilter = document.getElementById('dailyBus').value || 'all';
  const area = document.getElementById('dailyReportArea');
  const dates = getDatesInRange(from, to);

  if (busFilter === 'all') {
    let totP = 0, totA = 0;
    const rows = [];

    dates.forEach(d => {
      const hol = isHoliday(d);
      db.buses.forEach(b => {
        const bStudents = db.students.filter(s => s.busId === b.id);
        const bStuIds = bStudents.map(s => s.id);
        if (hol) {
          rows.push(`<tr>
            <td>${rows.length + 1}</td><td>${esc(d)}</td><td><b>${esc(b.name)}</b></td>
            <td><code>${esc(b.routeNo || b.id)}</code></td><td>${esc(b.route || '-')}</td>
            <td><b>${bStudents.length}</b></td><td colspan="2"><span class="pill holiday-pill">HOLIDAY (${esc(hol.reason)})</span></td>
          </tr>`);
        } else {
          const fnCounts = countPeriodAttendance(bStuIds, d, 'FN');
          const anCounts = countPeriodAttendance(bStuIds, d, 'AN');
          let presentHTML = '', absentHTML = '';
          if (periodFilter === 'FN') {
            totP += fnCounts.p; totA += fnCounts.a;
            presentHTML = `<span class="pill present">${fnCounts.p}</span>`;
            absentHTML = `<span class="pill absent">${fnCounts.a}</span>`;
          } else if (periodFilter === 'AN') {
            totP += anCounts.p; totA += anCounts.a;
            presentHTML = `<span class="pill present">${anCounts.p}</span>`;
            absentHTML = `<span class="pill absent">${anCounts.a}</span>`;
          } else {
            totP += fnCounts.p + anCounts.p; totA += fnCounts.a + anCounts.a;
            presentHTML = `<span class="pill present">FN: ${fnCounts.p}</span> &nbsp; <span class="pill present">AN: ${anCounts.p}</span>`;
            absentHTML = `<span class="pill absent">FN: ${fnCounts.a}</span> &nbsp; <span class="pill absent">AN: ${anCounts.a}</span>`;
          }
          rows.push(`<tr>
            <td>${rows.length + 1}</td><td>${esc(d)}</td><td><b>${esc(b.name)}</b></td>
            <td><code>${esc(b.routeNo || b.id)}</code></td><td>${esc(b.route || '-')}</td>
            <td><b>${bStudents.length}</b></td><td>${presentHTML}</td><td>${absentHTML}</td>
          </tr>`);
        }
      });
    });

    area.innerHTML = `
      <div class="print-title"><h2>KIT Transports — Daily Bus Attendance Report</h2><p>Date: ${esc(from)}${from !== to ? ' to ' + esc(to) : ''} | Period: ${esc(periodFilter)}</p></div>
      <div class="grid stat-grid-screen">
        <div class="stat"><b>${db.buses.length}</b><span>Total Buses</span></div>
        <div class="stat"><b>${totP}</b><span>Total Present Count</span></div>
        <div class="stat"><b>${totA}</b><span>Total Absent Count</span></div>
        <div class="stat"><b>${totP + totA}</b><span>Total Marked Entries</span></div>
      </div><br class="no-print">
      <div class="table-wrap"><table>
        <tr><th>S.No</th><th>Date</th><th>Bus Number</th><th>Bus Route No</th><th>Bus Route Name</th><th>Total Strength</th><th>Total Present Count</th><th>Total Absent Count</th></tr>
        ${rows.join('') || '<tr><td colspan="8" class="empty">No data found.</td></tr>'}
      </table></div>`;
  } else {
    const bus = db.buses.find(b => b.id === busFilter);
    if (!bus) {
      area.innerHTML = '<div class="panel empty">Selected bus was not found. Please sync and try again.</div>';
      return;
    }
    const students = db.students.filter(s => s.busId === busFilter);
    // For a particular bus, the selected From Date is the attendance-sheet date.
    const targetDate = from;
    const hol = isHoliday(targetDate);
    const fnCounts = countPeriodAttendance(students.map(s => s.id), targetDate, 'FN');
    const anCounts = countPeriodAttendance(students.map(s => s.id), targetDate, 'AN');
    const pCount = hol ? 0 : periodFilter === 'FN' ? fnCounts.p : periodFilter === 'AN' ? anCounts.p : fnCounts.p + anCounts.p;
    const aCount = hol ? 0 : periodFilter === 'FN' ? fnCounts.a : periodFilter === 'AN' ? anCounts.a : fnCounts.a + anCounts.a;

    const stuRows = students.map((s, idx) => {
      if (hol) return `<tr><td>${idx + 1}</td><td><code>${esc(s.id)}</code></td><td><b>${esc(s.name)}</b></td><td>${esc(s.stop || '-')}</td><td colspan="${periodFilter === 'ALL' ? 2 : 1}"><span class="pill holiday-pill">HOLIDAY</span></td></tr>`;
      const fnRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === targetDate && (x.period || 'FN') === 'FN');
      const anRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === targetDate && (x.period || 'FN') === 'AN');
      const fnSt = fnRec?.status || '-';
      const anSt = anRec?.status || '-';
      const fnBadge = fnSt === '-' ? '<span class="muted">Not Marked</span>' : `<span class="pill ${fnSt === 'Present' ? 'present' : 'absent'}">${esc(fnSt)}</span>`;
      const anBadge = anSt === '-' ? '<span class="muted">Not Marked</span>' : `<span class="pill ${anSt === 'Present' ? 'present' : 'absent'}">${esc(anSt)}</span>`;
      if (periodFilter === 'FN') return `<tr><td>${idx + 1}</td><td><code>${esc(s.id)}</code></td><td><b>${esc(s.name)}</b></td><td>${esc(s.stop || '-')}</td><td>${fnBadge}</td></tr>`;
      if (periodFilter === 'AN') return `<tr><td>${idx + 1}</td><td><code>${esc(s.id)}</code></td><td><b>${esc(s.name)}</b></td><td>${esc(s.stop || '-')}</td><td>${anBadge}</td></tr>`;
      return `<tr><td>${idx + 1}</td><td><code>${esc(s.id)}</code></td><td><b>${esc(s.name)}</b></td><td>${esc(s.stop || '-')}</td><td>${fnBadge}</td><td>${anBadge}</td></tr>`;
    }).join('');

    const sheetHeaders = periodFilter === 'ALL'
      ? '<tr><th>S.No</th><th>Student ID</th><th>Student Name</th><th>Boarding Point</th><th>FN (Morning)</th><th>AN (Evening)</th></tr>'
      : `<tr><th>S.No</th><th>Student ID</th><th>Student Name</th><th>Boarding Point</th><th>${periodFilter === 'FN' ? 'FN (Morning)' : 'AN (Evening)'}</th></tr>`;

    area.innerHTML = `
      <div class="print-title"><h2>KIT Transports — Daily Bus Attendance Summary</h2><p>Bus: ${esc(bus.name)} (${esc(bus.routeNo || '')}) — ${esc(bus.route || '')} | Date: ${esc(targetDate)} | Strength: ${students.length} | Present: ${pCount} | Absent: ${aCount}</p></div>
      <div class="panel">
        <div class="row"><div><h3 style="margin:0 0 5px">${esc(bus.name)} — Route ${esc(bus.routeNo || '-')}</h3><span class="muted">${esc(bus.route || '')} · Attendance date: ${esc(targetDate)} · Period: ${esc(periodFilter)}</span></div></div>
        ${hol ? `<div class="notice holiday" style="margin-top:14px">Campus Holiday: ${esc(hol.reason)}</div>` : ''}
        <div class="grid stat-grid-screen" style="margin-top:14px">
          <div class="stat"><b>${hol ? 'HOLIDAY' : pCount}</b><span>Total Present Count</span></div>
          <div class="stat"><b>${hol ? 'HOLIDAY' : aCount}</b><span>Total Absent Count</span></div>
          <div class="stat"><b>${students.length}</b><span>Total Bus Strength</span></div>
          <div class="stat"><b>${hol ? '—' : pCount + aCount}</b><span>Total Marked Entries</span></div>
        </div>
        <div class="actions no-print" style="margin-top:16px">
          <button type="button" onclick="toggleDailyAttendanceSheet()">📋 View Today Attendance Sheet</button>
        </div>
      </div>
      <div id="dailyBusAttendanceSheet" class="panel hidden">
        <div class="row"><div><h3 style="margin:0">Daily Attendance Sheet</h3><p class="muted" style="margin:5px 0 0">${esc(bus.name)} · Route ${esc(bus.routeNo || '-')} · ${esc(targetDate)}</p></div><button class="secondary sm no-print" onclick="printSection('dailyBusAttendanceSheet')">🖨 Print Sheet</button></div>
        <div class="table-wrap" style="margin-top:14px"><table>${sheetHeaders}${stuRows || `<tr><td colspan="${periodFilter === 'ALL' ? 6 : 5}" class="empty">No students registered for this bus.</td></tr>`}</table></div>
      </div>`;
  }
}

function toggleDailyAttendanceSheet() {
  const sheet = document.getElementById('dailyBusAttendanceSheet');
  if (!sheet) return;
  sheet.classList.toggle('hidden');
  if (!sheet.classList.contains('hidden')) sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


function updateAutoBadge() {
  const isOn = document.getElementById('autoReportEnabled')?.value === 'true';
  const badge = document.getElementById('autoReportStatusBadge');
  if (!badge) return;
  badge.textContent = isOn ? 'AUTO REPORT: ON' : 'AUTO REPORT: OFF';
  badge.className = 'pill ' + (isOn ? 'present' : 'absent');
}

function loadAutoReportFields() {
  const cfg = db.autoReportConfig || {};
  const enEl = document.getElementById('autoReportEnabled');
  const timeEl = document.getElementById('autoReportTime');
  const emailEl = document.getElementById('autoReportEmail');
  const scopeEl = document.getElementById('autoReportScope');
  if (!enEl) return;

  if (document.activeElement !== enEl) enEl.value = String(cfg.enabled === true || cfg.enabled === 'true');
  if (document.activeElement !== timeEl && cfg.reportTime) timeEl.value = cfg.reportTime;
  if (document.activeElement !== emailEl && cfg.recipientEmail) emailEl.value = cfg.recipientEmail;
  if (document.activeElement !== scopeEl && cfg.busId && [...scopeEl.options].some(o => o.value === cfg.busId)) scopeEl.value = cfg.busId;
  updateAutoBadge();
}

async function saveAutoReportSettings() {
  const enabled = document.getElementById('autoReportEnabled').value === 'true';
  const reportTime = document.getElementById('autoReportTime').value || '09:30';
  const recipientEmail = document.getElementById('autoReportEmail').value.trim();
  const busId = document.getElementById('autoReportScope').value || 'all';
  const webhookUrl = db.autoReportConfig?.webhookUrl || DEFAULT_WEBHOOK_URL;

  if (enabled && !recipientEmail) {
    return alert('Please enter the Recipient Email ID before enabling Auto Report.');
  }

  db.autoReportConfig = {
    enabled,
    reportTime,
    recipientEmail,
    busId,
    webhookUrl,
    updatedAt: new Date().toISOString()
  };

  applyHeaderBranding();
  await persistDB();
  updateAutoBadge();
  const fbEl = document.getElementById('autoReportFeedback');
  fbEl.textContent = 'Saving Daily Auto-Report settings...';

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'saveConfig', config: db.autoReportConfig })
    });
    fbEl.textContent = `✅ Daily Auto-Report settings saved! Scheduled time: ${reportTime} (${enabled ? 'Enabled' : 'Disabled'}).`;
  } catch (e) {
    fbEl.textContent = 'Saved in Firestore.';
  }
}

async function triggerGenerateReportNow() {
  const webhookUrl = db.autoReportConfig?.webhookUrl || DEFAULT_WEBHOOK_URL;
  const recipientEmail = document.getElementById('autoReportEmail').value.trim() || db.autoReportConfig?.recipientEmail;
  const targetDate = document.getElementById('dailyFromDate').value || todayStr();
  const dailySelectedBus = document.getElementById('dailyBus').value;
  const busId = dailySelectedBus !== 'all' ? dailySelectedBus : (document.getElementById('autoReportScope').value || 'all');

  if (!recipientEmail) return alert('Please enter the Recipient Email ID.');

  const btn = document.getElementById('btnGenerateNow');
  const fbEl = document.getElementById('autoReportFeedback');
  btn.disabled = true;
  fbEl.textContent = '⏳ Generating Daily Report (Excel + PDF) & sending email...';

  applyHeaderBranding();
  await persistDB();
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generateNow',
        date: targetDate,
        busId,
        recipientEmail,
        config: {
          enabled: document.getElementById('autoReportEnabled').value === 'true',
          reportTime: document.getElementById('autoReportTime').value || '09:30',
          recipientEmail,
          busId: document.getElementById('autoReportScope').value || 'all',
          webhookUrl
        }
      })
    });
    fbEl.textContent = `✅ Daily Report emailed to ${recipientEmail} for ${targetDate} (PDF + Excel attached).`;
    alert(`Daily Report generated & emailed to ${recipientEmail}!`);
  } catch (err) {
    fbEl.textContent = '❌ Failed to reach report service.';
  } finally {
    btn.disabled = false;
  }
}


