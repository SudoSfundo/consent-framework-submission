import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline, Box } from '@mui/material';
import Navbar from './components/Shared/Navbar';
import ConsentDashboard from './components/Patient/ConsentDashboard';
import GrantConsentForm from './components/Patient/GrantConsentForm';
import AccessRequest from './components/Provider/AccessRequest';
import ComplianceDashboard from './components/Admin/ComplianceDashboard';

// Create MUI theme with healthcare-friendly colors
const theme = createTheme({
  palette: {
    primary: {
      main: '#1976d2', // Blue
    },
    secondary: {
      main: '#2e7d32', // Green
    },
    error: {
      main: '#d32f2f', // Red
    },
    background: {
      default: '#f5f5f5',
    },
  },
  typography: {
    fontFamily: '"Roboto", "Helvetica", "Arial", sans-serif',
    h4: {
      fontWeight: 600,
    },
  },
});

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Router>
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
          <Navbar />
          <Box component="main" sx={{ flexGrow: 1, p: 3 }}>
            <Routes>
              <Route path="/" element={<Navigate to="/patient/dashboard" replace />} />
              <Route path="/patient/dashboard" element={<ConsentDashboard />} />
              <Route path="/patient/grant" element={<GrantConsentForm />} />
              <Route path="/provider/access" element={<AccessRequest />} />
              <Route path="/admin/compliance" element={<ComplianceDashboard />} />
            </Routes>
          </Box>
        </Box>
      </Router>
    </ThemeProvider>
  );
}

export default App;
