const express = require('express');
const router = express.Router();
const doctorController = require('../controllers/doctorController');
const aiController = require('../controllers/aiController');

// GET /api/doctors -> Get All Doctors
router.get('/', doctorController.getAllDoctors);

// GET /api/doctors/:id/queue -> Get Doctor Queue
router.get('/:id/queue', doctorController.getQueue);

// GET /api/doctors/:id/next-patient -> Get Top Patient in Queue
router.get('/:id/next-patient', doctorController.getNextPatient);

// GET /api/doctors/:id/slots -> Get Available Slots (Cached in Redis)
router.get('/:id/slots', doctorController.getSlots);

// GET /api/doctors/:id/recommend-slots -> AI Smart Slot Recommendation
router.get('/:id/recommend-slots', aiController.recommendSlots);

module.exports = router;
