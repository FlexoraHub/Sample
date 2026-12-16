// monthly module: extracted from original admin.js; logic preserved.
function computeBusMonthPercentages(busId, dayDates) {
  const bStudents = db.students.filter(s => s.busId === busId);
  let pEntries = 0, aEntries = 0;
  dayDates.forEach(d => {
    if (isHoliday(d)) return;
    bStudents.forEach(s => {
      const fnRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && (x.period || 'FN') === 'FN');
      const anRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && (x.period || 'FN') === 'AN');
      if (fnRec?.status === 'Present') pEntries++;
      else if (fnRec?.status === 'Absent') aEntries++;
      if (anRec?.status === 'Present') pEntries++;
      else if (anRec?.status === 'Absent') aEntries++;
    });
  });
  const totalMarked = pEntries + aEntries;
  const presentPct = totalMarked ? ((pEntries / totalMarked) * 100).toFixed(1) : '0.0';
  const absentPct = totalMarked ? ((aEntries / totalMarked) * 100).toFixed(1) : '0.0';
  return {
    strength: bStudents.length,
    pEntries,
    aEntries,
    totalMarked,
    presentPct,
    absentPct
  };
}

function renderMonthly() {
  const month = document.getElementById('monthPick').value || monthStr();
  const busFilter = document.getElementById('monthlyBus').value || 'all';
  const area = document.getElementById('monthlyReportArea');

  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const dayDates = Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

  if (busFilter === 'all') {
    let grandP = 0, grandA = 0;
    const rows = db.buses.map((b, idx) => {
      const stats = computeBusMonthPercentages(b.id, dayDates);
      grandP += stats.pEntries;
      grandA += stats.aEntries;
      return `<tr>
        <td>${idx + 1}</td>
        <td><b>${esc(b.name)}</b></td>
        <td><code>${esc(b.routeNo || b.id)}</code></td>
        <td>${esc(b.route || '-')}</td>
        <td><b>${stats.strength}</b></td>
        <td><span class="pill present">${stats.presentPct}%</span></td>
        <td><span class="pill absent">${stats.absentPct}%</span></td>
        <td class="no-print"><button class="sm" onclick="viewAdminBusMonthlyRegister('${b.id}')">🚌 View Bus Report</button></td>
      </tr>`;
    }).join('');

    const grandMarked = grandP + grandA;
    const overallPPct = grandMarked ? ((grandP / grandMarked) * 100).toFixed(1) + '%' : '0.0%';
    const overallAPct = grandMarked ? ((grandA / grandMarked) * 100).toFixed(1) + '%' : '0.0%';

    area.innerHTML = `
      <div class="print-title"><h2>KIT Transports — Monthly Bus Attendance Percentage Report</h2><p>Month: ${esc(month)} | Overall Present: ${overallPPct} | Overall Absent: ${overallAPct}</p></div>
      <div class="grid stat-grid-screen">
        <div class="stat"><b>${db.buses.length}</b><span>Total Buses</span></div>
        <div class="stat"><b style="color:var(--green)">${overallPPct}</b><span>Overall Present %</span></div>
        <div class="stat"><b style="color:var(--red)">${overallAPct}</b><span>Overall Absent %</span></div>
      </div><br class="no-print">
      <div class="table-wrap"><table>
        <tr>
          <th>S.No</th>
          <th>Bus Number</th>
          <th>Bus Route No</th>
          <th>Bus Route Name</th>
          <th>Total Strength</th>
          <th>Overall Present %</th>
          <th>Overall Absent %</th>
          <th class="no-print">View Report</th>
        </tr>
        ${rows || '<tr><td colspan="8" class="empty">No buses registered.</td></tr>'}
      </table></div>`;
  } else {
    const bus = db.buses.find(b => b.id === busFilter);
    const students = db.students.filter(s => s.busId === busFilter);
    area.innerHTML = buildKangeyamRegisterHTML(bus, month, students, dayDates);
  }
}

