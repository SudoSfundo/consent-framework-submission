import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Stepper,
  Step,
  StepLabel,
  TextField,
  MenuItem,
  FormGroup,
  FormControlLabel,
  Checkbox,
  Alert,
  Paper,
  Chip,
} from '@mui/material';
import { ArrowBack, ArrowForward, Check } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { ConsentPurpose } from '../../types/Consent';

const steps = [
  'Select Provider',
  'Choose Purposes',
  'Select Data Categories',
  'Set Expiration',
  'Review & Confirm',
];

const providers = [
  { id: 'provider-001', name: 'Dr. Sarah Smith - Cardiology' },
  { id: 'provider-002', name: 'Dr. Michael Johnson - Neurology' },
  { id: 'provider-003', name: 'Dr. Emily Chen - Oncology' },
  { id: 'provider-004', name: 'Research Lab - Clinical Trials' },
  { id: 'provider-005', name: 'HealthAI Systems - AI Model Training' },
];

const purposes: { value: ConsentPurpose; label: string; description: string }[] = [
  {
    value: 'TREAT',
    label: 'Treatment',
    description: 'Allow provider to access your medical records for direct patient care',
  },
  {
    value: 'RESEARCH',
    label: 'Research',
    description: 'Allow use of de-identified data for clinical research studies',
  },
  {
    value: 'AI_TRAINING',
    label: 'AI Model Training',
    description: 'Allow use of de-identified data to train medical AI systems',
  },
  {
    value: 'INSURANCE',
    label: 'Insurance Claims',
    description: 'Allow insurer to access records for claims processing',
  },
  {
    value: 'PUBLIC_HEALTH',
    label: 'Public Health',
    description: 'Allow anonymized data sharing for disease surveillance',
  },
];

const dataCategories = [
  'Vitals',
  'Lab Results',
  'Medications',
  'Allergies',
  'Medical History',
  'Imaging',
  'Visit Notes',
  'Diagnoses',
];

