// buses module: extracted from original admin.js; logic preserved.
function viewBusStudentsListModal(busId) {
  const b = db.buses.find(x => x.id === busId);
  if (!b) return;
  const students = db.students.filter(s => s.busId === busId);

  openModal(`
    <div class="row">
      <h2>Students Name List — ${esc(b.name)} (${esc(b.routeNo || b.id)})</h2>
      <button class="secondary sm" onclick="closeModal()">Close</button>
    </div>
    <div class="notice">
      <b>Route:</b> ${esc(b.route || '-')} &nbsp;|&nbsp;
      <b>Total Travelling Students:</b> ${students.length}
    </div>
    ${students.length ? `
      <div class="table-wrap"><table>
        <tr><th>S.No</th><th>Student ID</th><th>Student Name</th><th>Year</th><th>Boarding Point</th><th>Email / Mobile</th><th>Actions</th></tr>
        ${students.map((s, i) => `<tr>
          <td>${i + 1}</td>
          <td><code><b>${esc(s.id)}</b></code></td>
          <td><b>${esc(s.name)}</b></td>
          <td>${esc(s.year || '-')}</td>
          <td>${esc(s.stop)}</td>
          <td>${esc(s.contact || '-')}</td>
          <td>
            <div class="actions">
              <button class="secondary sm" onclick="editStudentModal('${s.id}', () => viewBusStudentsListModal('${busId}'))">Edit</button>
              <button class="danger sm" onclick="deleteStudentSynced('${s.id}', () => viewBusStudentsListModal('${busId}'))">Delete</button>
            </div>
          </td>
        </tr>`).join('')}
      </table></div>
    ` : '<div class="empty">No students registered for this bus yet.</div>'}
  `);
}

function viewBusInchargeModal(busId) {
  const b = db.buses.find(x => x.id === busId);
  if (!b) return;
  const incharges = db.users.filter(u => u.busId === busId && u.role === 'incharge');
  const drivers = db.drivers.filter(d => d.busId === busId);

  openModal(`
    <div class="row">
      <h2>Bus Incharge Details — ${esc(b.name)}</h2>
      <button class="secondary sm" onclick="closeModal()">Close</button>
    </div>
    <div class="notice">
      <b>Bus:</b> ${esc(b.name)} &nbsp;|&nbsp; <b>Route No:</b> ${esc(b.routeNo || b.id)} &nbsp;|&nbsp; <b>Route:</b> ${esc(b.route || '-')}
    </div>
    <h3>Assigned Bus Incharge(s)</h3>
    ${incharges.length ? `
      <table>
        <tr><th>S.No</th><th>Incharge Name</th><th>Bus Username</th><th>Password</th></tr>
        ${incharges.map((u, i) => `<tr>
          <td>${i + 1}</td>
          <td><b>${esc(u.name)}</b></td>
          <td><code>${esc(u.id)}</code></td>
          <td><code>${esc(u.password)}</code></td>
        </tr>`).join('')}
      </table>
    ` : `<p><b>Primary Incharge:</b> ${esc(b.incharge || 'Not Assigned')}</p>`}
    <br>
    <h3>Assigned Driver(s)</h3>
    <p>${drivers.length ? drivers.map(d => esc(d.name)).join(', ') : '<span class="muted">No drivers assigned.</span>'}</p>
    <div class="actions" style="margin-top:14px">
      <button onclick="assignBusInchargeModal('${busId}')">Assign / Add Bus Incharge</button>
    </div>
  `);
}

function assignBusInchargeModal(busId) {
  const b = db.buses.find(x => x.id === busId);
  if (!b) return;
  const incharges = db.users.filter(u => u.busId === busId && u.role === 'incharge');

  openModal(`
    <div class="row">
      <h2>Assign Bus Incharge — ${esc(b.name)}</h2>
      <button class="secondary sm" onclick="closeModal()">Cancel</button>
    </div>
    <p class="muted">Set Bus Incharge Username & Password for <b>${esc(b.name)}</b>.</p>
    <label>Bus Incharge Full Name</label>
    <input id="assignIncName" placeholder="e.g. Suresh K">
    <label>Bus Username</label>
    <input id="assignIncUser" placeholder="e.g. bus110">
    <label>Password</label>
    <input id="assignIncPass" placeholder="Set password">
    <button onclick="saveAssignedIncharge('${busId}')">Save & Assign Incharge</button>
    ${incharges.length ? `
      <hr style="border:0;border-top:1px solid var(--line);margin:18px 0">
      <h3>Currently Assigned Incharges</h3>
      <table>
        <tr><th>Name</th><th>Bus Username</th><th>Action</th></tr>
        ${incharges.map(u => `<tr>
          <td>${esc(u.name)}</td>
          <td><code>${esc(u.id)}</code></td>
          <td><button class="danger sm" onclick="removeInchargeUser('${u.id}','${busId}')">Remove</button></td>
        </tr>`).join('')}
      </table>
    ` : ''}
  `);
}

