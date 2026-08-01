const db = require('../models/database');
const redisService = require('./redisService');

/**
 * AI Recommendation Service
 * Analyzes historical booking patterns, doctor schedule density, queue length,
 * and slot continuity to calculate optimal time slot recommendations.
 */

async function recommendSlots(doctorId) {
  const doctor = await db.getDoctorById(doctorId);
  if (!doctor) {
    throw new Error(`Doctor with ID '${doctorId}' not found.`);
  }

  const todayStr = new Date().toISOString().split('T')[0];
  const allDoctorAppts = await db.getAllAppointmentsByDoctor(doctorId);
  const currentQueue = await redisService.getQueue(doctorId);

  // 1. Generate standard daily time slots for doctor
  const [startHour, startMin] = doctor.working_start.split(':').map(Number);
  const [endHour, endMin] = doctor.working_end.split(':').map(Number);
  const slotDuration = doctor.slot_duration_mins || 30;

  const totalWorkingMins = (endHour * 60 + endMin) - (startHour * 60 + startMin);
  const totalSlotsCount = Math.floor(totalWorkingMins / slotDuration);

  const dailySlots = [];
  for (let i = 0; i < totalSlotsCount; i++) {
    const minsFromStart = (startHour * 60 + startMin) + (i * slotDuration);
    const h = Math.floor(minsFromStart / 60).toString().padStart(2, '0');
    const m = (minsFromStart % 60).toString().padStart(2, '0');
    const endMins = minsFromStart + slotDuration;
    const eh = Math.floor(endMins / 60).toString().padStart(2, '0');
    const em = (endMins % 60).toString().padStart(2, '0');
    dailySlots.push(`${h}:${m}-${eh}:${em}`);
  }

  // 2. Analyze historical slot occupancy & completion rates
  const slotStats = {};
  dailySlots.forEach(slot => {
    slotStats[slot] = { totalBooked: 0, completed: 0, cancelled: 0 };
  });

  allDoctorAppts.forEach(appt => {
    if (slotStats[appt.time_slot]) {
      slotStats[appt.time_slot].totalBooked++;
      if (appt.status === 'completed') slotStats[appt.time_slot].completed++;
      if (appt.status === 'cancelled') slotStats[appt.time_slot].cancelled++;
    }
  });

  // 3. Find today's booked slots to filter out unavailable ones
  const todayAppts = await db.getAppointmentsByDoctorAndDate(doctorId, todayStr);
  const bookedToday = new Set(todayAppts.map(a => a.time_slot));

  // 4. Score each available slot using heuristic AI algorithm
  const recommendations = [];

  dailySlots.forEach((slot, index) => {
    const isBookedToday = bookedToday.has(slot);
    if (isBookedToday) return;

    const stats = slotStats[slot] || { totalBooked: 0, completed: 0, cancelled: 0 };
    
    let baseScore = 75;
    const rationaleTags = [];

    // Factor A: Historical completion reliability
    if (stats.totalBooked > 0) {
      const completionRate = stats.completed / stats.totalBooked;
      if (completionRate >= 0.8) {
        baseScore += 15;
        rationaleTags.push('High Historical On-Time Rate');
      }
    } else {
      baseScore += 5;
    }

    // Factor B: Time of day optimization (Morning 09:30-11:30 typically optimal for reduced delay)
    const startHourNum = parseInt(slot.split(':')[0], 10);
    if (startHourNum >= 9 && startHourNum <= 11) {
      baseScore += 10;
      rationaleTags.push('Minimal Predicted Delay');
    } else if (startHourNum >= 14 && startHourNum <= 16) {
      baseScore += 5;
      rationaleTags.push('Optimal Afternoon Pace');
    }

    // Factor C: Adjacent slot continuity (minimize schedule gaps for doctor)
    const prevSlot = dailySlots[index - 1];
    const nextSlot = dailySlots[index + 1];
    const hasPrevBooked = prevSlot && bookedToday.has(prevSlot);
    const hasNextBooked = nextSlot && bookedToday.has(nextSlot);

    if (hasPrevBooked || hasNextBooked) {
      baseScore += 8;
      rationaleTags.push('Optimizes Doctor Workflow Continuity');
    }

    // Factor D: Queue load balancing adjustment
    const queueLength = currentQueue.length;
    let estimatedWaitMinutes = queueLength * 15;
    if (queueLength < 3) {
      rationaleTags.push('Low Current Queue Volume');
    }

    const score = Math.min(99, Math.max(50, baseScore));

    recommendations.push({
      time_slot: slot,
      date: todayStr,
      ai_score: score,
      predicted_wait_mins: estimatedWaitMinutes,
      rationale: rationaleTags.length > 0 ? rationaleTags : ['Standard Available Slot'],
      confidence: `${Math.round(score)}%`
    });
  });

  recommendations.sort((a, b) => b.ai_score - a.ai_score);

  return {
    doctor_id: doctorId,
    doctor_name: doctor.name,
    specialty: doctor.specialty,
    target_date: todayStr,
    total_historical_appointments: allDoctorAppts.length,
    active_queue_length: currentQueue.length,
    recommended_slots: recommendations.slice(0, 5)
  };
}

module.exports = { recommendSlots };
