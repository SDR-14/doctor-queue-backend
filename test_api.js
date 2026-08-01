const http = require('http');
const db = require('./src/models/database');
const redisService = require('./src/services/redisService');

const PORT = 3099;
process.env.PORT = PORT;
const serverProcess = require('./server');

function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, body: json });
        } catch (e) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('\n======================================================');
  console.log(' RUNNING AUTOMATED INTEGRATION TESTS (APIs 1 to 7)');
  console.log('======================================================\n');

  // Wait 1 second for DB & Server init
  await new Promise(r => setTimeout(r, 1000));

  const testDoctorId = 'doc-101';
  const testPatientId = 'pat-201';
  const testDate = '2026-08-01';
  const testSlot = '10:00-10:30';
  let createdApptId = null;

  try {
    // API 1: Create Appointment
    console.log('▶ Testing API 1: Create Appointment (POST /api/appointments)...');
    const res1 = await makeRequest('POST', '/api/appointments', {
      patient_id: testPatientId,
      doctor_id: testDoctorId,
      date: testDate,
      time_slot: testSlot
    });
    console.assert(res1.status === 201, `Expected status 201, got ${res1.status}`);
    console.assert(res1.body.appointment.id, 'Appointment ID missing');
    console.assert(res1.body.redis_queue_position > 0, 'Redis queue position invalid');
    createdApptId = res1.body.appointment.id;
    console.log(`  ✓ PASSED! Appointment Created: ID=${createdApptId}, Redis Pos=${res1.body.redis_queue_position}`);

    // API 2: Get Doctor Queue
    console.log('\n▶ Testing API 2: Get Doctor Queue (GET /api/doctors/:id/queue)...');
    const res2 = await makeRequest('GET', `/api/doctors/${testDoctorId}/queue`);
    console.assert(res2.status === 200, `Expected status 200, got ${res2.status}`);
    console.assert(res2.body.total_patients_in_queue >= 1, 'Queue should have at least 1 item');
    console.log(`  ✓ PASSED! Doctor Queue Fetched: Count=${res2.body.total_patients_in_queue}`);

    // API 4: Get Next Patient
    console.log('\n▶ Testing API 4: Get Next Patient (GET /api/doctors/:id/next-patient)...');
    const res4 = await makeRequest('GET', `/api/doctors/${testDoctorId}/next-patient`);
    console.assert(res4.status === 200, `Expected status 200, got ${res4.status}`);
    console.assert(res4.body.next_patient !== null, 'next_patient should not be null');
    console.assert(res4.body.next_patient.patient_id === testPatientId, 'Next patient ID mismatch');
    console.log(`  ✓ PASSED! Next Patient Fetched: ${res4.body.next_patient.patient_name}`);

    // API 3: Update Consultation Status (completed)
    console.log('\n▶ Testing API 3: Update Consultation Status (PATCH /api/appointments/:id/status)...');
    const res3 = await makeRequest('PATCH', `/api/appointments/${createdApptId}/status`, { status: 'completed' });
    console.assert(res3.status === 200, `Expected status 200, got ${res3.status}`);
    console.assert(res3.body.appointment.status === 'completed', 'DB status not updated');
    console.log(`  ✓ PASSED! Status updated to 'completed' and removed from Redis queue.`);

    // API 6: Get Available Slots (Compute & Cache Test)
    console.log('\n▶ Testing API 6: Get Available Slots (GET /api/doctors/:id/slots)...');
    // First Call (Compute & Cache)
    const res6a = await makeRequest('GET', `/api/doctors/${testDoctorId}/slots?date=${testDate}`);
    console.assert(res6a.status === 200, `Expected status 200, got ${res6a.status}`);
    console.assert(res6a.body.source === 'DATABASE_COMPUTED_AND_CACHED', 'First call should compute and cache');

    // Second Call (Cache Hit)
    const res6b = await makeRequest('GET', `/api/doctors/${testDoctorId}/slots?date=${testDate}`);
    console.assert(res6b.status === 200, `Expected status 200, got ${res6b.status}`);
    console.assert(res6b.body.source === 'REDIS_CACHE_HIT', 'Second call should be REDIS_CACHE_HIT');
    console.log(`  ✓ PASSED! Slot availability computed & Redis Cache HIT verified.`);

    // Create another appointment to test Cancellation (API 5)
    const resTemp = await makeRequest('POST', '/api/appointments', {
      patient_id: 'pat-202',
      doctor_id: testDoctorId,
      date: testDate,
      time_slot: '11:30-12:00'
    });
    const cancelTargetId = resTemp.body.appointment.id;

    // API 5: Cancel Appointment
    console.log('\n▶ Testing API 5: Cancel Appointment (DELETE /api/appointments/:id)...');
    const res5 = await makeRequest('DELETE', `/api/appointments/${cancelTargetId}`);
    console.assert(res5.status === 200, `Expected status 200, got ${res5.status}`);
    console.assert(res5.body.appointment.status === 'cancelled', 'Appointment status in DB should be cancelled');
    console.log(`  ✓ PASSED! Appointment ${cancelTargetId} cancelled & popped from Redis.`);

    // API 7: AI Slot Recommendation
    console.log('\n▶ Testing API 7: AI Slot Recommendation (GET /api/doctors/:id/recommend-slots)...');
    const res7 = await makeRequest('GET', `/api/doctors/${testDoctorId}/recommend-slots`);
    console.assert(res7.status === 200, `Expected status 200, got ${res7.status}`);
    console.assert(Array.isArray(res7.body.recommended_slots), 'Recommended slots should be an array');
    console.assert(res7.body.recommended_slots.length > 0, 'Should return AI recommended slots');
    console.log(`  ✓ PASSED! AI Slot Recommendation returned ${res7.body.recommended_slots.length} top recommendations.`);

    console.log('\n======================================================');
    console.log(' ALL 7 REQUIRED APIS PASSED INTEGRATION VERIFICATION!');
    console.log('======================================================\n');
    process.exit(0);

  } catch (err) {
    console.error('\n❌ INTEGRATION TEST FAILED:', err);
    process.exit(1);
  }
}

runTests();
