# System Design Document: Doctor Queue & Appointment Management System

> **Author**: Backend Engineering Team  
> **Architecture Pattern**: Model-View-Controller (MVC)  
> **Tech Stack**: Node.js, Express, Redis Queue/Cache, WebSockets, Heuristic AI Engine  
> **Document Version**: 1.0.0  

---

## 1. System Overview & Problem Statement

Healthcare clinics and outpatient departments face significant challenges in balancing pre-booked appointments with walk-in patient flow. Static appointment schedules fail when delays accumulate, creating bottlenecked waiting rooms and unpredictable doctor workloads.

This system delivers a **real-time, event-driven backend** that unifies:
1. **Appointment Scheduling** with slot conflict prevention.
2. **First-In-First-Out (FIFO) Patient Queuing** using **Redis Data Structures**.
3. **High-Performance Slot Availability Caching** with TTL expiration & pattern invalidation.
4. **Real-Time WebSocket Event Broadcasting** for live hospital waiting room displays.
5. **AI-Assisted Smart Slot Recommendation Engine** for predicting optimal times.

---

## 2. High-Level Architecture Diagram

The system adheres strictly to the **Model-View-Controller (MVC)** architectural pattern, enforcing separation of concerns across route definitions, request controllers, data/domain services, and model persistence.

```mermaid
flowchart TD
    subgraph Clients["Clients & Presentation Layer"]
        UI["Web Dashboard / Mobile App"]
        WSClient["WebSocket Live Subscriber"]
    end

    subgraph Server["Express Application Server (MVC)"]
        Router["Express Router (/api)"]
        Logger["Logger & Error Middleware"]
        
        subgraph Controllers["Controller Layer"]
            ApptCtrl["AppointmentController"]
            DocCtrl["DoctorController"]
            AICtrl["AIController"]
        end
        
        subgraph Services["Service & Domain Layer"]
            RedisSvc["Redis Service (Queue & Cache)"]
            WSSvc["WebSocket Service (Event Broadcaster)"]
            AISvc["AI Recommender Engine"]
        end

        subgraph Models["Model Layer"]
            DBModel["Relational DB Engine Facade"]
        end
    end

    subgraph DataStore["Persistence & Memory Layer"]
        DB[(database.json / Relational Storage)]
        Redis[(Redis Memory Engine: Lists & KV Store)]
    end

    UI -->|HTTP REST Requests| Router
    Router --> Logger
    Logger --> Controllers
    ApptCtrl --> DBModel
    ApptCtrl --> RedisSvc
    ApptCtrl --> WSSvc
    DocCtrl --> RedisSvc
    DocCtrl --> DBModel
    AICtrl --> AISvc
    AISvc --> DBModel
    AISvc --> RedisSvc

    DBModel --> DB
    RedisSvc --> Redis
    WSSvc -->|WS Broadcast Events| WSClient
```

---

## 3. Relational Database Schema & Data Models

The system maintains a relational model linking **Doctors**, **Patients**, and **Appointments**.

```mermaid
erDiagram
    DOCTORS ||--o{ APPOINTMENTS : "conducts"
    PATIENTS ||--o{ APPOINTMENTS : "books"

    DOCTORS {
        string id PK "doc-101"
        string name "Dr. Sarah Jenkins"
        string specialty "Cardiology"
        string working_start "09:00"
        string working_end "17:00"
        int slot_duration_mins "30"
    }

    PATIENTS {
        string id PK "pat-201"
        string name "Alice Smith"
        string phone "+15550101"
        string email "alice@example.com"
    }

    APPOINTMENTS {
        string id PK "apt-1785490209721-838"
        string patient_id FK "pat-201"
        string doctor_id FK "doc-101"
        string date "2026-08-01"
        string time_slot "10:00-10:30"
        enum status "'scheduled' | 'in_consultation' | 'completed' | 'skipped' | 'cancelled'"
        datetime created_at
        datetime updated_at
    }
```

---

## 4. Redis Usage & Concurrency Control Strategy

Redis serves two fundamental purposes in this backend architecture:

### 4.1. FIFO Doctor Patient Queue (`RPUSH`, `LRANGE`, `LREM`)
* **Key Format**: `queue:doctor:{doctorId}` (e.g., `queue:doctor:doc-101`)
* **Data Structure**: Redis List
* **Enqueue Operation (`RPUSH`)**: On appointment creation, patient metadata is pushed to the tail of the list.
* **Dequeue Operation (`LREM`)**: When consultation is marked `completed`, `skipped`, or `cancelled`, the specific appointment payload is removed from the queue.
* **Queue Inspection (`LRANGE`, `LINDEX 0`)**: Fetching the queue returns ordered patients; fetching the top item retrieves the next patient in line.

### 4.2. Slot Availability Caching with TTL (`SET EX`, `GET`, `DEL`)
* **Key Format**: `cache:slots:{doctorId}:{date}` (e.g., `cache:slots:doc-101:2026-08-01`)
* **Expiration (TTL)**: 300 seconds (5 minutes).
* **Read Strategy**: When `GET /api/doctors/:id/slots` is called:
  1. System checks Redis cache (`GET cache:slots:doc-101:2026-08-01`).
  2. If found, returns `source: REDIS_CACHE_HIT` (sub-millisecond latency).
  3. If missing, computes available slots from DB, stores result in Redis with 300s TTL, and returns `source: DATABASE_COMPUTED_AND_CACHED`.
