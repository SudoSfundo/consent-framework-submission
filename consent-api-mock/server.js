const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(bodyParser.json());

// In-memory "database"
let consents = [
  {
    consentId: 'C001',
    patientId: 'P001',
    patientName: 'John Doe',
    doctorId: 'D001',
    doctorName: 'Dr. Smith',
    purpose: 'Diabetes treatment',
    dataTypes: ['bloodTest', 'prescription'],
    grantedDate: '2024-11-01T10:00:00Z',
    expiryDate: '2025-11-01T10:00:00Z',
    status: 'active'
  },
  {
    consentId: 'C002',
    patientId: 'P002',
    patientName: 'Jane Smith',
    doctorId: 'D002',
    doctorName: 'Dr. Johnson',
    purpose: 'Annual checkup',
    dataTypes: ['bloodTest', 'xray'],
    grantedDate: '2024-10-15T14:30:00Z',
    expiryDate: '2025-10-15T14:30:00Z',
    status: 'active'
  }
];

let auditLogs = [
  {
    logId: 'L001',
    userId: 'D001',
    action: 'CONSENT_CREATED',
    targetId: 'C001',
    timestamp: '2024-11-01T10:00:00Z',
    metadata: 'Purpose: Diabetes treatment'
  }
];

// ====== ENDPOINTS ======

// 1. GET all consents (VULNERABLE: no authentication)
app.get('/api/consents', (req, res) => {
  res.json({ success: true, data: consents });
});

// 2. GET consent by ID (VULNERABLE: code injection via eval)
app.get('/api/consents/:id', (req, res) => {
  const { id } = req.params;
  
  // INTENTIONALLY VULNERABLE: Uses eval() - DO NOT DO THIS IN PRODUCTION!
  // This simulates a code injection vulnerability
  try {
    const consent = consents.find(c => {
      // Dangerous: evaluates user input as code
      return eval(`'${c.consentId}' === '${id}'`);
    });
    
    if (consent) {
      res.json({ success: true, data: consent });
    } else {
      res.status(404).json({ success: false, message: 'Consent not found' });
    }
  } catch (error) {
    // Error disclosure vulnerability
    res.status(500).json({ success: false, message: error.message, stack: error.stack });
  }
});

// 3. POST create consent (VULNERABLE: no validation, no auth)
app.post('/api/consents', (req, res) => {
  const newConsent = req.body;
  
  // VULNERABLE: No input validation at all!
  // Accepts any JSON structure
  consents.push(newConsent);
  
  res.status(201).json({ 
    success: true, 
    message: 'Consent created',
    data: newConsent 
  });
});

// 4. PUT update consent (VULNERABLE: can update anyone's consent)
app.put('/api/consents/:id', (req, res) => {
  const { id } = req.params;
  const updates = req.body;
  
  // VULNERABLE: No authentication check
  const index = consents.findIndex(c => c.consentId === id);
  
  if (index !== -1) {
    // VULNERABLE: No validation of updates
    consents[index] = { ...consents[index], ...updates };
    res.json({ success: true, data: consents[index] });
  } else {
    res.status(404).json({ success: false, message: 'Consent not found' });
  }
});

// 5. DELETE consent (VULNERABLE: anyone can delete)
app.delete('/api/consents/:id', (req, res) => {
  const { id } = req.params;
  
  // VULNERABLE: No authentication
  const index = consents.findIndex(c => c.consentId === id);
  
  if (index !== -1) {
    const deleted = consents.splice(index, 1);
    res.json({ success: true, message: 'Consent deleted', data: deleted[0] });
  } else {
    res.status(404).json({ success: false, message: 'Consent not found' });
  }
});

// 6. GET audit logs (VULNERABLE: exposes sensitive data, no auth)
app.get('/api/audit', (req, res) => {
  // VULNERABLE: Anyone can read audit logs
  res.json({ success: true, data: auditLogs });
});

// 7. POST validate access (VULNERABLE: no authentication)
app.post('/api/validate-access', (req, res) => {
  const { doctorId, patientId, purpose } = req.body;
  
  // VULNERABLE: No validation of inputs
  const consent = consents.find(c => 
    c.patientId === patientId && 
    c.doctorId === doctorId &&
    c.status === 'active'
  );
  
  if (consent) {
    res.json({ 
      success: true, 
      accessGranted: true,
      message: 'Access granted',
      consent: consent
    });
  } else {
    res.json({ 
      success: false, 
      accessGranted: false,
      message: 'No valid consent found'
    });
  }
});

// 8. Health check (public endpoint)
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    endpoints: 9
  });
});

// 9. Root endpoint (for ZAP scanning - lists all endpoints)
app.get('/', (req, res) => {
  res.json({ 
    message: 'Consent Management API',
    version: '1.0.0',
    endpoints: [
      'GET /',
      'GET /api/consents',
      'GET /api/consents/:id',
      'POST /api/consents',
      'PUT /api/consents/:id',
      'DELETE /api/consents/:id',
      'GET /api/audit',
      'POST /api/validate-access',
      'GET /api/health'
    ],
    documentation: 'http://localhost:3001/api/health'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  // VULNERABLE: Exposes error details to client
  res.status(500).json({ 
    success: false, 
    message: 'Internal server error',
    error: err.message,
    stack: err.stack // DO NOT expose stack traces in production!
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    success: false, 
    message: 'Endpoint not found',
    path: req.path
  });
});

// Start server
app.listen(PORT, () => {
  console.log('\n=================================================');
  console.log(`🚀 Mock Consent API running on http://localhost:${PORT}`);
  console.log('=================================================\n');
  console.log('📍 Test endpoint: http://localhost:${PORT}/api/health\n');
  console.log('Available endpoints:');
  console.log('  GET    /api/consents          - List all consents');
  console.log('  GET    /api/consents/:id      - Get consent by ID');
  console.log('  POST   /api/consents          - Create new consent');
  console.log('  PUT    /api/consents/:id      - Update consent');
  console.log('  DELETE /api/consents/:id      - Delete consent');
  console.log('  GET    /api/audit             - Get audit logs');
  console.log('  POST   /api/validate-access   - Validate access');
  console.log('  GET    /api/health            - Health check');
  console.log('\n⚠️  WARNING: This API has INTENTIONAL vulnerabilities for security testing!');
  console.log('   DO NOT use this code in production!\n');
  console.log('Press Ctrl+C to stop the server\n');
});
