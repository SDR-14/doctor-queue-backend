const express = require('express');
const router = express.Router();
const patientController = require('../controllers/patientController');

// GET /api/patients -> Get All Patients
router.get('/', patientController.getAllPatients);

module.exports = router;
