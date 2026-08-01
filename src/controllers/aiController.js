const aiService = require('../services/aiService');

/**
 * Controller for AI Operations
 */

/**
 * API 7: AI Slot Recommendation
 * GET /api/doctors/:id/recommend-slots
 */
async function recommendSlots(req, res, next) {
  try {
    const { id } = req.params;
    const result = await aiService.recommendSlots(id);
    return res.status(200).json(result);
  } catch (err) {
    if (err.message.includes('not found')) {
      return res.status(404).json({ error: err.message });
    }
    next(err);
  }
}

module.exports = {
  recommendSlots
};
