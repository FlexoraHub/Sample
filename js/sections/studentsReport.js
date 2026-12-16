// studentsReport module: extracted from original admin.js; logic preserved.
function previewNextAdminStuId() {
  const busId = document.getElementById('studentBus')?.value;
  const inp = document.getElementById('adminAutoStuId');
  if (inp && busId) {
    inp.value = generateNextStudentId(busId);
  }
}

async function addStudent() {
  const busId = document.getElementById('studentBus').value;
  const name = document.getElementById('studentName').value.trim();
  const year = document.getElementById('studentYear').value;
  const stop = document.getElementById('studentStop').value.trim();
  const contact = document.getElementById('studentContact').value.trim();

  if (!busId || !name || !stop) {
    return alert('Please select Bus and enter Student Name and Boarding Point.');
  }

  const stuId = generateNextStudentId(busId);
  db.students.push({ id: stuId, busId, name, year, stop, contact: contact || '-' });

  document.getElementById('studentName').value = '';
  document.getElementById('studentStop').value = '';
  document.getElementById('studentContact').value = '';

  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  alert(`Student "${name}" added (${stuId}).`);
}

let adminBulkDraft = [];

function downloadSampleStudentTemplate() {
  const sampleRows = [
    { 'Student Name': 'Rohith', 'Year': 'III Year', 'Boarding Point': 'Chettipalayam', 'Email ID': 'rohith@kit.edu', 'Mobile Number': '9876543210' },
    { 'Student Name': 'Gokul', 'Year': 'II Year', 'Boarding Point': 'Kovilvazhi', 'Email ID': 'gokul@kit.edu', 'Mobile Number': '9876543211' },
    { 'Student Name': 'Divya', 'Year': 'I Year', 'Boarding Point': 'Chettipalayam', 'Email ID': 'divya@kit.edu', 'Mobile Number': '9876543212' }
  ];
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Students');
  XLSX.writeFile(wb, 'KIT_Bus_Students_GoogleForm_Template.xlsx');
}

function handleAdminExcelUpload(evt) {
  const file = evt.target.files?.[0];
  const busId = document.getElementById('studentBus')?.value;
  if (!file) return;
  if (!busId) {
    evt.target.value = '';
    return alert('Please select a Bus first.');
  }

  const reader = new FileReader();
  reader.onload = e => {
    try {
      const wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      const rawRows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      const parsed = rawRows.map(mapExcelRowToStudent).filter(r => r.name);
      if (!parsed.length) {
        return alert('No valid student rows found in the uploaded file.');
      }
      adminBulkDraft = parsed;
      sortAndRenderAdminBulkPreview();
    } catch (err) {
      alert('Error reading Excel/CSV file. Please upload a valid .xlsx, .xls, or .csv file.');
    }
  };
  reader.readAsArrayBuffer(file);
}

