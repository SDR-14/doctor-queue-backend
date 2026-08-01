const express = require('express');
const http = require('http');
const path = require('path');
const cors = require('cors');

const db = require('./src/models/database');
const redisService = require('./src/services/redisService');
const wsService = require('./src/services/websocketService');
const logger = require('./src/middleware/logger');
const errorHandler = require('./src/middleware/errorHandler');

const appointmentRoutes = require('./src/routes/appointmentRoutes');
const doctorRoutes = require('./src/routes/doctorRoutes');
const patientRoutes = require('./src/routes/patientRoutes');

const app = express();
const server = http.createServer(app);

// Initialize WebSocket Service
wsService.init(server);

// Middleware
app.use(cors());
app.use(express.json());
app.use(logger);
app.use(express.static(path.join(__dirname, 'public')));

// Mount API Routes (MVC Architecture)
app.use('/api/appointments', appointmentRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/patients', patientRoutes);

// Helper Demo Seeder Endpoint (POST /api/seed-demo)
app.post('/api/seed-demo', async (req, res, next) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const demoAppts = [
      { patient_id: 'pat-201', doctor_id: 'doc-101', date: today, time_slot: '09:00-09:30' },
      { patient_id: 'pat-202', doctor_id: 'doc-101', date: today, time_slot: '09:30-10:00' },
      { patient_id: 'pat-203', doctor_id: 'doc-101', date: today, time_slot: '10:00-10:30' }
    ];

    const created = [];
    for (const item of demoAppts) {
      const conflict = await db.checkSlotConflict(item.doctor_id, item.date, item.time_slot);
      if (!conflict) {
        const appt = await db.createAppointment(item);
        const patient = await db.getPatientById(item.patient_id);
        const queuePayload = {
          appointment_id: appt.id,
          patient_id: item.patient_id,
          patient_name: patient ? patient.name : 'Unknown',
          doctor_id: item.doctor_id,
          date: item.date,
          time_slot: item.time_slot,
          created_at: appt.created_at
        };
        await redisService.pushToQueue(item.doctor_id, queuePayload);
        created.push(appt);
      }
    }

    await redisService.invalidateCachePattern(`cache:slots:doc-101:${today}`);
    wsService.broadcast('QUEUE_UPDATED', { doctor_id: 'doc-101' });

    return res.status(200).json({
      message: `Demo queue seeded with ${created.length} patient appointments.`,
      seeded_appointments: created
    });
  } catch (err) {
    next(err);
  }
});

// Centralized Error Handling Middleware
app.use(errorHandler);

// Rebuild Redis queue from DB on startup (Redis is in-memory; DB is persistent)
async function rebuildRedisQueues() {
  const doctors = await db.getAllDoctors();
  let totalRebuilt = 0;
  for (const doctor of doctors) {
    const allAppts = await db.getAllAppointmentsByDoctor(doctor.id);
    const activeAppts = allAppts
      .filter(a => a.status === 'scheduled' || a.status === 'in_consultation')
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    for (const appt of activeAppts) {
      const patient = await db.getPatientById(appt.patient_id);
      const queuePayload = {
        appointment_id: appt.id,
        patient_id: appt.patient_id,
        patient_name: patient ? patient.name : 'Unknown',
        doctor_id: appt.doctor_id,
        date: appt.date,
        time_slot: appt.time_slot,
        created_at: appt.created_at
      };
      await redisService.pushToQueue(appt.doctor_id, queuePayload);
      totalRebuilt++;
    }
  }
  if (totalRebuilt > 0) {
    console.log(`[Redis] Queue rebuilt from DB: ${totalRebuilt} active appointment(s) restored.`);
  } else {
    console.log('[Redis] No active appointments to restore. Queue starts fresh.');
  }
}

// Database Initialization & Startup
const PORT = process.env.PORT || 3000;

db.initDb().then(async () => {
  await rebuildRedisQueues();
  server.listen(PORT, () => {
    console.log(`\n====================================================`);
    console.log(` Doctor Queue Management Backend running on port ${PORT}`);
    console.log(` Dashboard URL: http://localhost:${PORT}`);
    console.log(` Architecture: Model-View-Controller (MVC)`);
    console.log(` Real-Time WebSocket & Redis Queue Active`);
    console.log(`====================================================\n`);
  });
}).catch(err => {
  console.error('[SERVER CRITICAL] Failed to initialize database:', err);
});

module.exports = server;
