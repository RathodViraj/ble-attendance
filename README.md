# BLE Attendance System - Real Web Bluetooth Implementation

Real Bluetooth Low Energy attendance system using the **Web Bluetooth API** on the client (student) side and **bleno** (GATT server) on the backend (faculty) side. Includes HTTP fallback for testing on unsupported platforms like Windows.

## System Architecture

### Backend (Node.js + Bleno)
- **GATT Server**: Advertises a BLE service with two characteristics:
  - **Session Code Characteristic** (readable): Contains the hidden session code
  - **Enrollment Characteristic** (writable): Receives student enrollment numbers
- **REST API**: Faculty interacts via HTTP to start/stop sessions and poll enrollments
- **Fallback Mode**: On Windows or systems without native BLE support, runs HTTP-only mode for testing

### Frontend - Faculty Portal
1. Login with any credentials (no validation)
2. Click "Start Session" → Backend starts advertising the GATT service via bleno
3. Session code is generated server-side and hidden (never shown in UI)
4. Backend listens for write requests on the "Enrollment" characteristic
5. Faculty page polls `/api/session/status` every 1 second to display enrollments
6. Click "Stop Session" to end and view final enrollment count

### Frontend - Student Portal
1. Login with any credentials and enrollment number
2. Click "Scan for Session" → Uses Web Bluetooth API to scan for devices
3. When found, automatically connects to the faculty's GATT service
4. Writes enrollment number to the "Enrollment" characteristic
5. Disconnects and shows confirmation
6. **Fallback**: If Web Bluetooth unavailable, uses HTTP `/api/session/enroll` endpoint for testing

## Tech Stack
- **Backend**: Node.js, Express, Bleno (GATT server), UUID
- **Frontend**: Vanilla HTML/CSS/JS, Web Bluetooth API
- **Communication**: HTTP REST for control, BLE GATT for attendance exchange

## Quick Start

### Prerequisites
- Node.js v14+
- Bluetooth hardware (for real BLE on Linux/macOS)
- Browser with Web Bluetooth support:
  - Chrome/Edge on Linux, macOS, or Windows (with USB BLE adapter)
  - Safari on macOS/iOS 13+
  - Android Chrome with native Bluetooth

### Installation
```bash
npm install
```

### Run
```bash
npm start
```

Server runs on `http://localhost:3000`:
- Faculty: http://localhost:3000/faculty.html
- Student: http://localhost:3000/student.html

## How It Works

### BLE Mode (Linux/macOS with Bluetooth hardware)
1. Faculty starts session → Backend advertises "AttendanceSession" GATT service
2. Student clicks scan → Web Bluetooth scans for the service UUID
3. Device found → Connects and writes enrollment to characteristic
4. Backend GATT server receives write → Stores enrollment
5. Faculty page polls and displays new enrollments in real time

### HTTP Fallback Mode (Windows / Local testing)
1. Faculty starts session → Backend creates active session (no BLE broadcast)
2. Student clicks scan → Falls back to HTTP `/api/session/enroll` endpoint
3. Enrollment sent via POST → Backend stores in session state
4. Faculty page polls same HTTP status endpoint → Shows enrollments

Both modes are fully functional; the system automatically detects platform capability.

## Testing Flow

### Same Machine (HTTP Fallback)
1. Start server: `npm start`
2. Faculty at http://localhost:3000/faculty.html
   - Login (any email/password)
   - Click "Start Session"
3. Student at http://localhost:3000/student.html (new tab/window)
   - Login (any email/enrollment/password)
   - Click "Scan for Session"
   - Should see "Enrollment sent via HTTP!" and appear on Faculty page

### Real Devices (BLE Mode - Linux/macOS)
1. Faculty device runs the server
2. Faculty logs in, starts session
3. Student device opens student portal
4. Student clicks "Scan for Session"
5. Browser Bluetooth picker shows "AttendanceSession" device
6. Select → Auto-connects, writes enrollment, shows confirmation
7. Faculty page updates with enrollment in real time

## REST API Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/login/faculty` | Faculty login (any credentials) |
| POST | `/api/login/student` | Student login (any credentials + enrollment) |
| POST | `/api/session/start` | Start BLE session (faculty only) |
| POST | `/api/session/stop` | Stop session and return enrollments (faculty) |
| GET | `/api/session/status?token=<token>` | Poll for enrollments (faculty) |
| POST | `/api/session/enroll` | HTTP fallback enrollment (student) |
| GET | `/api/ble-config` | Get BLE UUIDs and availability status |

## GATT Service Details

| Component | UUID |
|-----------|------|
| Service | `a5b91a70b7b4462d8a6b6a1e3c2d4e5f` |
| Session Code Char | `b5c92a80c8c5473d9b7c7b2f4d3e5f6a` (read) |
| Enrollment Char | `c6d93b91d9d6484ea9c8d8c3f2e4a6b7` (write) |

## Platform Support

| OS | Bleno Support | Web Bluetooth | Mode |
|----|---------------|---------------|------|
| Linux | ✅ Full | ✅ Full | Real BLE |
| macOS | ✅ Full | ✅ Full | Real BLE |
| Windows | ❌ No (native modules) | ✅ (USB adapter) | HTTP Fallback |
| Android | N/A (browser only) | ✅ Full | Web Bluetooth only |
| iOS | N/A (browser only) | ✅ Safari 13+ | Web Bluetooth only |

## Session Security Notes

- **Session Code**: Generated server-side, never sent to UI (hidden from user)
- **Enrollment Matching**: Students write their enrollment; stored with timestamp
- **No Validation**: Prototype accepts any enrollment number (add validation for production)
- **Memory Storage**: Sessions stored in-memory; lost on server restart

## Known Limitations

1. **Windows**: Bleno requires native modules that don't compile. HTTP fallback is used automatically.
2. **Cross-device BLE**: Students must be on same network or local machine for HTTP fallback.
3. **Duplicate Enrollments**: Same enrollment can be submitted multiple times (add deduplication for production).
4. **Mobile Web Bluetooth**: Limited on some Android browsers; best with Chrome on Android.
5. **Advertising Duration**: Bleno on Linux/macOS advertises continuously; no timeout.

## Production Roadmap

- [ ] Add database for persistent enrollment storage
- [ ] Implement enrollment deduplication and validation
- [ ] Add session expiry (time-based or explicit close)
- [ ] Secure authentication (JWT, OAuth)
- [ ] HTTPS/TLS for all endpoints
- [ ] BLE service authentication/pairing
- [ ] Attendance reports and analytics UI
- [ ] Real mobile app deployment (React Native, Flutter)


