import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from '@mui/material';
import AssignmentIndIcon from '@mui/icons-material/AssignmentInd';
import { listarUsuarios } from '../../services/adminService';
import { consultarAnalistaPorNCA, type NcaLookupResult } from '../../services/ncaLookupService';
import { useAuthStore, type MockUser } from '../../store/useAuthStore';
import { useCasesStore, type CasoESAVI } from '../../store/useCasesStore';

interface ModalActivarFase1BProps {
  open: boolean;
  onClose: () => void;
  casoActual: CasoESAVI;
  modo?: 'ACTIVAR' | 'REASIGNAR';
  onActivated?: () => void;
}

export default function ModalActivarFase1B({
  open,
  onClose,
  casoActual,
  modo = 'ACTIVAR',
  onActivated,
}: ModalActivarFase1BProps) {
  const { currentRole, userEmail } = useAuthStore();
  const activarFase1BStore = useCasesStore((state) => state.activarFase1BStore);
  const reasignarEquipoFase1BStore = useCasesStore((state) => state.reasignarEquipoFase1BStore);

  const [usuariosSRS, setUsuariosSRS] = useState<MockUser[]>([]);
  const [lookupResult, setLookupResult] = useState<NcaLookupResult | null>(null);
  const [loadingLookup, setLoadingLookup] = useState(false);
  const [analistaEmail, setAnalistaEmail] = useState('');
  const [coordinadorEmail, setCoordinadorEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ncaCodigo = useMemo(
    () => String(casoActual.numeroNotificacionFacedra || casoActual.id || '').trim(),
    [casoActual.numeroNotificacionFacedra, casoActual.id]
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    setErrorMsg(null);
    setLoadingLookup(true);

    Promise.all([
      listarUsuarios(),
      modo === 'REASIGNAR' ? Promise.resolve(null) : consultarAnalistaPorNCA(ncaCodigo),
    ]).then(([resUsers, resNca]) => {
        if (!active) return;

        let srsList: MockUser[] = [];
        if (resUsers.success && Array.isArray(resUsers.data)) {
          srsList = (resUsers.data as MockUser[])
            .filter((u) => String(u.role).toUpperCase() === 'SECRETARIADO' && u.activo !== false)
            .sort((a, b) => {
              const score = (u: MockUser) =>
                u.subRoleSRS === 'ANALISTA' ? 0 : u.subRoleSRS === 'COORDINADOR' ? 1 : 2;
              return score(a) - score(b);
            });
          setUsuariosSRS(srsList);
        }

        setLookupResult(resNca);

        if (modo !== 'REASIGNAR' && resNca?.found && resNca.analistaEmail) {
          setAnalistaEmail(resNca.analistaEmail);
        } else {
          const defaultAnalista =
            casoActual.equipoRegulatorio?.analista?.toLowerCase() ||
            srsList.find((u) => u.subRoleSRS === 'ANALISTA')?.email?.toLowerCase() ||
            '';
          setAnalistaEmail(defaultAnalista);
        }

        const defaultCoord =
          casoActual.equipoRegulatorio?.coordinador?.toLowerCase() ||
          srsList.find((u) => u.subRoleSRS === 'COORDINADOR')?.email?.toLowerCase() ||
          (currentRole === 'SECRETARIADO' ? (userEmail || '').toLowerCase() : '') ||
          srsList[0]?.email?.toLowerCase() ||
          '';
        setCoordinadorEmail(defaultCoord);
        setLoadingLookup(false);
      }
    );

    return () => {
      active = false;
    };
  }, [open, ncaCodigo, casoActual.equipoRegulatorio, currentRole, userEmail, modo]);

  const handleConfirm = async () => {
    if (!analistaEmail.trim()) {
      setErrorMsg('Debe seleccionar un Analista Médico SRS para asignar la Fase 1B.');
      return;
    }
    if (!coordinadorEmail.trim()) {
      setErrorMsg('Debe confirmar el Coordinador Nacional / Secretariado Coordinador SRS.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const res =
      modo === 'REASIGNAR'
        ? await reasignarEquipoFase1BStore({
            idCaso: casoActual.id,
            analistaEmail: analistaEmail.trim().toLowerCase(),
            coordinadorEmail: coordinadorEmail.trim().toLowerCase(),
            apoyoEmail: casoActual.equipoRegulatorio?.apoyo || '',
          })
        : await activarFase1BStore({
            idCaso: casoActual.id,
            nca: ncaCodigo,
            analistaEmail: analistaEmail.trim().toLowerCase(),
            origenAsignacion:
              lookupResult?.found && lookupResult.analistaEmail === analistaEmail.trim().toLowerCase()
                ? 'GOOGLE_SHEETS_NCA'
                : 'MANUAL',
            coordinadorEmail: coordinadorEmail.trim().toLowerCase(),
          });
    setSubmitting(false);

    if (!res.success) {
      setErrorMsg(res.error || 'No se pudo guardar la asignación de Fase 1B.');
      return;
    }

    if (onActivated) onActivated();
    onClose();
  };

  const analistaSel = usuariosSRS.find((u) => u.email.toLowerCase() === analistaEmail.toLowerCase());
  const coordSel = usuariosSRS.find((u) => u.email.toLowerCase() === coordinadorEmail.toLowerCase());
  const hayInversionRoles =
    analistaSel?.subRoleSRS === 'COORDINADOR' || coordSel?.subRoleSRS === 'ANALISTA';

  const usuariosOrdenadosCoord = [...usuariosSRS].sort((a, b) => {
    const score = (u: MockUser) =>
      u.subRoleSRS === 'COORDINADOR' ? 0 : u.subRoleSRS === 'ANALISTA' ? 1 : 2;
    return score(a) - score(b);
  });

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'primary.main', color: 'white' }}>
        <AssignmentIndIcon />
        {modo === 'REASIGNAR'
          ? 'Cambiar Analista / Coordinador (Fase 1B)'
          : 'Activar Fase 1B: Investigación Regulatoria SRS'}
      </DialogTitle>
      <DialogContent dividers>
        <Box sx={{ mb: 2, display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
          <Chip label={`Caso: ${casoActual.id}`} size="small" color="primary" />
          <Chip label={`NCA: ${ncaCodigo}`} size="small" color="secondary" variant="outlined" />
        </Box>

        {loadingLookup ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, py: 3 }}>
            <CircularProgress size={22} />
            <Typography variant="body2" color="text.secondary">
              Consultando analista asignado en Bitácora Google Sheets SRS para NCA {ncaCodigo}...
            </Typography>
          </Box>
        ) : (
          <>
            {modo === 'REASIGNAR' ? (
              <Alert severity="info" sx={{ mb: 2 }}>
                Cambie el <strong>Analista Médico SRS</strong> o el <strong>Coordinador Nacional SRS</strong> asignados a este caso. Los avances ya guardados en Fase 1B se conservarán intactos.
              </Alert>
            ) : lookupResult?.found ? (
              <Alert severity="success" sx={{ mb: 2 }}>
                <strong>Coincidencia en Bitácora Google Sheets SRS:</strong> Analista sugerido{' '}
                <strong>{lookupResult.analistaNombre || lookupResult.analistaEmail}</strong> (
                {lookupResult.analistaEmail}). Puede confirmar o ajustar manualmente.
              </Alert>
            ) : (
              <Alert severity="info" sx={{ mb: 2 }}>
                {lookupResult?.mensaje || 'Seleccione manualmente al Analista SRS asignado al seguimiento.'}
              </Alert>
            )}

            {hayInversionRoles && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                <strong>Posible inversión de subroles:</strong> Está asignando un perfil <em>COORDINADOR</em> como Analista o un perfil <em>ANALISTA</em> como Coordinador. Verifique antes de guardar.
              </Alert>
            )}

            {errorMsg && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {errorMsg}
              </Alert>
            )}

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5, mt: 1 }}>
              <TextField
                select
                fullWidth
                size="small"
                required
                label="Secretariado Analista Asignado (Fase 1B)"
                value={analistaEmail}
                onChange={(e) => setAnalistaEmail(e.target.value)}
                helperText="Recibirá notificación por correo electrónico e in-app para gestionar las 9 secciones del Informe 1B."
              >
                {lookupResult?.found &&
                  lookupResult.analistaEmail &&
                  !usuariosSRS.some((u) => u.email.toLowerCase() === lookupResult.analistaEmail) && (
                    <MenuItem value={lookupResult.analistaEmail}>
                      {lookupResult.analistaNombre || lookupResult.analistaEmail} (Bitácora NCA)
                    </MenuItem>
                  )}
                {usuariosSRS.map((u) => (
                  <MenuItem key={u.email} value={u.email.toLowerCase()}>
                    {u.name} ({u.email}){u.subRoleSRS ? ` — ${u.subRoleSRS}` : ''}
                  </MenuItem>
                ))}
              </TextField>

              <TextField
                select
                fullWidth
                size="small"
                required
                label="Coordinador Nacional / Secretariado Coordinador (VoBo)"
                value={coordinadorEmail}
                onChange={(e) => setCoordinadorEmail(e.target.value)}
                helperText="Recibirá las solicitudes de VoBo por sección y habilitará el pase en Fase 5.2."
              >
                {usuariosOrdenadosCoord.map((u) => (
                  <MenuItem key={u.email} value={u.email.toLowerCase()}>
                    {u.name} ({u.email}){u.subRoleSRS ? ` — ${u.subRoleSRS}` : ''}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting} color="inherit">
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="secondary"
          onClick={handleConfirm}
          disabled={loadingLookup || submitting || !analistaEmail || !coordinadorEmail}
        >
          {submitting
            ? <CircularProgress size={22} />
            : modo === 'REASIGNAR'
              ? 'Guardar Cambio de Roles'
              : 'Confirmar Activación 1B y Notificar'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
