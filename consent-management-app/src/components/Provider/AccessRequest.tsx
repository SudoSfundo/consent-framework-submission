import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  MenuItem,
  Alert,
  Paper,
  Chip,
  Divider,
} from '@mui/material';
import { Search, CheckCircle, Cancel } from '@mui/icons-material';
import { ConsentPurpose } from '../../types/Consent';
import { mockConsents, delay } from '../../services/mockData';

const AccessRequest: React.FC = () => {
  const [patientId, setPatientId] = useState('');
  const [purpose, setPurpose] = useState<ConsentPurpose | ''>('');
  const [searching, setSearching] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    consent?: any;
    message: string;
  } | null>(null);

  const handleValidate = async () => {
    setSearching(true);
    setValidationResult(null);

    // Simulate blockchain query
    await delay(800);

    // Check mock consents
    const activeConsent = mockConsents.find(
      (c) =>
        c.patientId === patientId &&
        c.status === 'ACTIVE' &&
        c.purposes.includes(purpose as ConsentPurpose)
    );

    if (activeConsent) {
      setValidationResult({
        valid: true,
        consent: activeConsent,
        message: 'Valid consent found! You may access patient data.',
      });
    } else {
      setValidationResult({
        valid: false,
        message: 'No valid consent found for the requested purpose.',
      });
    }

    setSearching(false);
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Provider Access Request
      </Typography>

      <Alert severity="info" sx={{ mb: 3 }}>
        <strong>HIPAA Compliance:</strong> All access requests are logged to the blockchain for audit trail per §164.312(b).
      </Alert>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Validate Patient Consent
          </Typography>

          <Box sx={{ mt: 3 }}>
            <TextField
              fullWidth
              label="Patient ID"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              placeholder="patient-123"
              sx={{ mb: 2 }}
            />

            <TextField
              select
              fullWidth
              label="Access Purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as ConsentPurpose)}
              sx={{ mb: 3 }}
            >
              <MenuItem value="TREAT">Treatment</MenuItem>
              <MenuItem value="RESEARCH">Research</MenuItem>
              <MenuItem value="AI_TRAINING">AI Model Training</MenuItem>
              <MenuItem value="INSURANCE">Insurance Claims</MenuItem>
              <MenuItem value="PUBLIC_HEALTH">Public Health</MenuItem>
            </TextField>

            <Button
              fullWidth
              variant="contained"
              size="large"
              startIcon={<Search />}
              onClick={handleValidate}
              disabled={!patientId || !purpose || searching}
            >
              {searching ? 'Validating on Blockchain...' : 'Validate Consent'}
            </Button>
          </Box>

          {validationResult && (
            <Box sx={{ mt: 3 }}>
              <Divider sx={{ mb: 2 }} />
              <Alert severity={validationResult.valid ? 'success' : 'error'} icon={validationResult.valid ? <CheckCircle /> : <Cancel />}>
                {validationResult.message}
              </Alert>

              {validationResult.valid && validationResult.consent && (
                <Paper sx={{ p: 2, mt: 2 }}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Consent Details
                  </Typography>

                  <Box sx={{ mt: 2 }}>
                    <Typography variant="body2">
                      <strong>Patient:</strong> {validationResult.consent.patientName}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Provider:</strong> {validationResult.consent.providerName}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      <strong>Authorized Purposes:</strong>
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                      {validationResult.consent.purposes.map((p: string) => (
                        <Chip key={p} label={p} size="small" color="primary" />
                      ))}
                    </Box>

                    <Typography variant="body2" sx={{ mt: 1 }}>
                      <strong>Data Categories:</strong>
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, mt: 0.5, flexWrap: 'wrap' }}>
                      {validationResult.consent.dataCategories.map((cat: string) => (
                        <Chip key={cat} label={cat} size="small" />
                      ))}
                    </Box>

                    <Typography variant="body2" sx={{ mt: 2 }}>
                      <strong>Expires:</strong> {new Date(validationResult.consent.expiresAt).toLocaleDateString()}
                    </Typography>

                    <Typography variant="caption" display="block" sx={{ mt: 2, fontFamily: 'monospace' }}>
                      Blockchain TX: {validationResult.consent.blockchainTxId.substring(0, 40)}...
                    </Typography>
                  </Box>

                  <Button variant="contained" fullWidth sx={{ mt: 2 }}>
                    Access Patient Records
                  </Button>
                </Paper>
              )}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
};

export default AccessRequest;
