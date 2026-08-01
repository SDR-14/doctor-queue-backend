const db = require('../models/database');
const redisService = require('../services/redisService');
const wsService = require('../services/websocketService');

/**
 * Controller for Appointment Operations
 */

/**
 * API 1: Create Appointment
 * POST /api/appointments
 */
async function createAppointment(req, res, next) {
  try {
    const { patient_id, doctor_id, time_slot } = req.body;
    let date = req.body.date || new Date().toISOString().split('T')[0];

    if (!patient_id || !doctor_id || !time_slot) {
      return res.status(400).json({ error: 'patient_id, doctor_id, and time_slot are required.' });
    }

    const doctor = await db.getDoctorById(doctor_id);
    if (!doctor) {
      return res.status(404).json({ error: `Doctor with ID '${doctor_id}' not found.` });
    }

    const patient = await db.getPatientById(patient_id);
    if (!patient) {
      return res.status(404).json({ error: `Patient with ID '${patient_id}' not found.` });
    }

    const hasConflict = await db.checkSlotConflict(doctor_id, date, time_slot);
    if (hasConflict) {
      return res.status(409).json({ error: `Time slot '${time_slot}' on date '${date}' is already booked for Doctor '${doctor_id}'.` });
    }

    const appointment = await db.createAppointment({ patient_id, doctor_id, date, time_slot });

    const queuePayload = {
      appointment_id: appointment.id,
      patient_id,
      patient_name: patient.name,
      doctor_id,
      date,
      time_slot,
      created_at: appointment.created_at
    };

    const queuePosition = await redisService.pushToQueue(doctor_id, queuePayload);
    await redisService.invalidateCachePattern(`cache:slots:${doctor_id}:${date}`);

    wsService.broadcast('APPOINTMENT_CREATED', { appointment, queue_position: queuePosition });

    return res.status(201).json({
      message: 'Appointment successfully created and patient added to Redis queue.',
      appointment,
      redis_queue_position: queuePosition
    });
  } catch (err) {
    next(err);
  }
}

/**
 * API 3: Update Consultation Status
 * PATCH /api/appointments/:id/status
 */
async function updateStatus(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const validStatuses = ['scheduled', 'in_consultation', 'completed', 'skipped', 'cancelled'];
    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
    }

    const existingAppt = await db.getAppointmentById(id);
    if (!existingAppt) {
      return res.status(404).json({ error: `Appointment with ID '${id}' not found.` });
    }

    const updatedAppt = await db.updateAppointmentStatus(id, status);

    if (['completed', 'skipped', 'cancelled'].includes(status)) {
      await redisService.removeFromQueue(existingAppt.doctor_id, id);
    }

    wsService.broadcast('STATUS_CHANGED', { appointment: updatedAppt });

    return res.status(200).json({
      message: `Appointment status updated to '${status}'.`,
      appointment: updatedAppt
    });
  } catch (err) {
    next(err);
  }
}

/**
 * API 5: Cancel Appointment
 * DELETE /api/appointments/:id
 */
async function cancelAppointment(req, res, next) {
  try {
    const { id } = req.params;

    const existingAppt = await db.getAppointmentById(id);
    if (!existingAppt) {
      return res.status(404).json({ error: `Appointment with ID '${id}' not found.` });
    }

    const cancelledAppt = await db.cancelAppointment(id);
    const removedCount = await redisService.removeFromQueue(existingAppt.doctor_id, id);
    await redisService.invalidateCachePattern(`cache:slots:${existingAppt.doctor_id}:${existingAppt.date}`);

    wsService.broadcast('APPOINTMENT_CANCELLED', { appointment_id: id, doctor_id: existingAppt.doctor_id });

    return res.status(200).json({
      message: `Appointment '${id}' has been cancelled and removed from queue.`,
      appointment: cancelledAppt,
      redis_removed: removedCount > 0
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createAppointment,
  updateStatus,
  cancelAppointment
};
