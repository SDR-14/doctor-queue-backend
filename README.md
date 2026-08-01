# Doctor Queue & Appointment Management System Backend

> A high-performance, real-time, event-driven backend system built using **Node.js**, **Express**, **MVC Architecture**, **Redis Queue & Cache**, **WebSocket Live Sync**, and an **AI Slot Recommender**.

---

## 🌟 Overview

The **Doctor Queue & Appointment Management System** addresses the critical operational challenge of managing clinic patient queues and appointment scheduling. It combines traditional appointment booking with real-time FIFO patient queue management, TTL-backed slot availability caching, live WebSocket event broadcasting, and an AI heuristic recommendation engine to optimize patient wait times and doctor workflow continuity.

---

## 🏗️ Architecture Stack & Tech Highlights

* **Architecture Pattern**: Model-View-Controller (MVC)
* **Framework**: Node.js & Express.js
* **Database Layer**: Relational Database Engine with persistent JSON storage ([src/models/database.js](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/src/models/database.js))
* **Cache & Queue Layer**: Redis In-Memory Service supporting `RPUSH`, `LRANGE`, `LREM`, and TTL Key-Value Caching ([src/services/redisService.js](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/src/services/redisService.js))
* **Real-Time Sync**: WebSockets (`ws`) for live event broadcasting to connected frontend clients ([src/services/websocketService.js](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/src/services/websocketService.js))
* **AI Intelligence**: Heuristic Smart Slot Recommender scoring optimal slots based on historical completion rates, doctor schedule density, queue length, and schedule continuity ([src/services/aiService.js](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/src/services/aiService.js))
* **Logging & Error Handling**: Centralized Express middleware logger and error handler ([src/middleware/](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/src/middleware/))

---

## 📁 Repository Directory Structure

```text
doctor-queue-backend/
├── src/
│   ├── controllers/
│   │   ├── appointmentController.js  # Appointment creation, status updates, cancellation
│   │   ├── doctorController.js       # Queue retrieval, next patient, cached slots
│   │   └── aiController.js           # AI slot recommendation endpoint
│   ├── models/
│   │   └── database.js               # Relational database engine & persistent CRUD
│   ├── routes/
│   │   ├── appointmentRoutes.js      # Express routes for /api/appointments
│   │   └── doctorRoutes.js           # Express routes for /api/doctors
│   ├── services/
│   │   ├── redisService.js           # FIFO Queue & TTL Cache engine
│   │   ├── websocketService.js       # Real-time WebSocket server & event broad-casting
│   │   └── aiService.js              # Heuristic AI slot scoring engine
│   └── middleware/
│       ├── logger.js                 # Structured HTTP request logger
│       └── errorHandler.js           # Centralized global error handling middleware
├── public/                           # Web UI Dashboard (HTML, CSS, JS)
├── database.json                     # Persistent relational database storage
├── server.js                         # Application entry point
├── test_api.js                       # Automated integration test suite (7 APIs)
├── README.md                         # Project overview & running instructions
├── API_DOCUMENTATION.md              # Complete API reference guide
├── SYSTEM_DESIGN.md                  # Comprehensive System Design Document (with Diagrams)
└── DEMO_SCRIPT.md                    # 5-10 minute presentation & demonstration guide
```

---

## 🚀 Quick Start Guide

### Prerequisites
* **Node.js** (v14+ recommended)
* No external Redis or database installation required; everything runs seamlessly out of the box!

### Installation & Execution

1. **Install Dependencies**:
   ```bash
   npm install
   ```

2. **Start the Backend & Web Dashboard**:
   ```bash
   node server.js
   ```
   *(Or `npm start`)*

3. **Access the Web Dashboard**:
   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Run Automated Integration Tests**:
   ```bash
   node test_api.js
   ```
   *(Or `npm test`)*

---

## 🧪 Summary of Implemented APIs

| # | Endpoint | Method | Description | Cache/Queue Behavior |
|---|---|---|---|---|
| 1 | `/api/appointments` | `POST` | Create Appointment | `RPUSH` to Redis queue, invalidates slot cache |
| 2 | `/api/doctors/:id/queue` | `GET` | Get Doctor Queue | `LRANGE` from Redis FIFO queue |
| 3 | `/api/appointments/:id/status` | `PATCH` | Update Consultation Status | `LREM` from Redis queue on complete/cancel |
| 4 | `/api/doctors/:id/next-patient` | `GET` | Get Next Patient | `LINDEX 0` top of queue inspection |
| 5 | `/api/appointments/:id` | `DELETE` | Cancel Appointment | `LREM` from queue & slot cache purge |
| 6 | `/api/doctors/:id/slots` | `GET` | Get Available Slots | Redis TTL Cache HIT (300s TTL) |
| 7 | `/api/doctors/:id/recommend-slots` | `GET` | AI Slot Recommendation | Scores slots based on historical & real-time load |

---

## 📄 Documentation Links

* [API Documentation](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/API_DOCUMENTATION.md)
* [System Design Document](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/SYSTEM_DESIGN.md)
* [Demo Script & Presentation Guide](file:///c:/Users/saaks/.gemini/antigravity-ide/scratch/doctor-queue-backend/DEMO_SCRIPT.md)
