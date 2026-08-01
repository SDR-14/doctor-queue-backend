/**
 * MediQueue AI Frontend Application Logic
 * Manages doctor selection, live Redis queue rendering, AI recommendations,
 * appointment booking, WebSocket real-time updates, and API testing.
 */

let doctors = [];
let patients = [];
let selectedDoctorId = null;
let currentConsultationAppt = null;
let ws = null;

document.addEventListener('DOMContentLoaded', async () => {
  initWebSocket();

  // Set default booking date to today FIRST before loading slots
  const todayStr = new Date().toISOString().split('T')[0];
  document.getElementById('bookingDate').value = todayStr;

  await loadDoctors();
  await loadPatients();

  // Event Listeners
  document.getElementById('doctorSelect').addEventListener('change', onDoctorChange);
  document.getElementById('bookingDate').addEventListener('change', loadAvailableSlots);
  document.getElementById('bookingForm').addEventListener('submit', handleBookingSubmit);
  document.getElementById('getNextPatientBtn').addEventListener('click', handleGetNextPatient);
  document.getElementById('completeConsultationBtn').addEventListener('click', handleCompleteConsultation);
  document.getElementById('seedDemoBtn').addEventListener('click', handleSeedDemo);
  document.getElementById('refreshAiBtn').addEventListener('click', loadAiRecommendations);
});

// -------------------------------------------------------------
// WEBSOCKET REAL-TIME CONNECTION
// -------------------------------------------------------------
function initWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}`;
  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    document.getElementById('wsStatusText').innerText = 'WebSocket Connected';
  };

  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    console.log('[WebSocket Event Received]:', data);
    
    // Refresh queue & slots if event belongs to current doctor
    if (selectedDoctorId && (data.payload.doctor_id === selectedDoctorId || !data.payload.doctor_id)) {
      refreshDoctorQueue();
      loadAvailableSlots();
      loadAiRecommendations();
    }
  };

  ws.onclose = () => {
    document.getElementById('wsStatusText').innerText = 'Reconnecting...';
    setTimeout(initWebSocket, 3000);
  };
}

// -------------------------------------------------------------
// INITIAL LOADERS
// -------------------------------------------------------------
async function loadDoctors() {
  const res = await fetch('/api/doctors');
  doctors = await res.json();
  
  const select = document.getElementById('doctorSelect');
  select.innerHTML = doctors.map(d => `<option value="${d.id}">${d.name} (${d.specialty})</option>`).join('');

  if (doctors.length > 0) {
    selectedDoctorId = doctors[0].id;
    updateDoctorMeta();
    refreshDoctorQueue();
    loadAvailableSlots();
    loadAiRecommendations();
  }
}

async function loadPatients() {
  const res = await fetch('/api/patients');
  patients = await res.json();
  
  const select = document.getElementById('patientSelect');
  select.innerHTML = patients.map(p => `<option value="${p.id}">${p.name} (${p.phone})</option>`).join('');
}

function updateDoctorMeta() {
  const doctor = doctors.find(d => d.id === selectedDoctorId);
  if (!doctor) return;

  document.getElementById('doctorMeta').innerHTML = `
    <span class="badge badge-accent">Hours: ${doctor.working_start} - ${doctor.working_end}</span>
    <span class="badge badge-accent">Slot: ${doctor.slot_duration_mins} mins</span>
  `;
}

function onDoctorChange(e) {
  selectedDoctorId = e.target.value;
  currentConsultationAppt = null;
  renderActiveConsultation(null);
  updateDoctorMeta();
  refreshDoctorQueue();
  loadAvailableSlots();
  loadAiRecommendations();
}

// -------------------------------------------------------------
// REDIS QUEUE VISUALIZER
// -------------------------------------------------------------
async function refreshDoctorQueue() {
  if (!selectedDoctorId) return;

  const res = await fetch(`/api/doctors/${selectedDoctorId}/queue`);
  const data = await res.json();

  const queueList = document.getElementById('queueList');
  const badge = document.getElementById('queueCountBadge');
  badge.innerText = `${data.total_patients_in_queue} Patients`;

  if (!data.queue || data.queue.length === 0) {
    queueList.innerHTML = `<div class="empty-state">Queue is empty for this doctor in Redis.</div>`;
    return;
  }

  queueList.innerHTML = data.queue.map(item => `
    <div class="queue-item">
      <div style="display:flex; align-items:center; gap:12px;">
        <div class="queue-pos">${item.queue_position}</div>
        <div class="queue-info">
          <h4>${item.patient_name}</h4>
          <p>Slot: ${item.time_slot} | Date: ${item.date}</p>
        </div>
      </div>
      <div class="queue-actions">
        <button class="btn-cancel" onclick="cancelAppointment('${item.appointment_id}')">Cancel</button>
      </div>
    </div>
  `).join('');
}

// -------------------------------------------------------------
// GET NEXT PATIENT & CONSULTATION CONTROL
// -------------------------------------------------------------
async function handleGetNextPatient() {
  if (!selectedDoctorId) return;

  const res = await fetch(`/api/doctors/${selectedDoctorId}/next-patient`);
  const data = await res.json();
  logTerminalResponse('GET /api/doctors/:id/next-patient', data);

  if (data.next_patient) {
    currentConsultationAppt = data.next_patient;
    // Update status to 'in_consultation'
    await fetch(`/api/appointments/${data.next_patient.appointment_id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'in_consultation' })
    });
    renderActiveConsultation(data.next_patient);
    refreshDoctorQueue();
  } else {
    alert('Queue is empty — book an appointment first or click Seed Demo Queue!');
  }
}