function exportDailyExcelAdmin() {
  const targetDate = document.getElementById('dailyFromDate').value || todayStr();
  const busFilter = document.getElementById('dailyBus').value || 'all';
  const targetBuses = busFilter === 'all' ? db.buses : db.buses.filter(b => b.id === busFilter);
  if (!targetBuses.length) return alert('No buses available.');

  const rows = targetBuses.map((b, idx) => {
    const bStudents = db.students.filter(s => s.busId === b.id);
    const bStuIds = bStudents.map(s => s.id);
    const hol = isHoliday(targetDate);
    if (hol) {
      return {
        'S.No': idx + 1,
        'Date': targetDate,
        'Bus Number': b.name,
        'Bus Route No': b.routeNo || b.id,
        'Bus Route Name': b.route || '-',
        'Total Strength': bStudents.length,
        'Total Present Count': 'HOLIDAY',
        'Total Absent Count': 'HOLIDAY'
      };
    }
    const fn = countPeriodAttendance(bStuIds, targetDate, 'FN');
    const an = countPeriodAttendance(bStuIds, targetDate, 'AN');
    return {
      'S.No': idx + 1,
      'Date': targetDate,
      'Bus Number': b.name,
      'Bus Route No': b.routeNo || b.id,
      'Bus Route Name': b.route || '-',
      'Total Strength': bStudents.length,
      'Total Present Count': `FN: ${fn.p} | AN: ${an.p}`,
      'Total Absent Count': `FN: ${fn.a} | AN: ${an.a}`
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daily_Report');
  XLSX.writeFile(wb, `KIT_Daily_Bus_Report_${targetDate}.xlsx`);
}

function exportMonthlyExcelAdmin() {
  const month = document.getElementById('monthPick').value || monthStr();
  const busFilter = document.getElementById('monthlyBus').value || 'all';
  const [yr, mo] = month.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const dayDates = Array.from({ length: daysInMonth }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);

  const wb = XLSX.utils.book_new();

  if (busFilter === 'all') {
    const rows = db.buses.map((b, idx) => {
      const st = computeBusMonthPercentages(b.id, dayDates);
      return {
        'S.No': idx + 1,
        'Bus Number': b.name,
        'Bus Route No': b.routeNo || b.id,
        'Bus Route Name': b.route || '-',
        'Total Strength': st.strength,
        'Overall Present %': st.presentPct + '%',
        'Overall Absent %': st.absentPct + '%'
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Monthly_All_Buses');
  } else {
    const bus = db.buses.find(b => b.id === busFilter);
    const students = db.students.filter(s => s.busId === busFilter);
    exportRegisterSingleSheetExcel(bus, month, students, dayDates);
    return;
  }

  XLSX.writeFile(wb, `KIT_Monthly_Percentage_Report_${month}.xlsx`);
}


async function exportSingleBusMonthlyPDF() {
  const busFilter = document.getElementById('monthlyBus')?.value;
  if (!busFilter || busFilter === 'all') {
    return alert('Please select a particular bus first (or click "View Report" on a bus) to export its 1-month PDF register.');
  }
  try {
    const snap = await fbDb.collection('system').doc('transportData').get();
    if (snap.exists) {
      db = snap.data();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    }
  } catch (e) {}
  renderMonthly();
  setTimeout(() => {
    window.print();
  }, 150);
}

function printSection(sectionId) {
  window.print();
}


function updateMonthlyAutoBadge() {
  const isOn = document.getElementById('autoMonthlyEnabled')?.value === 'true';
  const badge = document.getElementById('autoMonthlyStatusBadge');
  if (!badge) return;
  badge.textContent = isOn ? 'MONTHLY AUTO REPORT: ON' : 'MONTHLY AUTO REPORT: OFF';
  badge.className = 'pill ' + (isOn ? 'present' : 'absent');
}

function loadMonthlyAutoFields() {
  const cfg = db.monthlyAutoConfig || {};
  const enEl = document.getElementById('autoMonthlyEnabled');
  const timeEl = document.getElementById('autoMonthlyTime');
  const emailEl = document.getElementById('autoMonthlyEmail');
  const scopeEl = document.getElementById('autoMonthlyScope');
  if (!enEl) return;

  if (document.activeElement !== enEl) enEl.value = String(cfg.enabled === true || cfg.enabled === 'true');
  if (document.activeElement !== timeEl && cfg.reportTime) timeEl.value = cfg.reportTime;
  if (document.activeElement !== emailEl) {
    emailEl.value = cfg.recipientEmail || db.autoReportConfig?.recipientEmail || '';
  }
  if (document.activeElement !== scopeEl && cfg.busId && [...scopeEl.options].some(o => o.value === cfg.busId)) scopeEl.value = cfg.busId;
  updateMonthlyAutoBadge();
}

async function saveMonthlyAutoSettings() {
  const enabled = document.getElementById('autoMonthlyEnabled').value === 'true';
  const reportTime = document.getElementById('autoMonthlyTime').value || '17:00';
  const recipientEmail = document.getElementById('autoMonthlyEmail').value.trim();
  const busId = document.getElementById('autoMonthlyScope').value || 'all';
  const webhookUrl = db.monthlyAutoConfig?.webhookUrl || db.autoReportConfig?.webhookUrl || DEFAULT_WEBHOOK_URL;

  if (enabled && !recipientEmail) {
    return alert('Please enter the Recipient Email ID before enabling Monthly Auto Report.');
  }

  db.monthlyAutoConfig = {
    enabled,
    reportTime,
    recipientEmail,
    busId,
    webhookUrl,
    updatedAt: new Date().toISOString()
  };

  applyHeaderBranding();
  await persistDB();
  updateMonthlyAutoBadge();
  const fbEl = document.getElementById('autoMonthlyFeedback');
  fbEl.textContent = 'Saving Monthly Auto-Report settings...';

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'saveMonthlyConfig', monthlyConfig: db.monthlyAutoConfig })
    });
    fbEl.textContent = `✅ Monthly Auto-Report settings saved! Scheduled time: ${reportTime} (${enabled ? 'Enabled' : 'Disabled'}).`;
  } catch (e) {
    fbEl.textContent = 'Saved in Firestore.';
  }
}

async function triggerGenerateMonthlyNow() {
  const webhookUrl = db.monthlyAutoConfig?.webhookUrl || db.autoReportConfig?.webhookUrl || DEFAULT_WEBHOOK_URL;
  const recipientEmail = document.getElementById('autoMonthlyEmail').value.trim() || db.monthlyAutoConfig?.recipientEmail || db.autoReportConfig?.recipientEmail;
  const targetMonth = document.getElementById('monthPick').value || monthStr();
  const selectedBus = document.getElementById('monthlyBus').value;
  const busId = selectedBus !== 'all' ? selectedBus : (document.getElementById('autoMonthlyScope').value || 'all');

  if (!recipientEmail) return alert('Please enter the Recipient Email ID.');

  const btn = document.getElementById('btnGenerateMonthlyNow');
  const fbEl = document.getElementById('autoMonthlyFeedback');
  btn.disabled = true;
  fbEl.textContent = '⏳ Generating Monthly Percentage Report (Excel + PDF) & sending email...';

  applyHeaderBranding();
  await persistDB();
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'generateMonthlyNow',
        month: targetMonth,
        busId,
        recipientEmail,
        monthlyConfig: {
          enabled: document.getElementById('autoMonthlyEnabled').value === 'true',
          reportTime: document.getElementById('autoMonthlyTime').value || '17:00',
          recipientEmail,
          busId: document.getElementById('autoMonthlyScope').value || 'all',
          webhookUrl
        }
      })
    });
    fbEl.textContent = `✅ Monthly Percentage Report emailed to ${recipientEmail} for ${targetMonth} (PDF + Excel attached).`;
    alert(`Monthly Report (Excel + PDF) generated & emailed to ${recipientEmail}!`);
  } catch (err) {
    fbEl.textContent = '❌ Failed to reach report service.';
  } finally {
    btn.disabled = false;
  }
}

