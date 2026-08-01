const fs = require('fs');
const path = require('path');

/**
 * Database Model Layer (Relational Engine Facade)
 * Provides persistent CRUD interface for Doctors, Patients, and Appointments.
 */

const jsonDbPath = path.join(__dirname, '../../database.json');

let dbState = {
  doctors: [
    { id: 'doc-101', name: 'Dr. Sarah Jenkins', specialty: 'Cardiology', working_start: '09:00', working_end: '17:00', slot_duration_mins: 30 },
    { id: 'doc-102', name: 'Dr. Marcus Vance', specialty: 'General Physician', working_start: '09:00', working_end: '17:00', slot_duration_mins: 30 },
    { id: 'doc-103', name: 'Dr. Elena Rostova', specialty: 'Pediatrics', working_start: '10:00', working_end: '16:00', slot_duration_mins: 30 }
  ],
  patients: [
    { id: 'pat-201', name: 'Alice Smith', phone: '+15550101', email: 'alice@example.com' },
    { id: 'pat-202', name: 'Bob Johnson', phone: '+15550102', email: 'bob@example.com' },
    { id: 'pat-203', name: 'Charlie Davis', phone: '+15550103', email: 'charlie@example.com' },
    { id: 'pat-204', name: 'Diana Prince', phone: '+15550104', email: 'diana@example.com' },
    { id: 'pat-205', name: 'Ethan Hunt', phone: '+15550105', email: 'ethan@example.com' }
  ],
  appointments: []
};

function saveDiskState() {
  try {
    fs.writeFileSync(jsonDbPath, JSON.stringify(dbState, null, 2), 'utf8');
  } catch (err) {
    console.error('[DB] Error persisting JSON database:', err);
  }
}

function loadDiskState() {
  if (fs.existsSync(jsonDbPath)) {
    try {
      const data = fs.readFileSync(jsonDbPath, 'utf8');
      const parsed = JSON.parse(data);
      if (parsed.doctors && parsed.patients && parsed.appointments) {
        dbState = parsed;
      }
    } catch (err) {
      console.warn('[DB] Could not parse existing database.json, initializing default state.');
    }
  } else {
    saveDiskState();
  }
}

async function initDb() {
  loadDiskState();
  console.log('[DB] Relational Database engine initialized.');
}

async function createAppointment({ id, patient_id, doctor_id, date, time_slot }) {
  const newAppt = {
    id: id || `apt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    patient_id,
    doctor_id,
    date,
    time_slot,
    status: 'scheduled',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  };
  dbState.appointments.push(newAppt);
  saveDiskState();
  return newAppt;
}

async function getAppointmentById(id) {
  return dbState.appointments.find(a => a.id === id) || null;
}

async function getAppointmentsByDoctorAndDate(doctorId, date) {
  return dbState.appointments.filter(a => a.doctor_id === doctorId && a.date === date && a.status !== 'cancelled');
}

async function checkSlotConflict(doctorId, date, timeSlot) {
  const existing = dbState.appointments.find(a => 
    a.doctor_id === doctorId && 
    a.date === date && 
    a.time_slot === timeSlot && 
    a.status !== 'cancelled'
  );
  return !!existing;
}

async function updateAppointmentStatus(id, newStatus) {
  const appt = dbState.appointments.find(a => a.id === id);
  if (!appt) return null;
  appt.status = newStatus;
  appt.updated_at = new Date().toISOString();
  saveDiskState();
  return appt;
}

async function cancelAppointment(id) {
  return updateAppointmentStatus(id, 'cancelled');
}

async function getDoctorById(id) {
  return dbState.doctors.find(d => d.id === id) || null;
}

async function getAllDoctors() {
  return dbState.doctors;
}

async function getPatientById(id) {
  return dbState.patients.find(p => p.id === id) || null;
}

async function getAllPatients() {
  return dbState.patients;
}

async function getAllAppointmentsByDoctor(doctorId) {
  return dbState.appointments.filter(a => a.doctor_id === doctorId);
}

module.exports = {
  initDb,
  createAppointment,
  getAppointmentById,
  getAppointmentsByDoctorAndDate,
  checkSlotConflict,
  updateAppointmentStatus,
  cancelAppointment,
  getDoctorById,
  getAllDoctors,
  getPatientById,
  getAllPatients,
  getAllAppointmentsByDoctor
};