async function saveAssignedIncharge(busId) {
  const b = db.buses.find(x => x.id === busId);
  const name = document.getElementById('assignIncName').value.trim();
  const uid = document.getElementById('assignIncUser').value.trim().toLowerCase();
  const pw = document.getElementById('assignIncPass').value;

  if (!name || !uid || !pw) return alert('Please fill Incharge Name, Bus Username, and Password.');
  if (db.users.some(u => u.id.toLowerCase() === uid)) return alert('This Bus Username already exists.');

  db.users.push({ id: uid, password: pw, name, role: 'incharge', busId });
  if (b) b.incharge = name;

  applyHeaderBranding();
  await persistDB();
  await syncInchargeCredential(uid, pw, name, busId, b?.name || busId);
  refreshAll(false);
  assignBusInchargeModal(busId);
  alert(`Bus Incharge "${name}" assigned with username "${uid}".`);
}

async function removeInchargeUser(uid, busId) {
  if (!confirm('Remove this Bus Incharge login?')) return;
  db.users = db.users.filter(u => u.id !== uid);
  try {
    await fbDb.collection('inchargeAccounts').doc(uid.toLowerCase()).delete();
  } catch (e) {
    console.error(e);
  }
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  assignBusInchargeModal(busId);
}

async function addBus() {
  const name = document.getElementById('busName').value.trim();
  const routeNo = document.getElementById('busRouteNo').value.trim();
  const route = document.getElementById('busRoute').value.trim();
  const incharge = document.getElementById('inName').value.trim();
  const userId = document.getElementById('inUser').value.trim().toLowerCase();
  const pass = document.getElementById('inPass').value;

  if (!name || !incharge || !userId || !pass) {
    return alert('Please fill Bus Name, Incharge Name, Bus Username, and Password.');
  }
  if (db.users.some(u => u.id.toLowerCase() === userId)) {
    return alert('This Bus Username already exists.');
  }

  const busId = 'BUS_' + (routeNo || name).replace(/[^A-Za-z0-9]/g, '_').toUpperCase() + '_' + Date.now().toString().slice(-3);
  db.buses.push({ id: busId, name, routeNo: routeNo || name, route: route || 'General Route', incharge });
  db.users.push({ id: userId, password: pass, name: incharge, role: 'incharge', busId });

  ['busName', 'busRouteNo', 'busRoute', 'inName', 'inUser', 'inPass'].forEach(id => document.getElementById(id).value = '');
  applyHeaderBranding();
  await persistDB();
  await syncInchargeCredential(userId, pass, incharge, busId, name);
  refreshAll(false);
  showBusSubView('viewAll');
  alert('Bus & Incharge login saved.');
}

async function addDriver() {
  const busId = document.getElementById('driverBus').value;
  const name = document.getElementById('driverName').value.trim();
  if (!busId || !name) return alert('Select a bus and enter Driver Name.');

  db.drivers.push({ id: 'DRV_' + Date.now(), busId, name });
  document.getElementById('driverName').value = '';
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  alert('Driver added to bus.');
}

