const express = require('express');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// In-memory state
const sessions = new Map(); // token -> { role, email, enrollmentNumber }
const sessionState = {
  activeSession: null, // { sessionId, startedAt, enrollments: [] }
};

const createToken = () => uuidv4();
const createSessionCode = () => uuidv4().split('-')[0].toUpperCase();

// GATT Server UUIDs (must match frontend)
const SERVICE_UUID = 'a5b91a70b7b4462d8a6b6a1e3c2d4e5f';
const SESSION_CODE_CHAR_UUID = 'b5c92a80c8c5473d9b7c7b2f4d3e5f6a';
const ENROLLMENT_CHAR_UUID = 'c6d93b91d9d6484ea9c8d8c3f2e4a6b7';

let bleInitialized = false;
let bleno = null;

// Try to load bleno if available (Linux/macOS with native modules)
try {
  bleno = require('bleno');
  
  // GATT Characteristics
  class SessionCodeCharacteristic extends bleno.Characteristic {
    constructor() {
      super({
        uuid: SESSION_CODE_CHAR_UUID,
        properties: ['read'],
        descriptors: [
          new bleno.Descriptor({
            uuid: '2901',
            value: Buffer.from('Session Code')
          })
        ]
      });
    }

    onReadRequest(offset, callback) {
      if (!sessionState.activeSession) {
        return callback(bleno.Characteristic.RESULT_ATTR_NOT_FOUND);
      }
      const code = sessionState.activeSession.sessionId;
      const buffer = Buffer.from(code, 'utf8');
      callback(bleno.Characteristic.RESULT_SUCCESS, buffer.slice(offset));
    }
  }

  class EnrollmentCharacteristic extends bleno.Characteristic {
    constructor() {
      super({
        uuid: ENROLLMENT_CHAR_UUID,
        properties: ['write'],
        descriptors: [
          new bleno.Descriptor({
            uuid: '2901',
            value: Buffer.from('Student Enrollment')
          })
        ]
      });
    }

    onWriteRequest(data, offset, withoutResponse, callback) {
      if (!sessionState.activeSession) {
        return callback(bleno.Characteristic.RESULT_ATTR_NOT_FOUND);
      }
      try {
        const enrollmentNumber = data.toString('utf8').trim();
        if (enrollmentNumber) {
          sessionState.activeSession.enrollments.push({
            enrollmentNumber,
            timestamp: Date.now()
          });
          console.log(`[GATT] Received enrollment: ${enrollmentNumber}`);
        }
      } catch (err) {
        console.error('[GATT] Error parsing enrollment:', err.message);
      }
      callback(bleno.Characteristic.RESULT_SUCCESS);
    }
  }

  class AttendanceService extends bleno.PrimaryService {
    constructor() {
      super({
        uuid: SERVICE_UUID,
        characteristics: [
          new SessionCodeCharacteristic(),
          new EnrollmentCharacteristic()
        ]
      });
    }
  }

  // Setup GATT server if bleno loaded
  const attendanceService = new AttendanceService();

  bleno.on('stateChange', (state) => {
    console.log(`[BLE] State: ${state}`);
    if (state === 'poweredOn') {
      bleno.startAdvertising('AttendanceSession', [SERVICE_UUID], (err) => {
        if (err) console.error('[BLE] Advertising error:', err);
        else console.log('[BLE] Started advertising');
      });
    } else {
      bleno.stopAdvertising();
    }
  });

  bleno.on('advertisingStart', (err) => {
    if (err) {
      console.error('[BLE] Advertising start error:', err);
    } else {
      console.log('[BLE] Advertising started, setting up services...');
      bleno.setServices([attendanceService], (err) => {
        if (err) console.error('[BLE] Set services error:', err);
        else {
          console.log('[BLE] Services set successfully');
          bleInitialized = true;
        }
      });
    }
  });

  bleno.on('disconnect', (clientAddress) => {
    console.log(`[BLE] Client disconnected: ${clientAddress}`);
  });

} catch (err) {
  console.warn('[BLE] Bleno unavailable (requires Linux/macOS native modules).');
  console.warn('[INFO] Running in HTTP-only mode. Students must run on the same machine.');
}