* **Invalidation Strategy**: Whenever an appointment is created or cancelled for a doctor on a specific date, `redisService.invalidateCachePattern()` instantly purges the stale cache entry, guaranteeing zero dirty reads.

```mermaid
sequenceDiagram
    autonumber
    participant Client
    participant Controller as DoctorController
    participant Redis as Redis Cache Service
    participant DB as Relational DB Model

    Client->>Controller: GET /api/doctors/doc-101/slots?date=2026-08-01
    Controller->>Redis: getCache("cache:slots:doc-101:2026-08-01")
    alt Cache Hit
        Redis-->>Controller: Return Cached Slot Array
        Controller-->>Client: 200 OK (source: REDIS_CACHE_HIT)
    else Cache Miss / Expired
        Redis-->>Controller: null
        Controller->>DB: getAppointmentsByDoctorAndDate("doc-101", "2026-08-01")
        DB-->>Controller: Booked Appointments Array
        Controller->>Controller: Compute Available Slots Difference
        Controller->>Redis: setCache("cache:slots:doc-101:2026-08-01", slots, 300)
        Controller-->>Client: 200 OK (source: DATABASE_COMPUTED_AND_CACHED)
    end
```

---

## 5. Event-Driven Real-Time Architecture (WebSockets)

To maintain live synchronization across waiting room monitors, doctor portal screens, and mobile client apps, the backend incorporates a WebSocket broadcasting service (`src/services/websocketService.js`).

### Event Lifecycle:
1. **Client Connection**: Web browsers establish a persistent WebSocket connection to `ws://localhost:3000`.
2. **State Mutating API Call**: A client issues a REST request (e.g., `POST /api/appointments` or `PATCH /api/appointments/:id/status`).
3. **Database & Redis Mutation**: Controller executes DB insertion and Redis queue update.
4. **WebSocket Broadcast**: Server pushes a structured JSON payload to all connected clients:

```json
{
  "type": "APPOINTMENT_CREATED",
  "payload": {
    "appointment": { "id": "apt-101", "doctor_id": "doc-101", "time_slot": "10:00-10:30" },
    "queue_position": 1
  },
  "timestamp": "2026-07-31T09:30:09.721Z"
}
```

---

## 6. AI Smart Slot Recommendation Engine

The AI Recommender (`src/services/aiService.js`) dynamically evaluates available time slots and assigns a numerical **AI Confidence Score (50 to 99)** based on four weighted heuristic parameters:

$$\text{Score} = \text{BaseScore}(75) + \Delta_{\text{Historical}} + \Delta_{\text{TimeOfDay}} + \Delta_{\text{Continuity}} + \Delta_{\text{QueueVolume}}$$

### Evaluation Factors:
1. **Historical Completion Reliability ($\Delta_{\text{Historical}}$)**: Slots with historical completion rates $\ge 80\%$ receive a $+15$ bonus. Untried slots receive $+5$.
2. **Time-of-Day Optimization ($\Delta_{\text{TimeOfDay}}$)**: Morning slots (09:30–11:30) receive $+10$ bonus (statistically lower delay propagation). Afternoon slots (14:00–16:00) receive $+5$.
3. **Schedule Continuity ($\Delta_{\text{Continuity}}$)**: Slots adjacent to already booked appointments receive $+8$ bonus to maximize doctor workflow continuity and eliminate idle gaps.
4. **Queue Volume Adjustment ($\Delta_{\text{QueueVolume}}$)**: Evaluates live active Redis queue depth to estimate patient wait times.

The top 5 scoring slots are returned along with explicit human-readable rationale tags.

---

## 7. Error Handling & Security Considerations

* **Input Validation**: Strict validation of required body parameters, date formats, and status enum values.
* **Centralized Middleware**: Express `errorHandler` catches unhandled exceptions and returns standardized error payloads with HTTP status codes (`400`, `404`, `409`, `500`).
* **CORS & Logging**: Includes CORS middleware and structured request logging (`[HTTP] METHOD PATH -> Status (duration)`).

+----------------------+
                    |       CLIENT         |
                    | (Postman/Browser)    |
                    +----------------------+
                              │
                        HTTP Request
                              ▼
                    +----------------------+
                    |   EXPRESS SERVER     |
                    | (Node.js + TS API)   |
                    +----------------------+
                              │
                              ▼
                    +----------------------+
                    |     CONTROLLER       |
                    |  Handles Request     |
                    +----------------------+
                              │
                              ▼
                    +----------------------+
                    |      SERVICE         |
                    |   Business Logic     |
                    +----------------------+
                          │          │
                    ┌─────┘          └─────┐
                    ▼                      ▼
          +----------------+      +----------------+
          | SQLite         |      | Redis          |
          | Database       |      | Queue & Cache  |
          +----------------+      +----------------+
                    │                      │
                    └──────────┬───────────┘
                               ▼
                    +----------------------+
                    |    JSON RESPONSE     |
                    +----------------------+
                               │
                               ▼
                    +----------------------+
                    |       CLIENT         |
                    |   Receives Data      |
                    +----------------------++
