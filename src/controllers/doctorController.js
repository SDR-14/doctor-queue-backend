const db = require('../models/database');
const redisService = require('../services/redisService');

/**
 * Controller for Doctor & Queue Operations
 */

/**
 * API 2: Get Doctor Queue
 * GET /api/doctors/:id/queue
 */
async function getQueue(req, res, next) {
  try {
    const { id } = req.params;

    const doctor = await db.getDoctorById(id);
    if (!doctor) {
      return res.status(404).json({ error: `Doctor with ID '${id}' not found.` });
    }

    const queueList = await redisService.getQueue(id);

    const detailedQueue = await Promise.all(queueList.map(async (item, index) => {
      const appt = await db.getAppointmentById(item.appointment_id);
      const patient = await db.getPatientById(item.patient_id);
      return {
        queue_position: index + 1,
        appointment_id: item.appointment_id,
        patient_id: item.patient_id,
        patient_name: patient ? patient.name : 'Unknown',
        patient_phone: patient ? patient.phone : 'N/A',
        time_slot: item.time_slot,
        date: item.date,
        status: appt ? appt.status : 'scheduled'
      };
    }));

    return res.status(200).json({
      doctor_id: id,
      doctor_name: doctor.name,
      specialty: doctor.specialty,
      total_patients_in_queue: detailedQueue.length,
      queue: detailedQueue
    });
  } catch (err) {
    next(err);
  }
}

/**
 * API 4: Get Next Patient in Queue
 * GET /api/doctors/:id/next-patient
 */
async function getNextPatient(req, res, next) {
  try {
    const { id } = req.params;

    const doctor = await db.getDoctorById(id);
    if (!doctor) {
      return res.status(404).json({ error: `Doctor with ID '${id}' not found.` });
    }

    const nextItem = await redisService.getNextInQueue(id);
    if (!nextItem) {
      return res.status(200).json({
        doctor_id: id,
        doctor_name: doctor.name,
        has_next_patient: false,
        message: 'No patients currently in queue.',
        next_patient: null
      });
    }

    const patient = await db.getPatientById(nextItem.patient_id);
    const appt = await db.getAppointmentById(nextItem.appointment_id);

    return res.status(200).json({
      doctor_id: id,
      doctor_name: doctor.name,
      has_next_patient: true,
      next_patient: {
        appointment_id: nextItem.appointment_id,
        patient_id: nextItem.patient_id,
        patient_name: patient ? patient.name : 'Unknown',
        patient_phone: patient ? patient.phone : 'N/A',
        patient_email: patient ? patient.email : 'N/A',
        time_slot: nextItem.time_slot,
        date: nextItem.date,
        status: appt ? appt.status : 'scheduled'
      }
    });
  } catch (err) {
    next(err);
  }
}

/**
 * API 6: Get Available Slots (with Redis Caching & TTL)
 * GET /api/doctors/:id/slots?date=YYYY-MM-DD
 */
async function getSlots(req, res, next) {
  try {
    const { id } = req.params;
    const date = req.query.date || new Date().toISOString().split('T')[0];

    const doctor = await db.getDoctorById(id);
    if (!doctor) {
      return res.status(404).json({ error: `Doctor with ID '${id}' not found.` });
    }

    const cacheKey = `cache:slots:${id}:${date}`;
    const cachedSlots = await redisService.getCache(cacheKey);

    if (cachedSlots) {
      return res.status(200).json({
        doctor_id: id,
        doctor_name: doctor.name,
        date,
        cached: true,
        source: 'REDIS_CACHE_HIT',
        available_slots: cachedSlots
      });
    }

    const [startHour, startMin] = doctor.working_start.split(':').map(Number);
    const [endHour, endMin] = doctor.working_end.split(':').map(Number);
    const slotDuration = doctor.slot_duration_mins || 30;

    const totalWorkingMins = (endHour * 60 + endMin) - (startHour * 60 + startMin);
    const totalSlotsCount = Math.floor(totalWorkingMins / slotDuration);

    const allSlots = [];
    for (let i = 0; i < totalSlotsCount; i++) {
      const minsFromStart = (startHour * 60 + startMin) + (i * slotDuration);
      const h = Math.floor(minsFromStart / 60).toString().padStart(2, '0');
      const m = (minsFromStart % 60).toString().padStart(2, '0');
      const endMins = minsFromStart + slotDuration;
      const eh = Math.floor(endMins / 60).toString().padStart(2, '0');
      const em = (endMins % 60).toString().padStart(2, '0');
      allSlots.push(`${h}:${m}-${eh}:${em}`);
    }

    const bookedAppts = await db.getAppointmentsByDoctorAndDate(id, date);
    const bookedSlotsSet = new Set(bookedAppts.map(a => a.time_slot));

    const availableSlots = allSlots.filter(s => !bookedSlotsSet.has(s));

    await redisService.setCache(cacheKey, availableSlots, 300);

    return res.status(200).json({
      doctor_id: id,
      doctor_name: doctor.name,
      date,
      cached: false,
      source: 'DATABASE_COMPUTED_AND_CACHED',
      available_slots: availableSlots
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Helper Endpoint: Get All Doctors
 * GET /api/doctors
 */
async function getAllDoctors(req, res, next) {
  try {
    const doctors = await db.getAllDoctors();
    return res.status(200).json(doctors);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getQueue,
  getNextPatient,
  getSlots,
  getAllDoctors
};
