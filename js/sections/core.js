// core module: extracted from original admin.js; logic preserved.
const firebaseConfig = {
  apiKey: "AIzaSyBxvGVZDgglgNsK0-03Vsck3eQXaOGnoD0",
  authDomain: "kit-transports.firebaseapp.com",
  projectId: "kit-transports",
  storageBucket: "kit-transports.firebasestorage.app",
  messagingSenderId: "123230959157",
  appId: "1:123230959157:web:4437b84c3f28cbf9c2a37c"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const fbDb = firebase.firestore();

const DEFAULT_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbxZFdKxpRzVUGfDL3EoIxA6lvTB83L0IsKast7HIPtUXHKA_PP5nlA0cRMGBtuCypsj/exec";

const rawSession = sessionStorage.getItem('busSession');
if (!rawSession) {
  window.location.href = 'index.html';
}
const session = JSON.parse(rawSession || '{"role":"admin","name":"Admin / Manager"}');
if (session.role !== 'admin') {
  window.location.href = 'index.html';
}
document.getElementById('who').textContent = `${session.name} • Admin`;

function logout() {
  sessionStorage.removeItem('busSession');
  if (auth.currentUser) auth.signOut();
  window.location.href = 'index.html';
}

const STORAGE_KEY = 'kitTransportsDB_v1';
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const monthStr = () => todayStr().slice(0, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

let currentActiveTab = sessionStorage.getItem('adminActiveTab') || 'dashboard';
let currentBusSubView = 'manage';

let db = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null') || {
  buses: [],
  drivers: [],
  students: [],
  users: [],
  driverAttendance: [],
  studentAttendance: [],
  lockedSubmissions: [],
  holidays: [],
  autoReportConfig: {},
  monthlyAutoConfig: {},
  auditLogs: [],
  attendanceWindowConfig: { enforceWindow: false, fnStart: '07:00', fnEnd: '10:30', anStart: '14:00', anEnd: '18:30' }
};

function getBusNumberToken(busObj, fallbackBusId) {
  const b = busObj || (db.buses || []).find(x => x.id === fallbackBusId) || {};
  const routeDigits = String(b.routeNo || '').match(/\d+/);
  if (routeDigits) return routeDigits[0];
  const nameDigits = String(b.name || '').match(/\d+/);
  if (nameDigits) return nameDigits[0];
  const idDigits = String(b.id || fallbackBusId || '').match(/\d+/);
  if (idDigits) return idDigits[0];
  return String(b.id || fallbackBusId || '100').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

function getNextStudentSequence(busId) {
  const busObj = (db.buses || []).find(x => x.id === busId);
  const token = getBusNumberToken(busObj, busId);
  const prefix = `BUS_${token}_`;
  let maxSeq = 0;
  (db.students || []).filter(s => s.busId === busId).forEach(s => {
    const m = String(s.id || '').match(/_(\d+)$/);
    if (m) {
      const val = parseInt(m[1], 10);
      if (val > maxSeq) maxSeq = val;
    }
  });
  return { prefix, nextSeq: maxSeq + 1 };
}

function formatStudentSeriesId(prefix, seqNum) {
  return `${prefix}${String(seqNum).padStart(3, '0')}`;
}

function generateNextStudentId(busId) {
  const { prefix, nextSeq } = getNextStudentSequence(busId);
  let seq = nextSeq;
  let candidate = formatStudentSeriesId(prefix, seq);
  while ((db.students || []).some(s => s.id === candidate)) {
    seq++;
    candidate = formatStudentSeriesId(prefix, seq);
  }
  return candidate;
}

function normalizeHeaderKey(k) {
  return String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function mapExcelRowToStudent(row) {
  const mapped = {};
  Object.keys(row || {}).forEach(origKey => {
    const nk = normalizeHeaderKey(origKey);
    const val = String(row[origKey] ?? '').trim();
    if (!val) return;
    if (!mapped.name && (nk.includes('studentname') || nk === 'name' || nk.includes('fullname'))) {
      mapped.name = val;
    } else if (!mapped.year && (nk.includes('year') || nk.includes('class') || nk.includes('sem'))) {
      mapped.year = val;
    } else if (!mapped.stop && (nk.includes('boarding') || nk.includes('stop') || nk.includes('stage') || nk.includes('place') || nk.includes('pickup'))) {
      mapped.stop = val;
    } else if (!mapped.email && (nk.includes('email') || nk.includes('mail'))) {
      mapped.email = val;
    } else if (!mapped.mobile && (nk.includes('mobile') || nk.includes('phone') || nk.includes('contact') || nk.includes('whatsapp'))) {
      mapped.mobile = val;
    }
  });

  const vals = Object.values(row || {}).map(v => String(v ?? '').trim()).filter(Boolean);
  if (!mapped.name && vals[0]) mapped.name = vals[0];
  if (!mapped.year && vals[1]) mapped.year = vals[1];
  if (!mapped.stop && vals[2]) mapped.stop = vals[2];
  if (!mapped.email && !mapped.mobile && vals[3]) {
    if (vals[3].includes('@')) mapped.email = vals[3];
    else mapped.mobile = vals[3];
  }

  return {
    name: mapped.name || '',
    year: mapped.year || '-',
    stop: mapped.stop || 'Unspecified Stop',
    contact: mapped.email || mapped.mobile || '-'
  };
}

async function persistDB() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  try {
    await Promise.race([
      fbDb.collection('system').doc('transportData').set(db),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Firestore timeout')), 6000))
    ]);
  } catch (e) {
    console.error('Firestore sync error:', e);
  }
}

async function syncInchargeCredential(username, password, name, busId, busName) {
  const cleanUser = String(username || '').trim().toLowerCase();
  if (!cleanUser) return;
  try {
    await fbDb.collection('inchargeAccounts').doc(cleanUser).set({
      username: cleanUser,
      password,
      name,
      role: 'incharge',
      busId,
      busName: busName || busId
    });
  } catch (e) {
    console.error('Incharge account sync error:', e);
  }
}

window.addEventListener('storage', e => {
  if (e.key === STORAGE_KEY && e.newValue) {
    db = JSON.parse(e.newValue);
    refreshAll(false);
  }
});

async function syncLatestFromCloud() {
  try {
    const snap = await fbDb.collection('system').doc('transportData').get();
    if (snap.exists) {
      db = snap.data();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    }
    refreshAll(false);
    alert('Synced latest records from Cloud Firestore.');
  } catch (e) {
    alert('Unable to sync from Firestore.');
  }
}

async function initData() {
  const t = todayStr();
  document.getElementById('dashDate').value = t;
  document.getElementById('dailyFromDate').value = t;
  document.getElementById('dailyToDate').value = t;
  document.getElementById('monthPick').value = monthStr();
  document.getElementById('holidayDate').value = t;

  showTab(currentActiveTab, false);
  refreshAll(false);

  try {
    const snap = await fbDb.collection('system').doc('transportData').get();
    if (snap.exists) {
      db = snap.data();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
      refreshAll(false);
    }
    fbDb.collection('system').doc('transportData').onSnapshot(docSnap => {
      if (docSnap.exists) {
        db = docSnap.data();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
        refreshAll(false);
      }
    });
  } catch (e) {
    console.error('Firestore listener error:', e);
  }
}

function isHoliday(date) {
  return (db.holidays || []).find(h => h.date === date) || null;
}


function toggleSidebar(forceState = null) {
  const sb = document.getElementById('adminSidebar');
  const bd = document.getElementById('sideBackdrop');
  if (!sb) return;
  const nextOpen = typeof forceState === 'boolean' ? forceState : !sb.classList.contains('open');
  sb.classList.toggle('open', nextOpen);
  if (bd) bd.classList.toggle('hidden', !nextOpen);
}

function showTab(name, shouldRender = true) {
  if (!document.getElementById('tab-' + name)) name = 'dashboard';
  currentActiveTab = name;
  sessionStorage.setItem('adminActiveTab', name);
  document.querySelectorAll('.tab-panel').forEach(x => x.classList.add('hidden'));
  document.getElementById('tab-' + name).classList.remove('hidden');
  document.querySelectorAll('.side-item').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  if (shouldRender) {
    if (name === 'dashboard') renderDashboard();
    if (name === 'buses') showBusSubView(currentBusSubView);
    if (name === 'studentsReport') renderStudentsReport();
    if (name === 'daily') renderDaily();
    if (name === 'monthly') renderMonthly();
    if (name === 'holidays') renderHolidays();
    if (name === 'adminControls') renderAdminControlsTab();
  }
}

function showBusSubView(viewName) {
  currentBusSubView = viewName;
  ['manage', 'viewAll', 'changes'].forEach(v => {
    const panel = document.getElementById('busSubView-' + v);
    const btn = document.getElementById('busSubBtn-' + v);
    if (panel) panel.classList.toggle('hidden', v !== viewName);
    if (btn) btn.classList.toggle('active', v === viewName);
  });
  if (viewName === 'viewAll') renderBuses();
  if (viewName === 'changes') renderInchargeAuditLogs();
}

function refreshAll(resetTab = false) {
  if (resetTab) showTab('dashboard', false);
  const hol = isHoliday(todayStr());
  const alertEl = document.getElementById('todayHolidayAlert');
  if (hol) {
    alertEl.classList.remove('hidden');
    alertEl.innerHTML = `🏖️ <b>Campus Holiday Today (${esc(hol.date)}):</b> ${esc(hol.reason)} — Attendance marking is disabled today.`;
  } else {
    alertEl.classList.add('hidden');
  }

  ['driverBus', 'studentBus'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = db.buses.map(b => `<option value="${b.id}">${esc(b.name)} (${esc(b.routeNo || b.id)})</option>`).join('');
    if ([...el.options].some(o => o.value === prev)) el.value = prev;
  });

  ['dailyBus', 'monthlyBus', 'stuReportBusFilter', 'autoReportScope', 'autoMonthlyScope'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    const firstOpt = id === 'dailyBus'
      ? '<option value="all">All Buses</option>'
      : id === 'monthlyBus'
        ? '<option value="all">All Buses – Percentage Summary</option>'
        : (id === 'autoReportScope' || id === 'autoMonthlyScope')
          ? '<option value="all">All Buses (Consolidated Summary)</option>'
          : '<option value="all">All Buses (Section-Wise List)</option>';
    el.innerHTML = firstOpt + db.buses.map(b => `<option value="${b.id}">${esc(b.name)} — ${esc(b.route || '')}</option>`).join('');
    if ([...el.options].some(o => o.value === prev)) el.value = prev;
  });

  const regTotalEl = document.getElementById('regBusTotal');
  if (regTotalEl) regTotalEl.textContent = db.buses.length;
  const busChgEl = document.getElementById('busChangesCount');
  if (busChgEl) busChgEl.textContent = (db.auditLogs || []).length;

  loadAutoReportFields();
  loadMonthlyAutoFields();
  loadAttendanceWindowFields();
  applyHeaderBranding();
  previewNextAdminStuId();

  if (currentActiveTab === 'dashboard') renderDashboard();
  else if (currentActiveTab === 'buses') {
    renderBuses();
    renderInchargeAuditLogs();
  }
  else if (currentActiveTab === 'studentsReport') renderStudentsReport();
  else if (currentActiveTab === 'daily') renderDaily();
  else if (currentActiveTab === 'monthly') renderMonthly();
  else if (currentActiveTab === 'holidays') renderHolidays();
  else if (currentActiveTab === 'adminControls') renderAdminControlsTab();
}


function openModal(html) {
  document.getElementById('modalContent').innerHTML = html;
  document.getElementById('modalBackdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modalBackdrop').classList.add('hidden');
}


