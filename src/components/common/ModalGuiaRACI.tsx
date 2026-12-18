import React from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import { RACI_MATRIZ_POE } from '../../config/raciConfig';

export interface ModalGuiaRACIProps {
  open: boolean;
  onClose: () => void;
}

export const ModalGuiaRACI: React.FC<ModalGuiaRACIProps> = ({ open, onClose }) => {
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, bgcolor: '#f5f8fc', borderBottom: '1px solid', borderColor: 'divider' }}>
        <AccountTreeIcon color="primary" />
        <Box>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            Guía de Roles y Responsabilidades RACI (POE 05.03.01.POE.202608DD.00)
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Referencia rápida de quién ejecuta, aprueba, aporta criterio o recibe notificación en cada etapa del expediente.
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: 2.5 }}>
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mb: 2, mt: 1 }}>
          <Chip label="R = Responsable (Ejecuta)" color="primary" size="small" sx={{ fontWeight: 'bold' }} />
          <Chip label="A = Aprobador (Autoriza / VoBo)" color="success" size="small" sx={{ fontWeight: 'bold' }} />
          <Chip label="C = Consultado (Aporta evidencia)" color="info" variant="outlined" size="small" sx={{ fontWeight: 'bold' }} />
          <Chip label="I = Informado (Recibe alerta)" color="default" variant="outlined" size="small" sx={{ fontWeight: 'bold' }} />
        </Stack>

        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 460 }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 110 }}>Etapa</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 220 }}>Actividad clave</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 170 }}>Responsable (R)</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 170 }}>Aprobador (A)</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 160 }}>Consultado (C)</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 160 }}>Informado (I)</TableCell>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 120 }}>Plazo POE</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {RACI_MATRIZ_POE.map((fila) => (
                <TableRow key={fila.fase} hover>
                  <TableCell sx={{ fontWeight: 'bold', color: 'primary.main', verticalAlign: 'top' }}>
                    {fila.fase}
                  </TableCell>
                  <TableCell sx={{ verticalAlign: 'top' }}>{fila.actividad}</TableCell>
                  <TableCell sx={{ verticalAlign: 'top', fontWeight: 500 }}>{fila.responsable}</TableCell>
                  <TableCell sx={{ verticalAlign: 'top', fontWeight: 500 }}>{fila.aprobador}</TableCell>
                  <TableCell sx={{ verticalAlign: 'top', color: 'text.secondary' }}>{fila.consultado}</TableCell>
                  <TableCell sx={{ verticalAlign: 'top', color: 'text.secondary' }}>{fila.informado}</TableCell>
                  <TableCell sx={{ verticalAlign: 'top' }}>
                    <Chip label={fila.plazoPOE} size="small" variant="outlined" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider' }}>
        <Button variant="contained" onClick={onClose} sx={{ fontWeight: 'bold' }}>
          Entendido
        </Button>
      </DialogActions>
    </Dialog>
  );
};