function sortAndRenderAdminBulkPreview() {
  const busId = document.getElementById('studentBus')?.value;
  const panel = document.getElementById('adminBulkPreviewPanel');
  if (!adminBulkDraft.length || !busId) {
    panel.classList.add('hidden');
    return;
  }

  adminBulkDraft.sort((a, b) => {
    const sCmp = String(a.stop || '').localeCompare(String(b.stop || ''), undefined, { sensitivity: 'base' });
    return sCmp !== 0 ? sCmp : String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' });
  });

  const { prefix, nextSeq } = getNextStudentSequence(busId);
  let seq = nextSeq;
  adminBulkDraft.forEach(item => {
    let cand = formatStudentSeriesId(prefix, seq);
    while ((db.students || []).some(s => s.id === cand)) {
      seq++;
      cand = formatStudentSeriesId(prefix, seq);
    }
    item.previewId = cand;
    seq++;
  });

  const distinctStops = [...new Set(adminBulkDraft.map(r => r.stop).filter(Boolean))];
  const stopSel = document.getElementById('adminFindStopSelect');
  stopSel.innerHTML = distinctStops.map(st => `<option value="${esc(st)}">${esc(st)} (${adminBulkDraft.filter(x => x.stop === st).length})</option>`).join('');

  document.getElementById('adminBulkCount').textContent = adminBulkDraft.length;
  document.getElementById('adminBulkPreviewTable').innerHTML = `<div class="table-wrap"><table>
    <tr>
      <th>S.No</th>
      <th>Auto Student ID</th>
      <th>Student Name</th>
      <th>Year</th>
      <th>Boarding Point (Stop)</th>
      <th>Email ID / Mobile</th>
      <th>Remove</th>
    </tr>
    ${adminBulkDraft.map((r, i) => `<tr>
      <td>${i + 1}</td>
      <td><code><b>${esc(r.previewId)}</b></code></td>
      <td><input class="inline-edit" value="${esc(r.name)}" onchange="adminBulkDraft[${i}].name=this.value.trim()"></td>
      <td><input class="inline-edit" value="${esc(r.year)}" onchange="adminBulkDraft[${i}].year=this.value.trim()"></td>
      <td><input class="inline-edit" value="${esc(r.stop)}" onchange="adminBulkDraft[${i}].stop=this.value.trim();sortAndRenderAdminBulkPreview();"></td>
      <td><input class="inline-edit" value="${esc(r.contact)}" onchange="adminBulkDraft[${i}].contact=this.value.trim()"></td>
      <td><button class="danger sm" onclick="adminBulkDraft.splice(${i},1);sortAndRenderAdminBulkPreview();">✕</button></td>
    </tr>`).join('')}
  </table></div>`;

  panel.classList.remove('hidden');
}

function bulkRenameAdminStop() {
  const targetStop = document.getElementById('adminFindStopSelect').value;
  const fixedStop = document.getElementById('adminReplaceStopInput').value.trim();
  if (!targetStop || !fixedStop) return alert('Select a boarding point and enter the corrected name.');
  adminBulkDraft.forEach(r => {
    if (r.stop === targetStop) r.stop = fixedStop;
  });
  document.getElementById('adminReplaceStopInput').value = '';
  sortAndRenderAdminBulkPreview();
}

function clearAdminBulkPreview() {
  adminBulkDraft = [];
  const inp = document.getElementById('adminExcelInput');
  if (inp) inp.value = '';
  document.getElementById('adminBulkPreviewPanel')?.classList.add('hidden');
}

async function saveAdminBulkStudents() {
  const busId = document.getElementById('studentBus')?.value;
  if (!busId || !adminBulkDraft.length) return;

  sortAndRenderAdminBulkPreview();
  adminBulkDraft.forEach(item => {
    if (!item.name) return;
    db.students.push({
      id: item.previewId,
      busId,
      name: item.name,
      year: item.year || '-',
      stop: item.stop || 'Unspecified Stop',
      contact: item.contact || '-'
    });
  });

  const count = adminBulkDraft.length;
  clearAdminBulkPreview();
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  alert(`✅ ${count} students imported with sequential IDs!`);
}

