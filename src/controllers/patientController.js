const db = require('../models/database');

/**
 * Controller for Patient Operations
 */
async function getAllPatients(req, res, next) {
  try {
    const patients = await db.getAllPatients();
    return res.status(200).json(patients);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getAllPatients
};
