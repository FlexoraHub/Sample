// adminControls module: extracted from original admin.js; logic preserved.
function applyHeaderBranding() {
  const logoUrl = String(db.headerLogoUrl || db.adminProfile?.headerLogoUrl || 'kitlogo.png').trim() || 'kitlogo.png';
  const imgEl = document.getElementById('headerLogoImg');
  const emoEl = document.getElementById('brandEmoji');
  if (!imgEl || !emoEl) return;
  imgEl.style.display = 'block';
  emoEl.style.display = 'none';
  if (imgEl.getAttribute('src') !== logoUrl) {
    imgEl.src = logoUrl;
  }
}

async function clearAllInchargeHistory() {
  if (!(db.auditLogs || []).length) return alert('History is already empty.');
  if (!confirm('Clear ALL Incharge modification history? This cannot be undone.')) return;
  db.auditLogs = [];
  applyHeaderBranding();
  await persistDB();
  refreshAll(false);
  alert('🗑️ All Incharge change history cleared.');
}

function renderAdminControlsTab() {
  const prof = db.adminProfile || {};
  const nameEl = document.getElementById('ctrlAdminName');
  const desigEl = document.getElementById('ctrlAdminDesignation');
  const emailEl = document.getElementById('ctrlAdminEmail');
  const unlockDateEl = document.getElementById('unlockDate');
  const unlockBusEl = document.getElementById('unlockBus');

  if (nameEl && document.activeElement !== nameEl) {
    nameEl.value = prof.name || session.name || 'Admin / Manager';
  }
  if (desigEl && document.activeElement !== desigEl) {
    desigEl.value = prof.designation || 'Bus Transport Manager';
  }
  const logoInp = document.getElementById('ctrlHeaderLogoUrl');
  if (logoInp && document.activeElement !== logoInp) {
    logoInp.value = db.headerLogoUrl || prof.headerLogoUrl || '';
  }
  if (emailEl && document.activeElement !== emailEl) {
    emailEl.value = prof.email || session.email || auth.currentUser?.email || '';
  }
  if (unlockDateEl && !unlockDateEl.value) {
    unlockDateEl.value = document.getElementById('dailyFromDate')?.value || todayStr();
  }
  if (unlockBusEl) {
    const prev = unlockBusEl.value;
    unlockBusEl.innerHTML = '<option value="all">All Buses (Unlock All at Once)</option>' +
      db.buses.map(b => `<option value="${esc(b.id)}">${esc(b.name)} (${esc(b.routeNo || b.id)})</option>`).join('');
    if ([...unlockBusEl.options].some(o => o.value === prev)) unlockBusEl.value = prev;
  }
}

async function saveAdminProfileControls() {
  const name = document.getElementById('ctrlAdminName').value.trim();
  const designation = document.getElementById('ctrlAdminDesignation').value.trim();
  const email = document.getElementById('ctrlAdminEmail').value.trim();
  const newPass = document.getElementById('ctrlAdminPassword').value;
  const confirmPass = document.getElementById('ctrlAdminConfirmPassword').value;
  const fbEl = document.getElementById('adminCtrlFeedback');

  if (!name || !email) {
    return alert('Please enter Admin Name and Email ID (Username).');
  }

  if (newPass || confirmPass) {
    if (newPass.length < 6) {
      return alert('Password must be at least 6 characters.');
    }
    if (newPass !== confirmPass) {
      return alert('New Password and Confirm Password do not match.');
    }
  }

  const headerLogoUrl = (document.getElementById('ctrlHeaderLogoUrl')?.value || '').trim();
  db.headerLogoUrl = headerLogoUrl;
  const prevProf = db.adminProfile || {};
  db.adminProfile = {
    headerLogoUrl,
    name,
    designation: designation || 'Bus Transport Manager',
    email,
    password: newPass ? newPass : (prevProf.password || ''),
    updatedAt: new Date().toISOString()
  };

  session.name = name;
  session.designation = db.adminProfile.designation;
  session.email = email;
  sessionStorage.setItem('busSession', JSON.stringify(session));
  document.getElementById('who').textContent = `${name} • ${db.adminProfile.designation}`;

  const adminUserObj = (db.users || []).find(u => u.role === 'admin');
  if (adminUserObj) {
    adminUserObj.name = name;
    adminUserObj.email = email;
    if (newPass) adminUserObj.password = newPass;
  }

  const currUser = auth.currentUser;
  if (currUser) {
    try {
      await fbDb.collection('users').doc(currUser.uid).set({
        role: 'admin',
        name,
        designation: db.adminProfile.designation,
        email
      }, { merge: true });
    } catch (e) {
      console.warn('Firestore /users update warning:', e);
    }

    if (email && email !== currUser.email) {
      try {
        await currUser.updateEmail(email);
      } catch (e) {
        console.warn('Auth updateEmail note:', e.message);
      }
    }

    if (newPass) {
      try {
        await currUser.updatePassword(newPass);
      } catch (e) {
        console.warn('Auth updatePassword note:', e.message);
      }
    }
  }

  applyHeaderBranding();
  await persistDB();
  document.getElementById('ctrlAdminPassword').value = '';
  document.getElementById('ctrlAdminConfirmPassword').value = '';
  if (fbEl) {
    fbEl.textContent = `✅ Admin profile & credentials saved (${name} • ${db.adminProfile.designation} • ${email}).`;
  }
  alert('Admin details & credentials updated successfully!');
}