function renderBuses() {
  const regTotalEl = document.getElementById('regBusTotal');
  if (regTotalEl) regTotalEl.textContent = db.buses.length;
  const wrap = document.getElementById('busTable');
  if (!wrap) return;
  if (!db.buses.length) {
    wrap.innerHTML = '<div class="empty">No buses registered yet.</div>';
    return;
  }

  wrap.innerHTML = `<div class="table-wrap"><table>
    <tr>
      <th>S.No</th>
      <th>Bus Number</th>
      <th>Route No</th>
      <th>Route Name</th>
      <th>Bus Driver Name</th>
      <th>Bus Incharge</th>
      <th>Students</th>
      <th>Actions</th>
    </tr>
    ${db.buses.map((b, idx) => {
      const drvList = db.drivers.filter(d => d.busId === b.id).map(d => esc(d.name)).join(', ') || '-';
      const usr = db.users.find(u => u.busId === b.id);
      const stuCnt = db.students.filter(s => s.busId === b.id).length;
      return `<tr>
        <td>${idx + 1}</td>
        <td><b>${esc(b.name)}</b></td>
        <td><code>${esc(b.routeNo || b.id)}</code></td>
        <td>${esc(b.route || '-')}</td>
        <td>${drvList}</td>
        <td>${esc(b.incharge)} <span class="muted">(${esc(usr?.id || '-')})</span></td>
        <td><b>${stuCnt}</b></td>
        <td>
          <div class="actions">
            <button class="secondary sm" onclick="viewBusStudentsListModal('${b.id}')">View Students</button>
            <button class="secondary sm" onclick="viewBusInchargeModal('${b.id}')">Incharge</button>
            <button class="secondary sm" onclick="editBusModal('${b.id}')">Edit</button>
            <button class="danger sm" onclick="deleteBus('${b.id}')">Delete</button>
          </div>
        </td>
      </tr>`;
    }).join('')}
  </table></div>`;
}

function renderInchargeAuditLogs() {
  const wrap = document.getElementById('inchargeAuditLogTable');
  const logs = db.auditLogs || [];
  const cntEl = document.getElementById('busChangesCount');
  if (cntEl) cntEl.textContent = logs.length;
  if (!wrap) return;

  if (!logs.length) {
    wrap.innerHTML = '<div class="empty">No bus detail or student roster changes logged yet.</div>';
    return;
  }
  wrap.innerHTML = `<div class="table-wrap"><table>
    <tr><th>Timestamp</th><th>User (Incharge)</th><th>Bus</th><th>Action</th><th>Details</th><th>Actions</th></tr>
    ${logs.slice(0, 50).map(l => `<tr>
      <td style="white-space:nowrap"><b>${esc(l.timestamp)}</b></td>
      <td><b>${esc(l.user)}</b> <span class="muted">(${esc(l.username || 'incharge')})</span></td>
      <td><b>${esc(l.busName || l.busId)}</b></td>
      <td><span class="pill locked-pill">${esc(l.action)}</span></td>
      <td>${esc(l.details)}</td>
      <td>
        <div class="actions">
          <button class="secondary sm" onclick="viewAuditChangeModal('${esc(l.id)}')">View</button>
          <button class="secondary sm" onclick="editAuditChangeModal('${esc(l.id)}')">Edit</button>
          <button class="danger sm" onclick="deleteAndRevertAuditChange('${esc(l.id)}')">Delete</button>
        </div>
      </td>
    </tr>`).join('')}
  </table></div>`;
}

function viewAuditChangeModal(logId) {
  const l = (db.auditLogs || []).find(x => x.id === logId);
  if (!l) return;
  const b = db.buses.find(x => x.id === l.busId);
  const drivers = db.drivers.filter(d => d.busId === l.busId).map(d => d.name).join(', ') || 'None';

  openModal(`
    <div class="row">
      <h2>Change Details — ${esc(l.action)}</h2>
      <button class="secondary sm" onclick="closeModal()">Close</button>
    </div>
    <div class="notice">
      <b>Timestamp:</b> ${esc(l.timestamp)} &nbsp;|&nbsp;
      <b>Incharge:</b> ${esc(l.user)} (${esc(l.username || 'incharge')}) &nbsp;|&nbsp;
      <b>Bus:</b> ${esc(l.busName || l.busId)}
    </div>
    <p><b>Recorded Change:</b> ${esc(l.details)}</p>
    <p><b>Current Bus Number:</b> ${esc(b?.name || '-')}</p>
    <p><b>Current Route No & Name:</b> <code>${esc(b?.routeNo || '-')}</code> — ${esc(b?.route || '-')}</p>
    <p><b>Current Incharge Name:</b> ${esc(b?.incharge || '-')}</p>
    <p><b>Current Driver(s):</b> ${esc(drivers)}</p>
    <div class="actions" style="margin-top:16px">
      <button class="secondary" onclick="editAuditChangeModal('${esc(l.id)}')">Edit</button>
      <button class="danger" onclick="deleteAndRevertAuditChange('${esc(l.id)}')">Delete & Revert Change</button>
    </div>
  `);
}

