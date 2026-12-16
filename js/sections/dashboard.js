// dashboard module: extracted from original admin.js; logic preserved.
function renderDashboard() {
  const date = document.getElementById('dashDate').value || todayStr();
  const hol = isHoliday(date);

  let stuPresent = 0, stuAbsent = 0;
  if (!hol) {
    db.students.forEach(s => {
      const rec = db.studentAttendance.find(a => a.studentId === s.id && a.date === date);
      if (rec?.status === 'Present') stuPresent++;
      else if (rec?.status === 'Absent') stuAbsent++;
    });
  }

  document.getElementById('busCount').textContent = db.buses.length;
  document.getElementById('totalStudentDash').textContent = db.students.length;
  document.getElementById('todayPresent').textContent = hol ? 'HOLIDAY' : stuPresent;
  document.getElementById('todayAbsent').textContent = hol ? 'HOLIDAY' : stuAbsent;
  document.getElementById('todayLabel').textContent = `Date: ${date}`;

  const wrap = document.getElementById('dashBusDirectoryTable');
  if (!db.buses.length) {
    wrap.innerHTML = '<div class="empty">No buses registered yet. Go to "Manage Buses" to add a bus and Bus Incharge.</div>';
    return;
  }

  wrap.innerHTML = `<div class="table-wrap"><table>
    <tr>
      <th>S.No</th>
      <th>Bus Number</th>
      <th>Route Number</th>
      <th>Route Name</th>
      <th>Assigned Bus Incharge</th>
      <th>Students</th>
      <th>Actions</th>
    </tr>
    ${db.buses.map((b, idx) => {
      const stuCount = db.students.filter(s => s.busId === b.id).length;
      const incharges = db.users.filter(u => u.busId === b.id && u.role === 'incharge');
      const inchargeDisplay = incharges.length
        ? incharges.map(u => `<b>${esc(u.name)}</b> <span class="muted">(${esc(u.id)})</span>`).join('<br>')
        : `<b>${esc(b.incharge || 'Unassigned')}</b>`;

      return `<tr>
        <td>${idx + 1}</td>
        <td><b>${esc(b.name)}</b></td>
        <td><code>${esc(b.routeNo || b.id)}</code></td>
        <td>${esc(b.route || '-')}</td>
        <td>${inchargeDisplay}</td>
        <td><span class="pill present">${stuCount} Students</span></td>
        <td>
          <div class="actions">
            <button class="sm" onclick="viewBusStudentsListModal('${b.id}')">📋 View Students Name List</button>
            <button class="secondary sm" onclick="viewBusInchargeModal('${b.id}')">👤 View Bus Incharge</button>
            <button class="secondary sm" onclick="assignBusInchargeModal('${b.id}')">🔑 Assign Bus Incharge</button>
          </div>
        </td>
      </tr>`;
    }).join('')}
  </table></div>`;
}


