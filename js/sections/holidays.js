// holidays module: extracted from original admin.js; logic preserved.
async function addHoliday() {
  const date = document.getElementById('holidayDate').value;
  const reason = document.getElementById('holidayReason').value.trim() || 'Campus Holiday';
  if (!date) return alert('Select a holiday date.');
  if (db.holidays.some(h => h.date === date)) return alert('This date is already marked as a holiday.');

  db.holidays.push({ id: 'HOL_' + Date.now(), date, reason });
  db.holidays.sort((a, b) => a.date.localeCompare(b.date));
  document.getElementById('holidayReason').value = '';
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  alert(`Date ${date} marked as Campus Holiday.`);
}

function renderHolidays() {
  const wrap = document.getElementById('holidayTable');
  if (!db.holidays.length) {
    wrap.innerHTML = '<div class="empty">No campus holidays marked yet.</div>';
    return;
  }
  wrap.innerHTML = `<div class="table-wrap"><table>
    <tr><th>S.No</th><th>Date</th><th>Holiday Reason</th><th>Actions</th></tr>
    ${db.holidays.map((h, i) => `<tr>
      <td>${i + 1}</td>
      <td><b>${esc(h.date)}</b></td>
      <td>${esc(h.reason)}</td>
      <td>
        <div class="actions">
          <button class="secondary sm" onclick="editHoliday('${h.id}')">Edit</button>
          <button class="danger sm" onclick="deleteHoliday('${h.id}')">Delete</button>
        </div>
      </td>
    </tr>`).join('')}
  </table></div>`;
}

async function editHoliday(id) {
  const h = db.holidays.find(x => x.id === id);
  if (!h) return;
  const nextReason = prompt('Update Holiday Reason:', h.reason);
  if (nextReason !== null && nextReason.trim()) {
    h.reason = nextReason.trim();
    applyHeaderBranding();
  await persistDB();
    refreshAll(false);
  }
}

async function deleteHoliday(id) {
  if (!confirm('Remove this Campus Holiday?')) return;
  db.holidays = db.holidays.filter(h => h.id !== id);
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
}


