import { useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import NotificationsIcon from '@mui/icons-material/Notifications';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import ArchiveIcon from '@mui/icons-material/Archive';
import UnarchiveIcon from '@mui/icons-material/Unarchive';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import CircleIcon from '@mui/icons-material/Circle';
import InboxIcon from '@mui/icons-material/Inbox';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import {
  agruparNotificacionesPorFecha,
  contarNotificacionesPorTab,
  filtrarNotificacionesPorTab,
  type TabBandejaNotificaciones,
} from '../../utils/notificacionesHelper';
import { resolverRutaNotificacion } from '../../utils/taskEngine';

export default function BandejaNotificaciones() {
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const {
    casos,
    notificaciones,
    alternarLeidoNotificacionStore,
    archivarNotificacionStore,
    marcarTodasNotificacionesLeidasStore,
    recargarNotificacionesStore,
  } = useCasesStore();

  const [tab, setTab] = useState<TabBandejaNotificaciones>('SIN_LEER');
  const [busqueda, setBusqueda] = useState('');
  const [recargando, setRecargando] = useState(false);

  const counts = useMemo(() => contarNotificacionesPorTab(notificaciones), [notificaciones]);

  const filtradas = useMemo(
    () => filtrarNotificacionesPorTab(notificaciones, tab, busqueda),
    [notificaciones, tab, busqueda]
  );

  const grupos = useMemo(() => agruparNotificacionesPorFecha(filtradas), [filtradas]);

  const handleRecargar = async () => {
    setRecargando(true);
    try {
      await recargarNotificacionesStore();
    } finally {
      setRecargando(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 1050, margin: '0 auto', pb: 8 }}>
      {/* CABECERA */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={2}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' } }}
      >
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
            <NotificationsIcon color="primary" />
            <Typography variant="h5" color="primary" sx={{ fontWeight: 'bold' }}>
              Bandeja de Notificaciones
            </Typography>
            {counts.sinLeer > 0 && (
              <Chip label={`${counts.sinLeer} sin leer`} color="error" size="small" sx={{ fontWeight: 'bold' }} />
            )}
          </Stack>
          <Typography variant="body2" color="text.secondary">
            Historial cronológico (más recientes primero) de alertas, asignaciones y cambios en expedientes ESAVI.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon />}
            disabled={recargando}
            onClick={handleRecargar}
          >
            {recargando ? 'Actualizando...' : 'Actualizar'}
          </Button>
          <Button
            variant="contained"
            size="small"
            startIcon={<DoneAllIcon />}
            disabled={counts.sinLeer === 0}
            onClick={() => void marcarTodasNotificacionesLeidasStore()}
          >
            Marcar todas como leídas
          </Button>
        </Stack>
      </Stack>

      {/* PESTAÑAS Y BUSCADOR */}
      <Paper elevation={2} sx={{ mb: 3, borderRadius: 2, overflow: 'hidden' }}>
        <Tabs
          value={tab}
          onChange={(_, val: TabBandejaNotificaciones) => setTab(val)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ borderBottom: '1px solid', borderColor: 'divider', bgcolor: '#f8fafc' }}
        >
          <Tab
            value="SIN_LEER"
            label={`Recibidas / Sin leer (${counts.sinLeer})`}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            value="LEIDAS"
            label={`Leídas (${counts.leidas})`}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            value="TODAS"
            label={`Todas (${counts.todas})`}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
          <Tab
            value="ARCHIVADAS"
            label={`Archivadas (${counts.archivadas})`}
            sx={{ fontWeight: 600, textTransform: 'none' }}
          />
        </Tabs>

        <Box sx={{ p: 2 }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Buscar por código de expediente (ej. ESAVI-2026-015), texto o fecha..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" color="action" />
                  </InputAdornment>
                ),
              },
            }}
          />
        </Box>
      </Paper>

      {/* LISTADO AGRUPADO CRONOLÓGICAMENTE */}
      {grupos.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', bgcolor: '#fafafa' }}>
          <InboxIcon sx={{ fontSize: 44, color: 'text.disabled', mb: 1 }} />
          <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 0.5 }}>
            {busqueda.trim()
              ? 'No se encontraron notificaciones con ese filtro'
              : tab === 'SIN_LEER'
                ? 'No tienes notificaciones pendientes por leer'
                : tab === 'LEIDAS'
                  ? 'Aún no hay notificaciones leídas'
                  : tab === 'ARCHIVADAS'
                    ? 'La bandeja de archivadas está vacía'
                    : 'No tienes notificaciones registradas'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {busqueda.trim()
              ? 'Prueba limpiando la búsqueda o cambiando de pestaña.'
              : 'Cuando ocurran movimientos o asignaciones de turno en tus casos aparecerán aquí ordenados del más reciente al más antiguo.'}
          </Typography>
        </Paper>
      ) : (
        <Stack spacing={3}>
          {grupos.map(({ grupo, items }) => (
            <Box key={grupo}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ fontWeight: 'bold', textTransform: 'uppercase' }}>
                  {grupo}
                </Typography>
                <Chip label={items.length} size="small" variant="outlined" sx={{ height: 20 }} />
              </Stack>

              <Stack spacing={1.25}>
                {items.map((notif) => {
                  const destino = resolverRutaNotificacion(notif, casos, {
                    role: currentRole,
                    subRoleSRS: userSubRoleSRS,
                    userEmail,
                  });
                  const rutaExpediente = notif.id_caso ? `/caso/${notif.id_caso}` : null;
                  const mostrarVerCaso = Boolean(rutaExpediente && destino && destino !== rutaExpediente);
                  const noLeidaActiva = !notif.leido && !notif.archivada;

                  return (
                    <Paper
                      key={notif.id}
                      variant="outlined"
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        borderLeft: '5px solid',
                        borderLeftColor: noLeidaActiva ? 'primary.main' : 'divider',
                        bgcolor: noLeidaActiva ? '#eef6ff' : 'background.paper',
                      }}
                    >
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        spacing={1.5}
                        sx={{ justifyContent: 'space-between', alignItems: { xs: 'flex-start', sm: 'center' } }}
                      >
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
                            {noLeidaActiva && <CircleIcon sx={{ fontSize: 10, color: 'primary.main' }} />}
                            {notif.id_caso && (
                              <Chip
                                label={notif.id_caso}
                                size="small"
                                color="primary"
                                variant={noLeidaActiva ? 'filled' : 'outlined'}
                                sx={{ fontWeight: 'bold' }}
                              />
                            )}
                            <Chip
                              label={notif.leido ? 'Leída' : 'Sin leer'}
                              size="small"
                              color={notif.leido ? 'default' : 'info'}
                              variant="outlined"
                            />
                            {notif.archivada && (
                              <Chip label="Archivada" size="small" color="warning" variant="outlined" />
                            )}
                            <Typography variant="caption" color="text.secondary">
                              {notif.fecha}
                              {notif.fechaExacta ? ` · ${notif.fechaExacta}` : ''}
                            </Typography>
                          </Stack>

                          <Typography
                            variant="body1"
                            sx={{
                              fontWeight: noLeidaActiva ? 600 : 'normal',
                              color: 'text.primary',
                            }}
                          >
                            {notif.texto}
                          </Typography>
                        </Box>

                        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                          {destino && (
                            <Button
                              size="small"
                              variant={noLeidaActiva ? 'contained' : 'outlined'}
                              onClick={() => {
                                if (!notif.leido) {
                                  void alternarLeidoNotificacionStore(notif.id, true);
                                }
                                navigate(destino);
                              }}
                            >
                              Ir a la tarea →
                            </Button>
                          )}

                          {mostrarVerCaso && rutaExpediente && (
                            <Button
                              size="small"
                              variant="text"
                              endIcon={<OpenInNewIcon fontSize="small" />}
                              onClick={() => {
                                if (!notif.leido) {
                                  void alternarLeidoNotificacionStore(notif.id, true);
                                }
                                navigate(rutaExpediente);
                              }}
                            >
                              Ver caso
                            </Button>
                          )}

                          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

                          <Tooltip title={notif.leido ? 'Marcar como no leída' : 'Marcar como leída'}>
                            <IconButton
                              size="small"
                              onClick={() => void alternarLeidoNotificacionStore(notif.id, !notif.leido)}
                            >
                              {notif.leido ? (
                                <MarkEmailUnreadIcon fontSize="small" color="action" />
                              ) : (
                                <MarkEmailReadIcon fontSize="small" color="primary" />
                              )}
                            </IconButton>
                          </Tooltip>

                          <Tooltip title={notif.archivada ? 'Restaurar a bandeja activa' : 'Archivar notificación'}>
                            <IconButton
                              size="small"
                              onClick={() => void archivarNotificacionStore(notif.id, !notif.archivada)}
                            >
                              {notif.archivada ? (
                                <UnarchiveIcon fontSize="small" color="secondary" />
                              ) : (
                                <ArchiveIcon fontSize="small" color="action" />
                              )}
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      </Stack>
                    </Paper>
                  );
                })}
              </Stack>
            </Box>
          ))}
        </Stack>
      )}

      {tab === 'TODAS' && counts.archivadas > 0 && (
        <Alert severity="info" sx={{ mt: 3 }}>
          Tienes {counts.archivadas} notificación(es) en la pestaña <strong>Archivadas</strong>. Puedes restaurarlas cuando lo necesites.
        </Alert>
      )}
    </Box>
  );
}