function editAuditChangeModal(logId) {
  const l = (db.auditLogs || []).find(x => x.id === logId);
  if (!l) return;
  const b = db.buses.find(x => x.id === l.busId) || { name: '', routeNo: '', route: '', incharge: '' };
  const drvNames = db.drivers.filter(d => d.busId === l.busId).map(d => d.name).join(', ');

  openModal(`
    <div class="row">
      <h2>Edit Incharge Change — ${esc(l.busName || l.busId)}</h2>
      <button class="secondary sm" onclick="closeModal()">Cancel</button>
    </div>
    <label>Bus Number / Name</label>
    <input id="chgEditBusName" value="${esc(b.name || '')}">
    <label>Route Number</label>
    <input id="chgEditRouteNo" value="${esc(b.routeNo || '')}">
    <label>Route Name</label>
    <input id="chgEditRoute" value="${esc(b.route || '')}">
    <label>Incharge Name</label>
    <input id="chgEditIncharge" value="${esc(b.incharge || '')}">
    <label>Driver Name(s) (Comma separated)</label>
    <input id="chgEditDrivers" value="${esc(drvNames)}">
    <label>Change Summary Note</label>
    <input id="chgEditDetails" value="${esc(l.details || '')}">
    <div class="actions" style="margin-top:14px">
      <button class="success" onclick="saveEditedAuditChange('${esc(l.id)}')">💾 Save Edited Details</button>
    </div>
  `);
}

async function saveEditedAuditChange(logId) {
  const l = (db.auditLogs || []).find(x => x.id === logId);
  if (!l) return;
  const b = db.buses.find(x => x.id === l.busId);
  if (b) {
    b.name = document.getElementById('chgEditBusName').value.trim() || b.name;
    b.routeNo = document.getElementById('chgEditRouteNo').value.trim() || b.routeNo;
    b.route = document.getElementById('chgEditRoute').value.trim();
    b.incharge = document.getElementById('chgEditIncharge').value.trim() || b.incharge;
    l.busName = b.name;

    const usr = db.users.find(u => u.busId === l.busId && u.role === 'incharge');
    if (usr) {
      usr.name = b.incharge;
      await syncInchargeCredential(usr.id, usr.password, usr.name, l.busId, b.name);
    }

    const drvRaw = document.getElementById('chgEditDrivers').value.trim();
    db.drivers = db.drivers.filter(d => d.busId !== l.busId);
    if (drvRaw) {
      drvRaw.split(',').map(x => x.trim()).filter(Boolean).forEach((dName, i) => {
        db.drivers.push({ id: 'DRV_' + Date.now() + '_' + i, busId: l.busId, name: dName });
      });
    }
  }

  l.details = document.getElementById('chgEditDetails').value.trim() || l.details;
  l.editedByAdminAt = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });

  applyHeaderBranding();
  await persistDB();
  closeModal();
  refreshAll(false);
  alert('✅ Change updated and synced to Bus Incharge panel.');
}

async function deleteAndRevertAuditChange(logId) {
  const idx = (db.auditLogs || []).findIndex(x => x.id === logId);
  if (idx === -1) return;
  if (!confirm('Delete this change? It will be removed and rolled back so it will not reappear in the Incharge panel.')) return;

  const entry = db.auditLogs[idx];

  if (entry.rollback) {
    const rb = entry.rollback;
    const busId = entry.busId;

    if (rb.bus) {
      const bIdx = db.buses.findIndex(x => x.id === busId);
      if (bIdx !== -1) db.buses[bIdx] = rb.bus;
      else db.buses.push(rb.bus);

      const usr = db.users.find(u => u.busId === busId && u.role === 'incharge');
      if (usr && rb.inchargeUserName) {
        usr.name = rb.inchargeUserName;
        await syncInchargeCredential(usr.id, usr.password, usr.name, busId, rb.bus.name);
      }
    }

    if (Array.isArray(rb.drivers)) {
      db.drivers = db.drivers.filter(d => d.busId !== busId).concat(rb.drivers);
    }

    if (Array.isArray(rb.students)) {
      db.students = db.students.filter(s => s.busId !== busId).concat(rb.students);
    }
  }

  db.auditLogs.splice(idx, 1);
  applyHeaderBranding();
  await persistDB();
  closeModal();
  refreshAll(false);
  alert('🗑️ Change deleted & reverted to previous state.');
}

