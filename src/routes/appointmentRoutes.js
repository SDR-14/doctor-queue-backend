const express = require('express');
const router = express.Router();
const appointmentController = require('../controllers/appointmentController');

// POST /api/appointments -> Create Appointment
router.post('/', appointmentController.createAppointment);

// PATCH /api/appointments/:id/status -> Update Status
router.patch('/:id/status', appointmentController.updateStatus);

// DELETE /api/appointments/:id -> Cancel Appointment
router.delete('/:id', appointmentController.cancelAppointment);

module.exports = router;