function renderStudentsReport() {
  const filterBus = document.getElementById('stuReportBusFilter')?.value || 'all';
  const query = (document.getElementById('stuReportSearch')?.value || '').trim().toLowerCase();

  document.getElementById('srTotalBuses').textContent = db.buses.length;
  document.getElementById('srTotalStudents').textContent = db.students.length;

  const targetBuses = filterBus === 'all' ? db.buses : db.buses.filter(b => b.id === filterBus);
  const container = document.getElementById('busSectionAccordions');
  if (!targetBuses.length) {
    container.innerHTML = '<div class="empty">No buses available.</div>';
    return;
  }

  container.innerHTML = targetBuses.map((b, bIdx) => {
    let busStudents = db.students.filter(s => s.busId === b.id);
    if (query) {
      busStudents = busStudents.filter(s =>
        s.name.toLowerCase().includes(query) ||
        s.id.toLowerCase().includes(query) ||
        String(s.year || '').toLowerCase().includes(query) ||
        s.stop.toLowerCase().includes(query)
      );
    }

    const shouldOpen = filterBus !== 'all' || Boolean(query) || bIdx === 0;
    return `
      <details class="bus-accordion" ${shouldOpen ? 'open' : ''}>
        <summary>
          <div>
            🚌 ${esc(b.name)} &nbsp;<span class="muted">(${esc(b.routeNo || b.id)} • ${esc(b.route || '-')})</span>
            &nbsp;—&nbsp;<span style="font-size:12px;color:#47566e">Incharge: ${esc(b.incharge || '-')}</span>
          </div>
          <div class="actions" onclick="event.stopPropagation()">
            <span class="pill present">${busStudents.length} Students</span>
            <button class="secondary sm" onclick="downloadSingleBusStudentsExcel('${b.id}')">⬇ Download Excel</button>
          </div>
        </summary>
        <div class="accordion-body">
          ${busStudents.length ? `
            <div class="table-wrap"><table>
              <tr>
                <th>S.No</th>
                <th>Student ID</th>
                <th>Student Name</th>
                <th>Year</th>
                <th>Boarding Point</th>
                <th>Email / Mobile</th>
                <th class="no-print">Actions</th>
              </tr>
              ${busStudents.map((s, idx) => `<tr>
                <td>${idx + 1}</td>
                <td><code><b>${esc(s.id)}</b></code></td>
                <td><b>${esc(s.name)}</b></td>
                <td>${esc(s.year || '-')}</td>
                <td>${esc(s.stop)}</td>
                <td>${esc(s.contact || '-')}</td>
                <td class="no-print">
                  <div class="actions">
                    <button class="secondary sm" onclick="viewStudentModal('${s.id}')">View</button>
                    <button class="secondary sm" onclick="editStudentModal('${s.id}')">Edit</button>
                    <button class="danger sm" onclick="deleteStudentSynced('${s.id}')">Delete</button>
                  </div>
                </td>
              </tr>`).join('')}
            </table></div>
          ` : '<div class="empty">No students in this bus section.</div>'}
        </div>
      </details>`;
  }).join('');
}

function toggleAllAccordions(openState) {
  document.querySelectorAll('details.bus-accordion').forEach(d => { d.open = openState; });
}

function viewStudentModal(stuId) {
  const s = db.students.find(x => x.id === stuId);
  if (!s) return;
  const b = db.buses.find(x => x.id === s.busId);
  const logs = db.studentAttendance.filter(x => x.studentId === stuId);
  const p = logs.filter(x => x.status === 'Present').length;
  const a = logs.filter(x => x.status === 'Absent').length;

  openModal(`
    <div class="row">
      <h2>Student Profile — ${esc(s.name)}</h2>
      <button class="secondary sm" onclick="closeModal()">Close</button>
    </div>
    <div class="notice">
      <b>Student ID:</b> <code>${esc(s.id)}</code> &nbsp;|&nbsp;
      <b>Bus:</b> ${esc(b?.name || s.busId)} (${esc(b?.routeNo || '')})
    </div>
    <p><b>Student Name:</b> ${esc(s.name)}</p>
    <p><b>Year of Study:</b> ${esc(s.year || '-')}</p>
    <p><b>Boarding Point:</b> ${esc(s.stop)}</p>
    <p><b>Email / Mobile:</b> ${esc(s.contact || '-')}</p>
    <p><b>Attendance Summary:</b> <span class="pill present">Present: ${p}</span> &nbsp; <span class="pill absent">Absent: ${a}</span></p>
  `);
}