// ============ REST API ============
app.post('/api/login/faculty', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  const token = createToken();
  sessions.set(token, { role: 'faculty', email });
  return res.json({ token, role: 'faculty', email });
});

app.post('/api/login/student', (req, res) => {
  const { email, enrollmentNumber, password } = req.body || {};
  if (!email || !enrollmentNumber || !password) {
    return res.status(400).json({ error: 'Email, enrollment number, and password are required.' });
  }
  const token = createToken();
  sessions.set(token, { role: 'student', email, enrollmentNumber });
  return res.json({ token, role: 'student', email, enrollmentNumber });
});

app.post('/api/session/start', (req, res) => {
  const { token } = req.body || {};
  const session = sessions.get(token);
  if (!session || session.role !== 'faculty') {
    return res.status(403).json({ error: 'Unauthorized.' });
  }
  const sessionId = createSessionCode();
  sessionState.activeSession = {
    sessionId,
    startedAt: Date.now(),
    enrollments: [],
    facultyEmail: session.email
  };
  console.log(`[HTTP] Session started: ${sessionId}`);
  return res.json({
    status: 'started',
    sessionId: 'hidden',
    startedAt: sessionState.activeSession.startedAt
  });
});

app.post('/api/session/stop', (req, res) => {
  const { token } = req.body || {};
  const session = sessions.get(token);
  if (!session || session.role !== 'faculty') {
    return res.status(403).json({ error: 'Unauthorized.' });
  }
  const enrollments = sessionState.activeSession ? sessionState.activeSession.enrollments : [];
  sessionState.activeSession = null;
  console.log(`[HTTP] Session stopped with ${enrollments.length} enrollments`);
  return res.json({ status: 'stopped', enrollments });
});

app.get('/api/session/status', (req, res) => {
  const token = req.query.token;
  const session = sessions.get(token);
  if (!session) {
    return res.status(403).json({ error: 'Unauthorized.' });
  }
  if (!sessionState.activeSession) {
    return res.json({ status: 'inactive' });
  }
  const data = {
    status: 'active',
    startedAt: sessionState.activeSession.startedAt,
    enrollments: sessionState.activeSession.enrollments
  };
  return res.json(data);
});

app.get('/api/ble-config', (req, res) => {
  return res.json({
    serviceUuid: SERVICE_UUID,
    sessionCodeCharUuid: SESSION_CODE_CHAR_UUID,
    enrollmentCharUuid: ENROLLMENT_CHAR_UUID,
    bleAvailable: bleInitialized
  });
});

// HTTP fallback endpoint for testing without BLE
app.post('/api/session/enroll', (req, res) => {
  const { token, enrollmentNumber } = req.body || {};
  const session = sessions.get(token);
  if (!session || session.role !== 'student') {
    return res.status(403).json({ error: 'Unauthorized.' });
  }
  if (!sessionState.activeSession) {
    return res.status(400).json({ error: 'No active session.' });
  }
  sessionState.activeSession.enrollments.push({
    enrollmentNumber,
    timestamp: Date.now()
  });
  console.log(`[HTTP] Enrollment received: ${enrollmentNumber}`);
  return res.json({ status: 'enrolled' });
});

// ============ Start Server ============
const server = app.listen(PORT, () => {
  console.log(`[HTTP] Server running on http://localhost:${PORT}`);
  console.log(`[HTTP] Faculty: http://localhost:${PORT}/faculty.html`);
  console.log(`[HTTP] Student: http://localhost:${PORT}/student.html`);
  if (!bleInitialized) {
    console.log(`[HTTP] BLE unavailable on this platform (Windows). Using HTTP fallback for testing.`);
  }
});
