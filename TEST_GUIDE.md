# Quick Test Guide - Real Web Bluetooth Attendance System

## Current Status
✅ Server running on `http://localhost:3000`  
⚠️ Windows HTTP Fallback mode (real BLE requires Linux/macOS)

## Test Flow on Windows (HTTP Mode)

### 1. Open Faculty Portal
- URL: `http://localhost:3000/faculty.html`
- Email: `any@example.com`
- Password: `any`
- Click **Login**

### 2. Start Attendance Session
- Click **Start Session**
- Should see:
  - Status: "Session active (0 responses)"
  - Enrollment list empty but ready
  - "Stop Session" button appears

### 3. Open Student Portal (New Tab/Window)
- URL: `http://localhost:3000/student.html`
- Email: `student@example.com`
- Enrollment: `ENR001`
- Password: `any`
- Click **Login**

### 4. Send Enrollment
- Click **Scan for Session**
- Status changes to "Using HTTP fallback..."
- Activity log shows:
  - "Starting enrollment..."
  - "Sending enrollment via HTTP (fallback)..."
  - "Sent enrollment (HTTP): ENR001"
  - "Enrollment sent via HTTP!"

### 5. Check Faculty Dashboard
- Faculty page automatically polls every 1 second
- Should see new enrollment appear:
  - "ENR001 - Present"
  - Status updates to "Session active (1 responses)"

### 6. Add More Enrollments
- Open student portal in another tab (or incognito)
- Enter different enrollment number (e.g., `ENR002`)
- Click scan again
- Faculty page updates with new enrollment

### 7. Stop Session
- Faculty clicks **Stop Session**
- Message shows total enrollments
- Both portals reset to start state

## Real BLE Testing (Linux/macOS)

To test actual Bluetooth Low Energy:

1. **Server Machine (Linux/macOS)**:
   ```bash
   npm start
   # Should show: [BLE] State: poweredOn
   # And: [BLE] Advertising started, setting up services...
   ```

2. **Faculty Machine** (same as server):
   - http://localhost:3000/faculty.html
   - Login, start session
   - Backend advertises GATT service

3. **Student Device** (Android/iOS/another computer with Bluetooth):
   - Open Chrome on Android or any Web Bluetooth-supporting browser
   - Navigate to faculty server address (e.g., http://faculty-machine-ip:3000/student.html)
   - Login with enrollment number
   - Click "Scan for Session"
   - Browser prompts to select device
   - Select "AttendanceSession" (the GATT service)
   - Auto-enrolls via BLE
   - Faculty dashboard shows enrollment in real-time

## Endpoints You Can Test

### Check BLE Configuration
```bash
curl http://localhost:3000/api/ble-config
```
Response:
```json
{
  "serviceUuid": "a5b91a70b7b4462d8a6b6a1e3c2d4e5f",
  "sessionCodeCharUuid": "b5c92a80c8c5473d9b7c7b2f4d3e5f6a",
  "enrollmentCharUuid": "c6d93b91d9d6484ea9c8d8c3f2e4a6b7",
  "bleAvailable": false
}
```

### Faculty Login
```bash
curl -X POST http://localhost:3000/api/login/faculty \
  -H "Content-Type: application/json" \
  -d '{"email":"prof@test.com","password":"pass123"}'
```

### Start Session
```bash
curl -X POST http://localhost:3000/api/session/start \
  -H "Content-Type: application/json" \
  -d '{"token":"<token-from-login>"}'
```

### HTTP Student Enrollment (Fallback)
```bash
curl -X POST http://localhost:3000/api/session/enroll \
  -H "Content-Type: application/json" \
  -d '{"token":"<student-token>","enrollmentNumber":"ENR001"}'
```

### Check Session Status
```bash
curl "http://localhost:3000/api/session/status?token=<faculty-token>"
```

### Stop Session
```bash
curl -X POST http://localhost:3000/api/session/stop \
  -H "Content-Type: application/json" \
  -d '{"token":"<faculty-token>"}'
```

## Architecture Reminder

| Component | Mode | Technology |
|-----------|------|------------|
| **Faculty Backend** | HTTP | Express REST API |
| **BLE Advertising** | Real (Linux/macOS) or None (Windows) | Bleno GATT Server |
| **Student BLE Client** | Real | Web Bluetooth API |
| **Student HTTP Fallback** | HTTP | REST API `/api/session/enroll` |
| **Session Polling** | HTTP | REST API `/api/session/status` |

## Common Issues

### "No matching device found" on Web Bluetooth
- Ensure server is on same network
- Server must be on Linux/macOS for real BLE
- Check browser console for errors

### Enrollment not showing on Faculty page
- Faculty page polls every 1 second; may take a moment
- Check if faculty session is actually active (check status button)
- Try manual enrollment via curl command above

### Bleno warnings on Windows
- **Expected**: Windows doesn't support bleno native modules
- HTTP fallback is active and working
- Ignore warnings; use HTTP mode for testing

### "BLE config loaded" but no device found
- Web Bluetooth not available in your browser
- Use HTTP fallback instead (automatic)
- On Android Chrome or iOS Safari, it should work

## Next Steps

1. **Deploy to Linux/macOS** with Bluetooth hardware to test real BLE
2. **Mobile Testing**: Open student portal on actual mobile device
3. **Multiple Devices**: Faculty on one machine, students on different machines/devices
4. **Stress Test**: Send 10+ enrollments in quick succession
5. **Session Expiry**: Add timeout logic for long-running sessions

Good luck testing! 🚀