const MONTH_NAMES_FULL = ['January','February','March','April','May','June','July','August','September','October','November','December'];

function formatRegisterMonthTitle(monthVal) {
  const [yStr, mStr] = String(monthVal || monthStr()).split('-');
  const yNum = parseInt(yStr, 10) || new Date().getFullYear();
  const mIdx = (parseInt(mStr, 10) || 1) - 1;
  const mName = MONTH_NAMES_FULL[mIdx] || monthVal;
  return { mName, yNum, label: `${mName} ${yNum}` };
}

function buildKangeyamRegisterHTML(busObj, monthVal, studentsList, dayDates) {
  const { mName, yNum } = formatRegisterMonthTitle(monthVal);
  const routeNoDisp = busObj?.routeNo || busObj?.id || '-';
  const busNameDisp = busObj?.name || '-';
  const inchargeDisp = busObj?.incharge || '-';

  let totalPresentAll = 0;
  let totalAbsentAll = 0;
  let totalFnPAll = 0;
  let totalFnAAll = 0;
  let totalAnPAll = 0;
  let totalAnAAll = 0;
  let totalWorkingEntries = 0;

  const colStats = dayDates.map(d => {
    const hol = isHoliday(d);
    if (hol) {
      return {
        fn: { p: 'H', a: 'H', hasEntries: false, isHoliday: true },
        an: { p: 'H', a: 'H', hasEntries: false, isHoliday: true }
      };
    }
    let fnP = 0, fnA = 0, fnHas = false;
    let anP = 0, anA = 0, anHas = false;
    studentsList.forEach(s => {
      const fnRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'FN');
      const anRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'AN');
      if (fnRec) {
        fnHas = true;
        if (fnRec.status === 'Present') fnP++; else if (fnRec.status === 'Absent') fnA++;
      }
      if (anRec) {
        anHas = true;
        if (anRec.status === 'Present') anP++; else if (anRec.status === 'Absent') anA++;
      }
    });
    return {
      fn: { p: fnP, a: fnA, hasEntries: fnHas, isHoliday: false },
      an: { p: anP, a: anA, hasEntries: anHas, isHoliday: false }
    };
  });

  const dayTopHeaders = dayDates.map((_, i) => `<th colspan="2">${i + 1}</th>`).join('');
  const daySubHeaders = dayDates.map(() => `<th>M</th><th>E</th>`).join('');

  const studentRows = studentsList.map((s, idx) => {
    let stuP = 0, stuA = 0;
    const cells = dayDates.map(d => {
      if (isHoliday(d)) {
        return `<td class="matrix-cell m-h">H</td><td class="matrix-cell m-h">H</td>`;
      }
      const fnRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'FN');
      const anRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'AN');

      let mCell = `<td class="muted">-</td>`;
      if (fnRec?.status === 'Present') {
        stuP++; totalFnPAll++; totalPresentAll++; totalWorkingEntries++;
        mCell = `<td class="matrix-cell m-p">P</td>`;
      } else if (fnRec?.status === 'Absent') {
        stuA++; totalFnAAll++; totalAbsentAll++; totalWorkingEntries++;
        mCell = `<td class="matrix-cell m-a">A</td>`;
      }

      let eCell = `<td class="muted">-</td>`;
      if (anRec?.status === 'Present') {
        stuP++; totalAnPAll++; totalPresentAll++; totalWorkingEntries++;
        eCell = `<td class="matrix-cell m-p">P</td>`;
      } else if (anRec?.status === 'Absent') {
        stuA++; totalAnAAll++; totalAbsentAll++; totalWorkingEntries++;
        eCell = `<td class="matrix-cell m-a">A</td>`;
      }

      return mCell + eCell;
    }).join('');

    const marked = stuP + stuA;
    const pPct = marked ? ((stuP / marked) * 100).toFixed(1) + '%' : '0.0%';
    const aPct = marked ? ((stuA / marked) * 100).toFixed(1) + '%' : '0.0%';

    return `<tr>
      <td>${idx + 1}</td>
      <td class="left"><b>${esc(s.name)}</b> <span class="muted">(${esc(s.id)})</span></td>
      <td>${esc(s.year || '-')}</td>
      <td>${esc(s.dept || s.department || '-')}</td>
      <td class="left">${esc(s.stop)}</td>
      ${cells}
      <td><b>${stuP}</b></td>
      <td><b>${stuA}</b></td>
      <td><span class="pill present">${pPct}</span></td>
      <td><span class="pill absent">${aPct}</span></td>
    </tr>`;
  }).join('');

  const strengthCells = dayDates.map(() => `<td>${studentsList.length}</td><td>${studentsList.length}</td>`).join('');
  const presentColCells = colStats.map(cs => {
    const mC = cs.fn.isHoliday ? `<td class="m-h">H</td>` : (cs.fn.hasEntries ? `<td class="m-p">${cs.fn.p}</td>` : `<td>-</td>`);
    const eC = cs.an.isHoliday ? `<td class="m-h">H</td>` : (cs.an.hasEntries ? `<td class="m-p">${cs.an.p}</td>` : `<td>-</td>`);
    return mC + eC;
  }).join('');
  const absentColCells = colStats.map(cs => {
    const mC = cs.fn.isHoliday ? `<td class="m-h">H</td>` : (cs.fn.hasEntries ? `<td class="m-a">${cs.fn.a}</td>` : `<td>-</td>`);
    const eC = cs.an.isHoliday ? `<td class="m-h">H</td>` : (cs.an.hasEntries ? `<td class="m-a">${cs.an.a}</td>` : `<td>-</td>`);
    return mC + eC;
  }).join('');
  const inchargeSignCells = dayDates.map(() => `<td>&nbsp;</td><td>&nbsp;</td>`).join('');
  const tmSignCells = dayDates.map(() => `<td>&nbsp;</td><td>&nbsp;</td>`).join('');
  const prinSignCells = dayDates.map(() => `<td>&nbsp;</td><td>&nbsp;</td>`).join('');

  const overallPPct = totalWorkingEntries ? ((totalPresentAll / totalWorkingEntries) * 100).toFixed(1) + '%' : '0.0%';
  const overallAPct = totalWorkingEntries ? ((totalAbsentAll / totalWorkingEntries) * 100).toFixed(1) + '%' : '0.0%';
  const extraCols = (dayDates.length * 2) + 4;

  return `
    <div class="reg-sheet-box">
      <div class="reg-top-banner">
        <div>
          <h3 class="reg-inst-title">Kangeyam Institutions, Nathakadaiyur, Kangeyam, Tiruppur.</h3>
          <div class="reg-inst-sub">Monthly Attendance Register • Bus: <b>${esc(busNameDisp)}</b></div>
        </div>
        <img src="kitlogo.png" alt="KIT Logo" style="height:44px;width:auto;object-fit:contain;" onerror="this.style.display='none'">
      </div>
      <div class="reg-meta-strip">
        <div>Bus Route No. <u>&nbsp;${esc(routeNoDisp)}&nbsp;</u></div>
        <div>Register of Attendance for the Month of <u>&nbsp;${esc(mName)}&nbsp;</u> 20<u>&nbsp;${esc(String(yNum).slice(-2))}&nbsp;</u></div>
        <div>Overall Present: <b>${overallPPct}</b> | Absent: <b>${overallAPct}</b></div>
      </div>
      <div class="table-wrap">
        <table class="reg-table">
          <thead>
            <tr>
              <th rowspan="2">S.No</th>
              <th rowspan="2" class="left">NAME OF THE STUDENT</th>
              <th rowspan="2">YEAR</th>
              <th rowspan="2">DEPT</th>
              <th rowspan="2" class="left">STAGE NAME</th>
              ${dayTopHeaders}
              <th rowspan="2">TOTAL PRESENT</th>
              <th rowspan="2">TOTAL ABSENT</th>
              <th rowspan="2">PRESENT %</th>
              <th rowspan="2">ABSENT %</th>
            </tr>
            <tr>
              ${daySubHeaders}
            </tr>
          </thead>
          <tbody>
            ${studentRows || `<tr><td colspan="${5 + extraCols}" class="empty">No students registered in this bus.</td></tr>`}
            <tr class="reg-foot-row">
              <td colspan="5" class="left">TOTAL STRENGTH</td>
              ${strengthCells}
              <td>${studentsList.length}</td>
              <td>-</td>
              <td>-</td>
              <td>-</td>
            </tr>
            <tr class="reg-foot-row">
              <td colspan="5" class="left">TOTAL PRESENT (M: ${totalFnPAll} | E: ${totalAnPAll})</td>
              ${presentColCells}
              <td>${totalPresentAll}</td>
              <td>-</td>
              <td>${overallPPct}</td>
              <td>-</td>
            </tr>
            <tr class="reg-foot-row">
              <td colspan="5" class="left">TOTAL ABSENT (M: ${totalFnAAll} | E: ${totalAnAAll})</td>
              ${absentColCells}
              <td>-</td>
              <td>${totalAbsentAll}</td>
              <td>-</td>
              <td>${overallAPct}</td>
            </tr>
            <tr class="reg-foot-row">
              <td colspan="5" class="left">BUS INCHARGE (Attendance by)</td>
              ${inchargeSignCells}
              <td colspan="4">&nbsp;</td>
            </tr>
            <tr class="reg-foot-row">
              <td colspan="5" class="left">TRANSPORT MANAGER</td>
              ${tmSignCells}
              <td colspan="4">&nbsp;</td>
            </tr>
            <tr class="reg-foot-row">
              <td colspan="5" class="left">PRINCIPAL</td>
              ${prinSignCells}
              <td colspan="4">&nbsp;</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function exportRegisterSingleSheetExcel(busObj, monthVal, studentsList, dayDates) {
  const { mName, yNum } = formatRegisterMonthTitle(monthVal);
  const routeNoDisp = busObj?.routeNo || busObj?.id || '-';
  const busNameDisp = busObj?.name || '-';
  const inchargeDisp = busObj?.incharge || '-';

  const aoa = [];
  aoa.push(['Kangeyam Institutions, Nathakadaiyur, Kangeyam, Tiruppur.']);
  aoa.push([`Bus Route No.: ${routeNoDisp} (${busNameDisp})    |    Register of Attendance for the Month of ${mName} ${yNum}`]);
  aoa.push([]);

  const rowHdr1 = ['S.No', 'NAME OF THE STUDENT', 'YEAR', 'DEPT', 'STAGE NAME'];
  const rowHdr2 = ['', '', '', '', ''];
  dayDates.forEach((_, idx) => {
    rowHdr1.push(`Day ${idx + 1}`, '');
    rowHdr2.push('M', 'E');
  });
  rowHdr1.push('TOTAL PRESENT', 'TOTAL ABSENT', 'PRESENT %', 'ABSENT %');
  rowHdr2.push('', '', '', '');
  aoa.push(rowHdr1, rowHdr2);

  let totalPresentAll = 0, totalAbsentAll = 0, totalWorkingEntries = 0;
  const colP = dayDates.map(() => [0, 0]);
  const colA = dayDates.map(() => [0, 0]);

  studentsList.forEach((s, i) => {
    let stuP = 0, stuA = 0;
    const r = [i + 1, s.name, s.year || '-', s.dept || s.department || '-', s.stop];
    dayDates.forEach((d, dIdx) => {
      const hol = isHoliday(d);
      if (hol) {
        r.push('H', 'H');
        return;
      }
      const fnRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'FN');
      const anRec = db.studentAttendance.find(x => x.studentId === s.id && x.date === d && x.busId === busObj.id && (x.period || 'FN') === 'AN');
      if (fnRec?.status === 'Present') { r.push('P'); stuP++; totalPresentAll++; totalWorkingEntries++; colP[dIdx][0]++; }
      else if (fnRec?.status === 'Absent') { r.push('A'); stuA++; totalAbsentAll++; totalWorkingEntries++; colA[dIdx][0]++; }
      else r.push('-');

      if (anRec?.status === 'Present') { r.push('P'); stuP++; totalPresentAll++; totalWorkingEntries++; colP[dIdx][1]++; }
      else if (anRec?.status === 'Absent') { r.push('A'); stuA++; totalAbsentAll++; totalWorkingEntries++; colA[dIdx][1]++; }
      else r.push('-');
    });
    const marked = stuP + stuA;
    r.push(stuP, stuA, (marked ? ((stuP / marked) * 100).toFixed(1) : '0.0') + '%', (marked ? ((stuA / marked) * 100).toFixed(1) : '0.0') + '%');
    aoa.push(r);
  });

  const strRow = ['TOTAL STRENGTH', '', '', '', ''];
  const pRow = ['TOTAL PRESENT', '', '', '', ''];
  const aRow = ['TOTAL ABSENT', '', '', '', ''];
  const incRow = ['BUS INCHARGE (Attendance by)', '', '', '', ''];
  const tmRow = ['TRANSPORT MANAGER', '', '', '', ''];
  const prRow = ['PRINCIPAL', '', '', '', ''];

  dayDates.forEach((_, dIdx) => {
    strRow.push(studentsList.length, studentsList.length);
    pRow.push(colP[dIdx][0], colP[dIdx][1]);
    aRow.push(colA[dIdx][0], colA[dIdx][1]);
    incRow.push('', '');
    tmRow.push('', '');
    prRow.push('', '');
  });

  const ovPPct = (totalWorkingEntries ? ((totalPresentAll / totalWorkingEntries) * 100).toFixed(1) : '0.0') + '%';
  const ovAPct = (totalWorkingEntries ? ((totalAbsentAll / totalWorkingEntries) * 100).toFixed(1) : '0.0') + '%';
  strRow.push(studentsList.length, '', '', '');
  pRow.push(totalPresentAll, '', ovPPct, '');
  aRow.push('', totalAbsentAll, '', ovAPct);
  incRow.push('', '', '', '');
  tmRow.push('', '', '', '');
  prRow.push('', '', '', '');

  aoa.push(strRow, pRow, aRow, incRow, tmRow, prRow);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!pageSetup'] = { orientation: 'landscape', fitToWidth: 1, fitToHeight: 1 };
  ws['!sheetPr'] = { pageSetUpPr: { fitToPage: true } };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monthly_Register');
  XLSX.writeFile(wb, `KIT_Monthly_Register_${routeNoDisp}_${monthVal}.xlsx`);
}


async function viewAdminBusMonthlyRegister(busId) {
  try {
    const snap = await fbDb.collection('system').doc('transportData').get();
    if (snap.exists) {
      db = snap.data();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    }
  } catch (e) {}
  const sel = document.getElementById('monthlyBus');
  if (sel) sel.value = busId;
  renderMonthly();
  document.getElementById('monthlyReportArea')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}