function renderActiveConsultation(patient) {
  const box = document.getElementById('activeConsultationCard');
  const completeBtn = document.getElementById('completeConsultationBtn');

  if (!patient) {
    box.className = 'active-consultation-box empty';
    box.innerHTML = `<div class="empty-state">No patient currently in consultation.</div>`;
    completeBtn.disabled = true;
    return;
  }

  box.className = 'active-consultation-box';
  box.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <div>
        <span class="badge badge-accent" style="background:rgba(16,185,129,0.2); color:#10b981;">IN CONSULTATION</span>
        <h3 style="margin-top:8px; font-size:16px;">${patient.patient_name}</h3>
        <p style="font-size:12px; color:var(--text-muted);">Appointment ID: ${patient.appointment_id} | Slot: ${patient.time_slot}</p>
      </div>
      <div style="font-size:24px;">🩺</div>
    </div>
  `;
  completeBtn.disabled = false;
}

async function handleCompleteConsultation() {
  if (!currentConsultationAppt) return;

  const apptId = currentConsultationAppt.appointment_id;
  const res = await fetch(`/api/appointments/${apptId}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'completed' })
  });

  const data = await res.json();
  logTerminalResponse(`PATCH /api/appointments/${apptId}/status (COMPLETED)`, data);

  currentConsultationAppt = null;
  renderActiveConsultation(null);
  refreshDoctorQueue();
}

async function cancelAppointment(appointmentId) {
  if (!confirm(`Cancel appointment ${appointmentId}?`)) return;

  const res = await fetch(`/api/appointments/${appointmentId}`, { method: 'DELETE' });
  const data = await res.json();
  logTerminalResponse(`DELETE /api/appointments/${appointmentId}`, data);
  refreshDoctorQueue();
  loadAvailableSlots();
}

// -------------------------------------------------------------
// SLOTS & BOOKING
// -------------------------------------------------------------
async function loadAvailableSlots() {
  if (!selectedDoctorId) return;

  const date = document.getElementById('bookingDate').value;
  if (!date) return;

  const res = await fetch(`/api/doctors/${selectedDoctorId}/slots?date=${date}`);
  const data = await res.json();

  const slotSelect = document.getElementById('slotSelect');
  const cacheTag = document.getElementById('cacheStatusTag');

  if (data.source === 'REDIS_CACHE_HIT') {
    cacheTag.innerText = 'Redis Cache: HIT ✓ (TTL 300s)';
    cacheTag.className = 'cache-tag cache-hit';
  } else {
    cacheTag.innerText = 'Redis Cache: MISS (Fresh Computed)';
    cacheTag.className = 'cache-tag';
  }

  if (!data.available_slots || data.available_slots.length === 0) {
    slotSelect.innerHTML = `<option value="">No available slots for ${date}</option>`;
    return;
  }

  slotSelect.innerHTML = data.available_slots.map(s => `<option value="${s}">${s}</option>`).join('');
}

async function handleBookingSubmit(e) {
  e.preventDefault();
  const patient_id = document.getElementById('patientSelect').value;
  const date = document.getElementById('bookingDate').value;
  const time_slot = document.getElementById('slotSelect').value;

  if (!time_slot) {
    alert('Please select a valid time slot!');
    return;
  }

  const res = await fetch('/api/appointments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ patient_id, doctor_id: selectedDoctorId, date, time_slot })
  });

  const data = await res.json();
  logTerminalResponse('POST /api/appointments (Create & Enqueue)', data);

  if (res.ok) {
    refreshDoctorQueue();
    loadAvailableSlots();
    loadAiRecommendations();
  } else {
    alert(data.error || 'Failed to book appointment.');
  }
}

