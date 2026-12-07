import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Add,
  Check,
  Block,
  Visibility,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { Consent, AuditLogEntry } from '../../types/Consent';
import { mockConsents, mockAuditLog, delay } from '../../services/mockData';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

const ConsentDashboard: React.FC = () => {
  const navigate = useNavigate();
  const [consents, setConsents] = useState<Consent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [tabValue, setTabValue] = useState(0);
  const [revokeDialog, setRevokeDialog] = useState<{
    open: boolean;
    consent: Consent | null;
  }>({ open: false, consent: null });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    // Simulate API call
    await delay(500);
    setConsents(mockConsents);
    setAuditLogs(mockAuditLog);
    setLoading(false);
  };

  const handleRevoke = async () => {
    if (!revokeDialog.consent) return;
    
    // Simulate blockchain transaction
    await delay(1000);
    
    // Update local state
    setConsents(consents.map(c => 
      c.consentId === revokeDialog.consent!.consentId
        ? { ...c, status: 'REVOKED', revokedAt: new Date().toISOString() }
        : c
    ));
    
    setRevokeDialog({ open: false, consent: null });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return 'success';
      case 'REVOKED':
        return 'error';
      case 'EXPIRED':
        return 'warning';
      default:
        return 'default';
    }
  };

  const getPurposeLabel = (purpose: string) => {
    const labels: { [key: string]: string } = {
      'TREAT': 'Treatment',
      'RESEARCH': 'Research',
      'AI_TRAINING': 'AI Training',
      'INSURANCE': 'Insurance',
      'PUBLIC_HEALTH': 'Public Health',
    };
    return labels[purpose] || purpose;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <Typography>Loading consents...</Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Patient Consent Management</Typography>
        <Button
          variant="contained"
          startIcon={<Add />}
          onClick={() => navigate('/patient/grant')}
          size="large"
        >
          Grant New Consent
        </Button>
      </Box>

      <Alert severity="info" sx={{ mb: 3 }}>
        You have {consents.filter(c => c.status === 'ACTIVE').length} active consents.
        All consent changes are recorded immutably on the blockchain.
      </Alert>

      <Card>
        <CardContent>
          <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)}>
            <Tab label="My Consents" />
            <Tab label="Access Audit Log" />
          </Tabs>

          <TabPanel value={tabValue} index={0}>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Provider</strong></TableCell>
                    <TableCell><strong>Purpose</strong></TableCell>
                    <TableCell><strong>Data Categories</strong></TableCell>
                    <TableCell><strong>Granted</strong></TableCell>
                    <TableCell><strong>Expires</strong></TableCell>
                    <TableCell><strong>Status</strong></TableCell>
                    <TableCell><strong>Actions</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {consents.map((consent) => (
                    <TableRow key={consent.consentId}>
                      <TableCell>{consent.providerName}</TableCell>
                      <TableCell>
                        {consent.purposes.map(p => (
                          <Chip
                            key={p}
                            label={getPurposeLabel(p)}
                            size="small"
                            sx={{ mr: 0.5, mb: 0.5 }}
                            color="primary"
                            variant="outlined"
                          />
                        ))}
                      </TableCell>
                      <TableCell>
                        {consent.dataCategories.map(cat => (
                          <Chip
                            key={cat}
                            label={cat}
                            size="small"
                            sx={{ mr: 0.5, mb: 0.5 }}
                          />
                        ))}
                      </TableCell>
                      <TableCell>
                        {format(new Date(consent.grantedAt), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>
                        {format(new Date(consent.expiresAt), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>
                        <Chip
                          icon={consent.status === 'ACTIVE' ? <Check /> : <Block />}
                          label={consent.status}
                          color={getStatusColor(consent.status)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {consent.status === 'ACTIVE' && (
                          <Button
                            size="small"
                            color="error"
                            variant="outlined"
                            onClick={() => setRevokeDialog({ open: true, consent })}
                          >
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>

          <TabPanel value={tabValue} index={1}>
            <Alert severity="success" sx={{ mb: 2 }}>
              <strong>100% Audit Trail Completeness</strong> - All access events recorded on blockchain
            </Alert>
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell><strong>Timestamp</strong></TableCell>
                    <TableCell><strong>Actor</strong></TableCell>
                    <TableCell><strong>Action</strong></TableCell>
                    <TableCell><strong>Details</strong></TableCell>
                    <TableCell><strong>Blockchain TX</strong></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.logId}>
                      <TableCell>
                        {format(new Date(log.timestamp), 'MMM dd, yyyy HH:mm:ss')}
                      </TableCell>
                      <TableCell>{log.actorName}</TableCell>
                      <TableCell>
                        <Chip
                          label={log.action}
                          size="small"
                          color={log.action === 'ACCESS' ? 'info' : 'default'}
                        />
                      </TableCell>
                      <TableCell>{log.details}</TableCell>
                      <TableCell>
                        <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>
                          {log.blockchainTxId.substring(0, 20)}...
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </TabPanel>
        </CardContent>
      </Card>

      {/* Revoke Dialog */}
      <Dialog open={revokeDialog.open} onClose={() => setRevokeDialog({ open: false, consent: null })}>
        <DialogTitle>Revoke Consent</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to revoke consent for <strong>{revokeDialog.consent?.providerName}</strong>?
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            This action will be recorded on the blockchain and cannot be undone.
            The provider will no longer have access to your medical data.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRevokeDialog({ open: false, consent: null })}>
            Cancel
          </Button>
          <Button onClick={handleRevoke} color="error" variant="contained">
            Revoke Consent
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ConsentDashboard;