function editStudentModal(stuId, afterCallback = null) {
  const s = db.students.find(x => x.id === stuId);
  if (!s) return;
  window._afterStudentEdit = afterCallback;

  openModal(`
    <div class="row">
      <h2>Edit Student — ${esc(s.id)}</h2>
      <button class="secondary sm" onclick="closeModal()">Cancel</button>
    </div>
    <label>Student ID</label>
    <input value="${esc(s.id)}" readonly style="background:#f3f6fa">
    <label>Assigned Bus</label>
    <select id="editStuBus">
      ${db.buses.map(b => `<option value="${b.id}" ${b.id === s.busId ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}
    </select>
    <label>Student Name</label>
    <input id="editStuName" value="${esc(s.name)}">
    <label>Year of Study</label>
    <input id="editStuYear" value="${esc(s.year || '')}">
    <label>Boarding Point</label>
    <input id="editStuStop" value="${esc(s.stop)}">
    <label>Email / Mobile</label>
    <input id="editStuContact" value="${esc(s.contact || '')}">
    <div class="actions" style="margin-top:14px">
      <button onclick="saveStudentEdit('${stuId}')">Save & Sync</button>
    </div>
  `);
}

async function saveStudentEdit(stuId) {
  const s = db.students.find(x => x.id === stuId);
  if (!s) return;
  const newBusId = document.getElementById('editStuBus').value;
  const name = document.getElementById('editStuName').value.trim();
  const year = document.getElementById('editStuYear').value.trim();
  const stop = document.getElementById('editStuStop').value.trim();
  const contact = document.getElementById('editStuContact').value.trim();
  if (!name || !stop) return alert('Name and Boarding Point are required.');

  s.busId = newBusId;
  s.name = name;
  s.year = year || '-';
  s.stop = stop;
  s.contact = contact || '-';

  applyHeaderBranding();
  await persistDB();
  closeModal();
  refreshAll(false);
  if (typeof window._afterStudentEdit === 'function') {
    const fn = window._afterStudentEdit;
    window._afterStudentEdit = null;
    fn();
  }
  alert('Student record updated.');
}

async function deleteStudentSynced(stuId, afterCallback = null) {
  if (!confirm('Delete this student? It will also be removed from the Bus Incharge list.')) return;
  db.students = db.students.filter(s => s.id !== stuId);
  db.studentAttendance = db.studentAttendance.filter(a => a.studentId !== stuId);
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  if (typeof afterCallback === 'function') afterCallback();
}


function buildStudentRosterRows(busObj, studentsList) {
  return studentsList.map((s, idx) => ({
    'S.No': idx + 1,
    'Student ID': s.id,
    'Student Name': s.name,
    'Year': s.year || '-',
    'Boarding Point': s.stop,
    'Email ID / Mobile': s.contact || '-',
    'Bus Number': busObj?.name || s.busId,
    'Route No': busObj?.routeNo || ''
  }));
}

function downloadSingleBusStudentsExcel(busId) {
  const b = db.buses.find(x => x.id === busId);
  const busStudents = db.students.filter(s => s.busId === busId);
  if (!busStudents.length) return alert('No students found in this bus.');
  const rows = buildStudentRosterRows(b, busStudents);
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  const sheetName = (b?.name || busId).replace(/[\/?*[\]:]/g, '').slice(0, 28) || 'Students';
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, `KIT_Students_${(b?.routeNo || b?.name || busId).replace(/[^A-Za-z0-9_-]/g, '_')}.xlsx`);
}

function downloadAdminStudentReportExcel() {
  const filterBus = document.getElementById('stuReportBusFilter')?.value || 'all';
  if (filterBus !== 'all') {
    return downloadSingleBusStudentsExcel(filterBus);
  }
  if (!db.students.length) return alert('No students registered across buses.');

  const wb = XLSX.utils.book_new();
  const allRows = [];
  db.buses.forEach(b => {
    const bStudents = db.students.filter(s => s.busId === b.id);
    if (!bStudents.length) return;
    const rows = buildStudentRosterRows(b, bStudents);
    rows.forEach(r => allRows.push({ 'Bus Route': b.route || '-', ...r }));
    const wsBus = XLSX.utils.json_to_sheet(rows);
    const shName = (b.name || b.id).replace(/[\/?*[\]:]/g, '').slice(0, 28) || 'Bus';
    XLSX.utils.book_append_sheet(wb, wsBus, shName);
  });

  const wsAll = XLSX.utils.json_to_sheet(allRows);
  XLSX.utils.book_append_sheet(wb, wsAll, 'All_Buses_Students');
  XLSX.writeFile(wb, `KIT_All_Buses_Students_Report_${todayStr()}.xlsx`);
}