// -------------------------------------------------------------
// AI SLOT RECOMMENDATIONS
// -------------------------------------------------------------
async function loadAiRecommendations() {
  if (!selectedDoctorId) return;

  const res = await fetch(`/api/doctors/${selectedDoctorId}/recommend-slots`);
  const data = await res.json();

  const container = document.getElementById('aiRecommendationsList');
  if (!data.recommended_slots || data.recommended_slots.length === 0) {
    container.innerHTML = `<div class="empty-state">No AI slot recommendations available.</div>`;
    return;
  }

  container.innerHTML = data.recommended_slots.map(rec => `
    <div class="ai-slot-card">
      <div>
        <div style="font-weight:700; font-size:15px; color:#f3f4f6;">⏰ ${rec.time_slot}</div>
        <div class="ai-tags">
          ${rec.rationale.map(r => `<span class="ai-tag">${r}</span>`).join('')}
        </div>
      </div>
      <div style="text-align:right;">
        <div class="ai-score">${rec.confidence}</div>
        <div style="font-size:11px; color:var(--text-muted);">Wait: ~${rec.predicted_wait_mins}m</div>
      </div>
    </div>
  `).join('');
}

// -------------------------------------------------------------
// SEED DEMO DATA
// -------------------------------------------------------------
async function handleSeedDemo() {
  const res = await fetch('/api/seed-demo', { method: 'POST' });
  const data = await res.json();
  logTerminalResponse('POST /api/seed-demo', data);
  refreshDoctorQueue();
  loadAvailableSlots();
  loadAiRecommendations();
}

// -------------------------------------------------------------
// API TEST WORKBENCH LOG TERMINAL
// -------------------------------------------------------------
function logTerminalResponse(endpointName, data) {
  const consoleEl = document.getElementById('apiConsole');
  const timestamp = new Date().toLocaleTimeString();
  const formattedJson = JSON.stringify(data, null, 2);
  consoleEl.innerText = `[${timestamp}] ${endpointName}\n${formattedJson}\n\n` + consoleEl.innerText;
}

// Global quick API caller for the workbench buttons
async function testApi(action) {
  const docId = selectedDoctorId || 'doc-101';
  const today = new Date().toISOString().split('T')[0];

  switch (action) {
    case 'CREATE_APPOINTMENT': {
      const res = await fetch('/api/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ patient_id: 'pat-204', doctor_id: docId, date: today, time_slot: '11:00-11:30' })
      });
      const data = await res.json();
      logTerminalResponse('API 1: Create Appointment', data);
      break;
    }
    case 'GET_QUEUE': {
      const res = await fetch(`/api/doctors/${docId}/queue`);
      const data = await res.json();
      logTerminalResponse('API 2: Get Doctor Queue', data);
      break;
    }
    case 'UPDATE_STATUS': {
      // Find queue top item or first appointment
      const qRes = await fetch(`/api/doctors/${docId}/queue`);
      const qData = await qRes.json();
      if (qData.queue && qData.queue.length > 0) {
        const apptId = qData.queue[0].appointment_id;
        const res = await fetch(`/api/appointments/${apptId}/status`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'completed' })
        });
        const data = await res.json();
        logTerminalResponse('API 3: Update Consultation Status (Completed)', data);
      } else {
        logTerminalResponse('API 3: Update Status', { error: 'No active appointments in queue to update status.' });
      }
      break;
    }
    case 'GET_NEXT': {
      const res = await fetch(`/api/doctors/${docId}/next-patient`);
      const data = await res.json();
      logTerminalResponse('API 4: Get Next Patient', data);
      break;
    }
    case 'CANCEL_APPOINTMENT': {
      const qRes = await fetch(`/api/doctors/${docId}/queue`);
      const qData = await qRes.json();
      if (qData.queue && qData.queue.length > 0) {
        const apptId = qData.queue[0].appointment_id;
        const res = await fetch(`/api/appointments/${apptId}`, { method: 'DELETE' });
        const data = await res.json();
        logTerminalResponse('API 5: Cancel Appointment', data);
      } else {
        logTerminalResponse('API 5: Cancel Appointment', { error: 'No active appointment in queue to cancel.' });
      }
      break;
    }
    case 'GET_SLOTS': {
      const res = await fetch(`/api/doctors/${docId}/slots?date=${today}`);
      const data = await res.json();
      logTerminalResponse('API 6: Get Available Slots', data);
      break;
    }
    case 'AI_RECOMMEND': {
      const res = await fetch(`/api/doctors/${docId}/recommend-slots`);
      const data = await res.json();
      logTerminalResponse('API 7: AI Slot Recommendation', data);
      break;
    }
  }
}
