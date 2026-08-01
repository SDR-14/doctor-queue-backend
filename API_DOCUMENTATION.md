# API Documentation - Doctor Queue & Appointment Management System

This document outlines the RESTful API endpoints, request/response formats, headers, status codes, and example payloads for the Doctor Queue & Appointment Management System.

---

## Base URL
```text
http://localhost:3000/api
```

---

## Endpoints Summary

1. `POST /api/appointments` – Create Appointment & Enqueue Patient
2. `GET /api/doctors/:id/queue` – Fetch Doctor FIFO Queue
3. `PATCH /api/appointments/:id/status` – Update Consultation Status
4. `GET /api/doctors/:id/next-patient` – Fetch Next Patient in Queue
5. `DELETE /api/appointments/:id` – Cancel Appointment & Dequeue
6. `GET /api/doctors/:id/slots` – Fetch Available Slots (Redis TTL Caching)
7. `GET /api/doctors/:id/recommend-slots` – AI Smart Slot Recommendation

---

### 1. Create Appointment
* **Method**: `POST`
* **Path**: `/api/appointments`
* **Headers**: `Content-Type: application/json`
* **Request Body**:
```json
{
  "patient_id": "pat-201",
  "doctor_id": "doc-101",
  "date": "2026-08-01",
  "time_slot": "10:00-10:30"
}
```
* **Success Response (201 Created)**:
```json
{
  "message": "Appointment successfully created and patient added to Redis queue.",
  "appointment": {
    "id": "apt-1785490209721-838",
    "patient_id": "pat-201",
    "doctor_id": "doc-101",
    "date": "2026-08-01",
    "time_slot": "10:00-10:30",
    "status": "scheduled",
    "created_at": "2026-07-31T09:30:09.721Z",
    "updated_at": "2026-07-31T09:30:09.721Z"
  },
  "redis_queue_position": 1
}
```
* **Error Responses**:
  * `400 Bad Request`: Missing mandatory parameters.
  * `404 Not Found`: Doctor or Patient ID invalid.
  * `409 Conflict`: Time slot already booked.

---

### 2. Get Doctor Queue
* **Method**: `GET`
* **Path**: `/api/doctors/:id/queue`
* **Success Response (200 OK)**:
```json
{
  "doctor_id": "doc-101",
  "doctor_name": "Dr. Sarah Jenkins",
  "specialty": "Cardiology",
  "total_patients_in_queue": 1,
  "queue": [
    {
      "queue_position": 1,
      "appointment_id": "apt-1785490209721-838",
      "patient_id": "pat-201",
      "patient_name": "Alice Smith",
      "patient_phone": "+15550101",
      "time_slot": "10:00-10:30",
      "date": "2026-08-01",
      "status": "scheduled"
    }
  ]
}
```

---

### 3. Update Consultation Status
* **Method**: `PATCH`
* **Path**: `/api/appointments/:id/status`
* **Headers**: `Content-Type: application/json`
* **Request Body**:
```json
{
  "status": "completed"
}
```
*Allowed Statuses*: `scheduled`, `in_consultation`, `completed`, `skipped`, `cancelled`
* **Success Response (200 OK)**:
```json
{
  "message": "Appointment status updated to 'completed'.",
  "appointment": {
    "id": "apt-1785490209721-838",
    "patient_id": "pat-201",
    "doctor_id": "doc-101",
    "date": "2026-08-01",
    "time_slot": "10:00-10:30",
    "status": "completed",
    "created_at": "2026-07-31T09:30:09.721Z",
    "updated_at": "2026-07-31T09:30:09.725Z"
  }
}
```

---

### 4. Get Next Patient in Queue
* **Method**: `GET`
* **Path**: `/api/doctors/:id/next-patient`
* **Success Response (200 OK)**:
```json
{
  "doctor_id": "doc-101",
  "doctor_name": "Dr. Sarah Jenkins",
  "next_patient": {
    "appointment_id": "apt-1785490209721-838",
    "patient_id": "pat-201",
    "patient_name": "Alice Smith",
    "patient_phone": "+15550101",
    "patient_email": "alice@example.com",
    "time_slot": "10:00-10:30",
    "date": "2026-08-01",
    "status": "scheduled"
  }
}
```

---

### 5. Cancel Appointment
* **Method**: `DELETE`
* **Path**: `/api/appointments/:id`
* **Success Response (200 OK)**:
```json
{
  "message": "Appointment 'apt-1785490209751-14' has been cancelled and removed from queue.",
  "appointment": {
    "id": "apt-1785490209751-14",
    "patient_id": "pat-202",
    "doctor_id": "doc-101",
    "date": "2026-08-01",
    "time_slot": "11:30-12:00",
    "status": "cancelled"
  },
  "redis_removed": true
}
```

---

### 6. Get Available Slots (With Redis Caching)
* **Method**: `GET`
* **Path**: `/api/doctors/:id/slots?date=YYYY-MM-DD`
* **Success Response (200 OK - Cache Miss)**:
```json
{
  "doctor_id": "doc-101",
  "doctor_name": "Dr. Sarah Jenkins",
  "date": "2026-08-01",
  "source": "DATABASE_COMPUTED_AND_CACHED",
  "available_slots": [
    "09:00-09:30",
    "09:30-10:00",
    "10:30-11:00",
    "11:00-11:30",
    "11:30-12:00"
  ]
}
```
* **Success Response (200 OK - Cache Hit)**:
```json
{
  "doctor_id": "doc-101",
  "doctor_name": "Dr. Sarah Jenkins",
  "date": "2026-08-01",
  "source": "REDIS_CACHE_HIT",
  "available_slots": [ ... ]
}
```

---

### 7. AI Slot Recommendation
* **Method**: `GET`
* **Path**: `/api/doctors/:id/recommend-slots`
* **Success Response (200 OK)**:
```json
{
  "doctor_id": "doc-101",
  "doctor_name": "Dr. Sarah Jenkins",
  "specialty": "Cardiology",
  "target_date": "2026-07-31",
  "total_historical_appointments": 12,
  "active_queue_length": 0,
  "recommended_slots": [
    {
      "time_slot": "09:30-10:00",
      "date": "2026-07-31",
      "ai_score": 90,
      "predicted_wait_mins": 0,
      "rationale": [
        "Minimal Predicted Delay",
        "Low Current Queue Volume"
      ],
      "confidence": "90%"
    }
  ]
}
```