function loadAttendanceWindowFields() {
  const cfg = db.attendanceWindowConfig || {};
  const enEl = document.getElementById('attWindowEnforce');
  if (!enEl) return;
  if (document.activeElement !== enEl) enEl.value = String(Boolean(cfg.enforceWindow));
  if (document.activeElement !== document.getElementById('fnStartTime') && cfg.fnStart) document.getElementById('fnStartTime').value = cfg.fnStart;
  if (document.activeElement !== document.getElementById('fnEndTime') && cfg.fnEnd) document.getElementById('fnEndTime').value = cfg.fnEnd;
  if (document.activeElement !== document.getElementById('anStartTime') && cfg.anStart) document.getElementById('anStartTime').value = cfg.anStart;
  if (document.activeElement !== document.getElementById('anEndTime') && cfg.anEnd) document.getElementById('anEndTime').value = cfg.anEnd;
}

async function saveAttendanceWindowConfig() {
  db.attendanceWindowConfig = {
    enforceWindow: document.getElementById('attWindowEnforce').value === 'true',
    fnStart: document.getElementById('fnStartTime').value || '07:00',
    fnEnd: document.getElementById('fnEndTime').value || '10:30',
    anStart: document.getElementById('anStartTime').value || '14:00',
    anEnd: document.getElementById('anEndTime').value || '18:30',
    updatedAt: new Date().toISOString()
  };
  applyHeaderBranding();
  await persistDB();
  alert('✅ Attendance marking time window saved & synced with Bus Incharge panels!');
}

async function unlockAttendanceSubmission() {
  const date = document.getElementById('unlockDate')?.value;
  const busId = document.getElementById('unlockBus')?.value || 'all';
  const period = document.getElementById('unlockPeriod')?.value || 'ALL';
  if (!date) return alert('Select Date to unlock.');

  const beforeLen = (db.lockedSubmissions || []).length;
  db.lockedSubmissions = (db.lockedSubmissions || []).filter(x => {
    if (x.date !== date) return true;
    const busMatches = (busId === 'all' || x.busId === busId);
    const periodMatches = (period === 'ALL' || (x.period || 'FN') === period);
    return !(busMatches && periodMatches);
  });

  const unlockedCount = beforeLen - db.lockedSubmissions.length;
  if (!unlockedCount) {
    return alert(`No locked attendance found for ${date} (${busId === 'all' ? 'All Buses' : busId}, ${period}).`);
  }

  applyHeaderBranding();
  await persistDB();
  alert(`🔓 Unlocked ${unlockedCount} attendance record(s) for ${date} (${busId === 'all' ? 'All Buses' : 'Selected Bus'}).`);
}

async function unlockAllBusesForDate() {
  const date = document.getElementById('unlockDate')?.value;
  if (!date) return alert('Select Date first.');
  if (!confirm(`Unlock ALL buses attendance (FN & AN) on ${date}?`)) return;

  const beforeLen = (db.lockedSubmissions || []).length;
  db.lockedSubmissions = (db.lockedSubmissions || []).filter(x => x.date !== date);
  const unlockedCount = beforeLen - db.lockedSubmissions.length;

  if (!unlockedCount) {
    return alert(`No locked attendance records found across any bus on ${date}.`);
  }

  applyHeaderBranding();
  await persistDB();
  alert(`🔓 Unlocked all ${unlockedCount} locked bus attendance records for ${date}!`);
}

function exportFullSystemBackupJSON() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `KIT_Transports_Backup_${todayStr()}.json`;
  a.click();
}



