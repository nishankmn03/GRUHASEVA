# GRUHASEVA REST API Specification

Base URL: `/api` (Interactive OpenAPI/Swagger available at `/docs`).

## 1. Authentication
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Register customer or provider; returns JWT + user summary (`201`) |
| `POST` | `/api/auth/login` | Public | Authenticate email & password; returns JWT (`200`, `401` on invalid) |
| `POST` | `/api/auth/logout` | Bearer | Records audit log logout event (`200`) |
| `GET` | `/api/auth/me` | Bearer | Returns active authenticated user (`200`, `401` if unauthenticated) |

## 2. Customers
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/customers/profile` | Customer | Fetch customer profile (`200`) |
| `PUT` | `/api/customers/profile` | Customer | Update profile & default address (`200`) |
| `GET` | `/api/customers/bookings` | Customer | List customer booking history (`200`) |
| `GET`/`POST`/`DELETE` | `/api/customers/locations` | Customer | Manage saved addresses (`200`/`201`) |
| `GET`/`POST` | `/api/customers/appliances` | Customer | Register and list household appliances (`200`/`201`) |
| `GET`/`POST` | `/api/customers/maintenance-records` | Customer | Record/view appliance service history (`200`/`201`) |

## 3. Service Providers
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/providers/register` | Public | Register provider profile + default availability (`201`) |
| `GET` | `/api/providers` | Public | Discover/filter providers by `category_slug`, `city`, `min_rating`, `verified_only` |
| `GET` | `/api/providers/{provider_id}` | Public | Provider detail & offered services (`200`, `404`) |
| `PUT` | `/api/providers/profile` | Provider | Update provider profile & availability flag (`200`) |
| `GET`/`PUT` | `/api/providers/availability` | Provider | Read/update Mon–Sun working hours (`200`) |
| `POST` | `/api/providers/services` | Provider | Attach service & set custom rate (`200`) |
| `POST` | `/api/providers/verification` | Provider | Submit KYC document & masked ID (`200`) |
| `GET` | `/api/providers/me/dashboard` | Provider | Earnings, completion rate, recent reviews (`200`) |

## 4. Services, Bookings & Reviews
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/services/categories` | Public | List active household service categories |
| `GET` | `/api/services` | Public | List/search services (`category_slug`, `search`) |
| `GET` | `/api/services/{service_id}` | Public | Service details (`200`, `404`) |
| `POST` | `/api/bookings/upload-damage` | Bearer | Upload damage photo (PNG/JPG/WEBP, <=10MB) |
| `POST` | `/api/bookings` | Customer | Create booking with slot-conflict check (`201`, `409` on conflict) |
| `GET` | `/api/bookings` | Bearer | Role-scoped booking list (`200`) |
| `GET` | `/api/bookings/{booking_id}` | Bearer | Ownership-checked booking details (`200`, `403`, `404`) |
| `PUT` | `/api/bookings/{booking_id}/status` | Provider/Admin | Transition status (`confirmed`/`in_progress`/`completed`/`rejected`) |
| `POST` | `/api/bookings/{booking_id}/cancel` | Customer/Admin | Cancel booking with reason (`200`) |
| `POST` | `/api/bookings/{booking_id}/pay` | Customer | Record payment & transaction fee split (`200`) |
| `POST` | `/api/reviews` | Customer | Rate completed booking (1–5) & recalculate provider average (`201`) |
| `GET` | `/api/reviews/{provider_id}` | Public | List provider reviews (`200`) |

## 5. Administration & Real-Time
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/admin/dashboard` | Admin | Platform KPIs (users, revenue, verifications, open anomalies) |
| `GET` | `/api/admin/users` / `PUT .../status` | Admin | User directory & account enable/disable |
| `GET` | `/api/admin/providers` / `PUT .../verification` | Admin | Provider approval/rejection queue |
| `GET` | `/api/admin/bookings` / `/analytics` | Admin | Booking oversight & category revenue analytics |
| `GET` | `/api/admin/suspicious-activities` | Admin | Anomaly alerts review queue |
| `GET` | `/api/admin/ai-monitoring` / `/audit-logs` | Admin | Registered ML models, prediction logs, audit trail |
| `WS` | `/api/ws/{token}` | Token | Real-time booking status, notification & chat stream |

## 6. AI/ML Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/ai/classify-complaint` | Optional | NLP TF-IDF complaint classification + confidence |
| `GET` | `/api/ai/recommend-providers` | Optional | ML (`gradient_boosted_ranking`) or `rule` provider ranking |
| `GET` | `/api/ai/demand-forecast` | Admin | Chronological time-series & ML demand forecast |
| `POST` | `/api/ai/classify-damage` | Optional | OpenCV + MLP damage image category suggestion |
| `POST` | `/api/ai/chat` | Optional | Grounded FAQ + live DB chatbot |
| `POST` | `/api/ai/schedule` | Bearer | SciPy conflict-aware optimal slot & provider assignment |
| `POST` | `/api/ai/detect-anomaly` | Admin | Isolation Forest risk scoring (advisory only) |
| `GET` | `/api/ai/maintenance-prediction` | Bearer | Random Forest + interval predictive maintenance alerts |