function editBusModal(busId) {
  const b = db.buses.find(x => x.id === busId);
  if (!b) return;
  const usr = db.users.find(u => u.busId === busId) || { id: '', password: '' };
  const drivers = db.drivers.filter(d => d.busId === busId);

  openModal(`
    <div class="row">
      <h2>Edit Bus — ${esc(b.name)}</h2>
      <button class="secondary sm" onclick="closeModal()">Cancel</button>
    </div>
    <label>Bus Number / Name</label>
    <input id="editBusName" value="${esc(b.name)}">
    <label>Route Number (Student ID Prefix e.g. 110)</label>
    <input id="editBusRouteNo" value="${esc(b.routeNo || '')}">
    <label>Route Name</label>
    <input id="editBusRoute" value="${esc(b.route || '')}">
    <div class="grid">
      <div>
        <label>Incharge Name</label>
        <input id="editInName" value="${esc(b.incharge)}">
      </div>
      <div>
        <label>Bus Username</label>
        <input id="editInUser" value="${esc(usr.id)}">
      </div>
      <div>
        <label>Password</label>
        <input id="editInPass" value="${esc(usr.password)}">
      </div>
    </div>
    <h3>Edit / Delete Drivers</h3>
    ${drivers.map(d => `
      <div class="row" style="margin-bottom:8px">
        <input style="margin:0;flex:1" data-edit-drv="${d.id}" value="${esc(d.name)}">
        <button class="danger sm" onclick="deleteDriver('${d.id}','${busId}')">Delete</button>
      </div>
    `).join('') || '<p class="muted">No drivers assigned.</p>'}
    <div class="actions" style="margin-top:16px">
      <button onclick="saveBusEdits('${busId}')">Save Changes</button>
    </div>
  `);
}

async function saveBusEdits(busId) {
  const b = db.buses.find(x => x.id === busId);
  if (!b) return;
  b.name = document.getElementById('editBusName').value.trim() || b.name;
  b.routeNo = document.getElementById('editBusRouteNo').value.trim() || b.routeNo;
  b.route = document.getElementById('editBusRoute').value.trim();
  b.incharge = document.getElementById('editInName').value.trim() || b.incharge;

  const newUid = document.getElementById('editInUser').value.trim().toLowerCase();
  const newPass = document.getElementById('editInPass').value;
  let usr = db.users.find(u => u.busId === busId);
  if (usr) {
    const oldUid = usr.id;
    usr.id = newUid || usr.id;
    usr.password = newPass || usr.password;
    usr.name = b.incharge;
    if (oldUid && oldUid !== usr.id) {
      try { await fbDb.collection('inchargeAccounts').doc(oldUid).delete(); } catch (e) {}
    }
    await syncInchargeCredential(usr.id, usr.password, usr.name, busId, b.name);
  }

  document.querySelectorAll('[data-edit-drv]').forEach(inp => {
    const d = db.drivers.find(x => x.id === inp.dataset.editDrv);
    if (d && inp.value.trim()) d.name = inp.value.trim();
  });

  applyHeaderBranding();
  await persistDB();
  closeModal();
  refreshAll(false);
  alert('Bus details updated.');
}

async function deleteDriver(drvId, busId) {
  db.drivers = db.drivers.filter(d => d.id !== drvId);
  applyHeaderBranding();
  await persistDB();
  editBusModal(busId);
  refreshAll(false);
}

async function deleteBus(busId) {
  if (!confirm('Delete this bus along with its drivers, students, and attendance records?')) return;
  const busIncharges = db.users.filter(u => u.busId === busId && u.role === 'incharge');
  for (const u of busIncharges) {
    try { await fbDb.collection('inchargeAccounts').doc(u.id.toLowerCase()).delete(); } catch (e) {}
  }
  db.buses = db.buses.filter(b => b.id !== busId);
  db.users = db.users.filter(u => u.busId !== busId);
  db.drivers = db.drivers.filter(d => d.busId !== busId);
  db.students = db.students.filter(s => s.busId !== busId);
  db.studentAttendance = db.studentAttendance.filter(a => a.busId !== busId);
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
}


