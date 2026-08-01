# Demo Video Script & Guide (5–10 Minutes)

> **Project**: Doctor Queue & Appointment Management System  
> **Target Duration**: 5 to 8 Minutes  
> **Recommended Screen Recording Software**: OBS Studio, Loom, or Windows Game Bar (`Win + Alt + R`)  

---

## 🎬 Video Overview & Outline

| Timestamp | Section | Key Topic & Demonstration |
|---|---|---|
| 00:00 - 01:00 | **1. Introduction** | Problem statement, project objective, tech stack overview |
| 01:00 - 02:30 | **2. System Architecture & MVC** | Explanation of MVC folder layout (`controllers/`, `services/`, `models/`) |
| 02:30 - 04:30 | **3. Live Dashboard Demo** | Booking appointment, real-time WebSocket queue updates, status changes |
| 04:30 - 06:00 | **4. Redis Caching & Queue** | Demonstrating Redis FIFO queue behavior & slot TTL cache HIT / MISS |
| 06:00 - 07:15 | **5. AI Slot Recommender** | Showing AI slot scoring & recommendation rationale tags |
| 07:15 - 08:00 | **6. Automated Testing & Conclusion**| Running `node test_api.js` integration suite & wrap-up |

---

## 📝 Detailed Step-by-Step Script

### Part 1: Introduction (00:00 - 01:00)
* **What to say**:
  > "Hello everyone! Welcome to the demonstration of the Doctor Queue & Appointment Management System. In busy outpatient clinics, balancing pre-scheduled appointments with live patient arrival queues is a complex challenge. Today, I'm presenting a scalable backend architecture that solves this using Node.js, Express in an MVC pattern, Redis for queueing and caching, WebSockets for real-time live updates, and an AI recommendation engine."
* **Screen to show**: Title screen or `README.md` in code editor.

---

### Part 2: System Architecture & Code Structure (01:00 - 02:30)
* **What to say**:
  > "Let's inspect our codebase structure. The application follows strict Model-View-Controller (MVC) design principles:
  > - `src/models/`: Encapsulates our relational database operations for doctors, patients, and appointments.
  > - `src/controllers/`: Contains clean request handlers like `appointmentController.js` and `doctorController.js`.
  > - `src/services/`: Houses core infrastructure services including our Redis Queue & Cache engine, WebSocket event broadcaster, and AI heuristic recommender.
  > - `src/middleware/`: Handles request logging and centralized error handling."
* **Screen to show**: VS Code file tree highlighting `src/` subdirectories.

---

### Part 3: Live Dashboard & Real-Time WebSockets (02:30 - 04:30)
* **What to say**:
  > "Now, let's start our server with `node server.js` and navigate to `http://localhost:3000`. Here we have our live Interactive Doctor Queue Dashboard. Notice how the dashboard connects via WebSockets for instant synchronization.
  > Let's book a new appointment for Patient 'Alice Smith' with Doctor 'Dr. Sarah Jenkins' for slot 10:00-10:30. When I click submit:
  > 1. The appointment is saved in our relational database.
  > 2. The patient is enqueued into Dr. Jenkins' Redis FIFO queue.
  > 3. A WebSocket event immediately updates our queue table in real-time!"
* **Screen to show**: Browser dashboard at `http://localhost:3000`, performing an appointment creation and updating consultation status to `in_consultation` and `completed`.

---

### Part 4: Redis Queue & TTL Caching Demo (04:30 - 06:00)
* **What to say**:
  > "Let's highlight our Redis engine. We use Redis in two ways:
  > First, for **FIFO Patient Queueing** using `RPUSH`, `LRANGE`, and `LREM`. When a doctor completes a consultation, the patient is popped from the queue.
  > Second, for **Slot Availability Caching**. When querying available slots, the first call computes slots from DB and caches them in Redis with a 5-minute TTL. The subsequent request results in a instant `REDIS_CACHE_HIT`. When a new appointment is created, our cache invalidation purges stale entries automatically."
* **Screen to show**: Terminal window or API tester demonstrating `REDIS_CACHE_HIT` response header.

---

### Part 5: AI Smart Slot Recommendation (06:00 - 07:15)
* **What to say**:
  > "Next, let's look at our **AI Slot Recommender**. By calling `/api/doctors/doc-101/recommend-slots`, our heuristic AI engine analyzes doctor schedule density, historical on-time completion rates, schedule continuity, and queue volume. It ranks the top 5 optimal time slots with confidence scores and rationale tags like 'Minimal Predicted Delay' and 'Optimizes Doctor Workflow Continuity'."
* **Screen to show**: Dashboard AI Recommendation card or API response in browser.

---

### Part 6: Automated Testing & Conclusion (07:15 - 08:00)
* **What to say**:
  > "To guarantee software reliability, we have built an automated integration test suite in `test_api.js`. Running `node test_api.js` executes end-to-end tests across all 7 endpoints, verifying database transactions, Redis queue manipulation, TTL caching, and AI scoring.
  > As you can see, all 7 API integration tests pass cleanly! Thank you for watching."
* **Screen to show**: Terminal running `node test_api.js` showing all green checkmarks.