const GrantConsentForm: React.FC = () => {
  const navigate = useNavigate();
  const [activeStep, setActiveStep] = useState(0);
  const [selectedProvider, setSelectedProvider] = useState('');
  const [selectedPurposes, setSelectedPurposes] = useState<ConsentPurpose[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [expirationDate, setExpirationDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleNext = () => {
    setActiveStep((prevActiveStep) => prevActiveStep + 1);
  };

  const handleBack = () => {
    setActiveStep((prevActiveStep) => prevActiveStep - 1);
  };

  const handlePurposeToggle = (purpose: ConsentPurpose) => {
    setSelectedPurposes((prev) =>
      prev.includes(purpose)
        ? prev.filter((p) => p !== purpose)
        : [...prev, purpose]
    );
  };

  const handleCategoryToggle = (category: string) => {
    setSelectedCategories((prev) =>
      prev.includes(category)
        ? prev.filter((c) => c !== category)
        : [...prev, category]
    );
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    // Simulate blockchain transaction
    await new Promise((resolve) => setTimeout(resolve, 2000));
    setSubmitting(false);
    navigate('/patient/dashboard');
  };

  const canProceed = () => {
    switch (activeStep) {
      case 0:
        return selectedProvider !== '';
      case 1:
        return selectedPurposes.length > 0;
      case 2:
        return selectedCategories.length > 0;
      case 3:
        return expirationDate !== '';
      default:
        return true;
    }
  };

  const renderStepContent = () => {
    switch (activeStep) {
      case 0:
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Select Healthcare Provider
            </Typography>
            <TextField
              select
              fullWidth
              label="Provider"
              value={selectedProvider}
              onChange={(e) => setSelectedProvider(e.target.value)}
              sx={{ mt: 2 }}
            >
              {providers.map((provider) => (
                <MenuItem key={provider.id} value={provider.id}>
                  {provider.name}
                </MenuItem>
              ))}
            </TextField>
          </Box>
        );

      case 1:
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Choose Consent Purposes
            </Typography>
            <Alert severity="info" sx={{ mb: 2 }}>
              Select all purposes you want to authorize. You can grant different purposes to different providers.
            </Alert>
            <FormGroup>
              {purposes.map((purpose) => (
                <Paper
                  key={purpose.value}
                  sx={{
                    p: 2,
                    mb: 2,
                    border: selectedPurposes.includes(purpose.value)
                      ? '2px solid #1976d2'
                      : '1px solid #e0e0e0',
                  }}
                >
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={selectedPurposes.includes(purpose.value)}
                        onChange={() => handlePurposeToggle(purpose.value)}
                      />
                    }
                    label={
                      <Box>
                        <Typography variant="subtitle1" fontWeight="bold">
                          {purpose.label}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {purpose.description}
                        </Typography>
                      </Box>
                    }
                  />
                </Paper>
              ))}
            </FormGroup>
          </Box>
        );

      case 2:
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Select Data Categories
            </Typography>
            <Alert severity="warning" sx={{ mb: 2 }}>
              Only select the minimum data categories necessary. This follows GDPR Data Minimization (Art. 5.1c).
            </Alert>
            <FormGroup>
              {dataCategories.map((category) => (
                <FormControlLabel
                  key={category}
                  control={
                    <Checkbox
                      checked={selectedCategories.includes(category)}
                      onChange={() => handleCategoryToggle(category)}
                    />
                  }
                  label={category}
                />
              ))}
            </FormGroup>
          </Box>
        );

      case 3:
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Set Consent Expiration
            </Typography>
            <Alert severity="info" sx={{ mb: 2 }}>
              GDPR Article 7 requires consents to have defined expiration periods. Maximum: 5 years.
            </Alert>
            <TextField
              type="date"
              fullWidth
              label="Expiration Date"
              value={expirationDate}
              onChange={(e) => setExpirationDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              inputProps={{
                min: new Date().toISOString().split('T')[0],
                max: new Date(Date.now() + 5 * 365 * 24 * 60 * 60 * 1000)
                  .toISOString()
                  .split('T')[0],
              }}
              sx={{ mt: 2 }}
            />
          </Box>
        );

      case 4:
        return (
          <Box>
            <Typography variant="h6" gutterBottom>
              Review Consent Details
            </Typography>
            <Alert severity="success" sx={{ mb: 2 }}>
              <strong>Ready to Submit:</strong> This consent will be recorded immutably on the blockchain.
            </Alert>
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" color="text.secondary">
                Provider
              </Typography>
              <Typography variant="body1" gutterBottom>
                {providers.find((p) => p.id === selectedProvider)?.name}
              </Typography>

              <Typography variant="subtitle2" color="text.secondary" sx={{ mt: 2 }}>
                Purposes
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {selectedPurposes.map((p) => (
                  <Chip key={p} label={purposes.find((pur) => pur.value === p)?.label} color="primary" />
                ))}
              </Box>

              <Typography variant="subtitle2" color="text.secondary">
                Data Categories
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {selectedCategories.map((cat) => (
                  <Chip key={cat} label={cat} />
                ))}
              </Box>

              <Typography variant="subtitle2" color="text.secondary">
                Expires On
              </Typography>
              <Typography variant="body1">{expirationDate}</Typography>
            </Paper>
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <Box>
      <Button startIcon={<ArrowBack />} onClick={() => navigate('/patient/dashboard')} sx={{ mb: 2 }}>
        Back to Dashboard
      </Button>

      <Typography variant="h4" gutterBottom>
        Grant New Consent
      </Typography>

      <Card>
        <CardContent>
          <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {renderStepContent()}

          <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 4 }}>
            <Button disabled={activeStep === 0} onClick={handleBack}>
              Back
            </Button>
            {activeStep === steps.length - 1 ? (
              <Button
                variant="contained"
                onClick={handleSubmit}
                disabled={!canProceed() || submitting}
                startIcon={<Check />}
              >
                {submitting ? 'Submitting to Blockchain...' : 'Grant Consent'}
              </Button>
            ) : (
              <Button
                variant="contained"
                onClick={handleNext}
                disabled={!canProceed()}
                endIcon={<ArrowForward />}
              >
                Next
              </Button>
            )}
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};

export default GrantConsentForm;
