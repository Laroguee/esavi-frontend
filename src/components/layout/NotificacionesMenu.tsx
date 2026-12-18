import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  Menu,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import CircleIcon from '@mui/icons-material/Circle';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import MarkEmailUnreadIcon from '@mui/icons-material/MarkEmailUnread';
import ArchiveIcon from '@mui/icons-material/Archive';
import InboxIcon from '@mui/icons-material/Inbox';
import type { CasoESAVI, Notificacion } from '../../store/useCasesStore';
import type { SubRoleSRS } from '../../store/useAuthStore';
import {
  contarNotificacionesPorTab,
  filtrarNotificacionesPorTab,
} from '../../utils/notificacionesHelper';
import { resolverRutaNotificacion } from '../../utils/taskEngine';

type TabRapidoMenu = 'SIN_LEER' | 'LEIDAS' | 'TODAS';

export interface NotificacionesMenuProps {
  anchorEl: null | HTMLElement;
  open: boolean;
  onClose: () => void;
  notificaciones: Notificacion[];
  casos: CasoESAVI[];
  currentRole: string | null;
  userSubRoleSRS: SubRoleSRS | null;
  userEmail: string | null;
  onNavigate: (ruta: string) => void;
  onMarcarLeida: (id: string) => void;
  onAlternarLeido: (id: string, leido: boolean) => void;
  onArchivar: (id: string) => void;
  onMarcarTodasLeidas: () => void;
}

export const NotificacionesMenu: React.FC<NotificacionesMenuProps> = ({
  anchorEl,
  open,
  onClose,
  notificaciones,
  casos,
  currentRole,
  userSubRoleSRS,
  userEmail,
  onNavigate,
  onMarcarLeida,
  onAlternarLeido,
  onArchivar,
  onMarcarTodasLeidas,
}) => {
  const counts = useMemo(() => contarNotificacionesPorTab(notificaciones), [notificaciones]);
  const [tabActiva, setTabActiva] = useState<TabRapidoMenu>('SIN_LEER');

  useEffect(() => {
    if (open) {
      setTabActiva(counts.sinLeer > 0 ? 'SIN_LEER' : 'TODAS');
    }
    // Solo inicializar pestaña sugerida al abrir el menú
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const listaVisible = useMemo(
    () => filtrarNotificacionesPorTab(notificaciones, tabActiva).slice(0, 15),
    [notificaciones, tabActiva]
  );

  const totalEnTab =
    tabActiva === 'SIN_LEER'
      ? counts.sinLeer
      : tabActiva === 'LEIDAS'
        ? counts.leidas
        : counts.todas;

  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      transformOrigin={{ horizontal: 'right', vertical: 'top' }}
      anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
      slotProps={{
        paper: {
          elevation: 4,
          sx: {
            width: { xs: '92vw', sm: 410 },
            maxHeight: 520,
            mt: 1.5,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          },
        },
        list: {
          sx: {
            p: 0,
            display: 'flex',
            flexDirection: 'column',
            maxHeight: 520,
          },
        },
      }}
    >
      {/* Cabecera fija */}
      <Box
        sx={{
          px: 2,
          py: 1.25,
          bgcolor: '#f4f6f8',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 'bold' }}>
              Notificaciones
            </Typography>
            {counts.sinLeer > 0 && (
              <Chip label={`${counts.sinLeer} nuevas`} size="small" color="error" sx={{ height: 20, fontWeight: 'bold' }} />
            )}
          </Stack>
          <Button
            size="small"
            startIcon={<DoneAllIcon fontSize="small" />}
            disabled={counts.sinLeer === 0}
            onClick={onMarcarTodasLeidas}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Marcar todas
          </Button>
        </Stack>
      </Box>

      {/* Pestañas rápidas */}
      <Box sx={{ borderBottom: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Tabs
          value={tabActiva}
          onChange={(_, val: TabRapidoMenu) => setTabActiva(val)}
          variant="fullWidth"
          sx={{ minHeight: 38 }}
        >
          <Tab
            value="SIN_LEER"
            label={`Sin leer (${counts.sinLeer})`}
            sx={{ minHeight: 38, py: 0.5, fontSize: '0.78rem', textTransform: 'none', fontWeight: 600 }}
          />
          <Tab
            value="LEIDAS"
            label={`Leídas (${counts.leidas})`}
            sx={{ minHeight: 38, py: 0.5, fontSize: '0.78rem', textTransform: 'none', fontWeight: 600 }}
          />
          <Tab
            value="TODAS"
            label={`Todas (${counts.todas})`}
            sx={{ minHeight: 38, py: 0.5, fontSize: '0.78rem', textTransform: 'none', fontWeight: 600 }}
          />
        </Tabs>
      </Box>

      {/* Lista con scroll */}
      <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 160 }}>
        {listaVisible.length === 0 ? (
          <Box sx={{ py: 5, px: 3, textAlign: 'center', color: 'text.secondary' }}>
            <InboxIcon sx={{ fontSize: 36, opacity: 0.45, mb: 1 }} />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {tabActiva === 'SIN_LEER'
                ? 'Estás al día: no tienes notificaciones sin leer.'
                : tabActiva === 'LEIDAS'
                  ? 'Aún no hay notificaciones leídas.'
                  : 'No hay notificaciones activas en tu bandeja.'}
            </Typography>
          </Box>
        ) : (
          listaVisible.map((notif) => {
            const destino = resolverRutaNotificacion(notif, casos, {
              role: currentRole,
              subRoleSRS: userSubRoleSRS,
              userEmail,
            });
            const rutaFinal = destino || (notif.id_caso ? `/caso/${notif.id_caso}` : null);

            return (
              <Box key={notif.id}>
                <MenuItem
                  onClick={() => {
                    if (!notif.leido) {
                      onMarcarLeida(notif.id);
                    }
                    onClose();
                    if (rutaFinal) {
                      onNavigate(rutaFinal);
                    }
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    py: 1.25,
                    px: 1.75,
                    gap: 1.25,
                    bgcolor: notif.leido ? 'transparent' : '#eef6ff',
                    whiteSpace: 'normal',
                  }}
                >
                  <Box sx={{ mt: 0.7 }}>
                    <CircleIcon
                      sx={{ fontSize: 9, color: notif.leido ? 'transparent' : 'primary.main' }}
                    />
                  </Box>

                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    {notif.id_caso && (
                      <Chip
                        label={notif.id_caso}
                        size="small"
                        variant="outlined"
                        color="primary"
                        sx={{ height: 18, fontSize: '0.68rem', fontWeight: 'bold', mb: 0.5 }}
                      />
                    )}
                    <Typography
                      variant="body2"
                      sx={{
                        fontWeight: notif.leido ? 'normal' : 600,
                        color: 'text.primary',
                        mb: 0.5,
                        lineHeight: 1.35,
                      }}
                    >
                      {notif.texto}
                    </Typography>
                    <Stack
                      direction="row"
                      sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}
                    >
                      <Tooltip title={notif.fechaExacta || notif.fecha}>
                        <Typography variant="caption" color="text.secondary">
                          {notif.fecha}
                        </Typography>
                      </Tooltip>
                      {rutaFinal && (
                        <Typography variant="caption" color="primary.main" sx={{ fontWeight: 'bold' }}>
                          Ir a la tarea →
                        </Typography>
                      )}
                    </Stack>
                  </Box>

                  <Stack direction="column" spacing={0.25} sx={{ ml: 0.5 }}>
                    <Tooltip title={notif.leido ? 'Marcar como no leída' : 'Marcar como leída'}>
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAlternarLeido(notif.id, !notif.leido);
                        }}
                      >
                        {notif.leido ? (
                          <MarkEmailUnreadIcon fontSize="small" color="action" />
                        ) : (
                          <MarkEmailReadIcon fontSize="small" color="primary" />
                        )}
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Archivar notificación">
                      <IconButton
                        size="small"
                        onClick={(e) => {
                          e.stopPropagation();
                          onArchivar(notif.id);
                        }}
                      >
                        <ArchiveIcon fontSize="small" color="action" />
                      </IconButton>
                    </Tooltip>
                  </Stack>
                </MenuItem>
                <Divider sx={{ my: 0 }} />
              </Box>
            );
          })
        )}

        {totalEnTab > 15 && (
          <Box sx={{ px: 2, py: 1, textAlign: 'center', bgcolor: '#fafafa' }}>
            <Typography variant="caption" color="text.secondary">
              Mostrando las 15 más recientes de {totalEnTab}. Usa la bandeja completa para ver el historial.
            </Typography>
          </Box>
        )}
      </Box>

      {/* Pie fijo */}
      <Box
        sx={{
          p: 1,
          borderTop: '1px solid',
          borderColor: 'divider',
          bgcolor: '#f8fafc',
        }}
      >
        <Button
          fullWidth
          size="small"
          variant="text"
          onClick={() => {
            onClose();
            onNavigate('/notificaciones');
          }}
          sx={{ fontWeight: 'bold', textTransform: 'none' }}
        >
          Ver bandeja completa{counts.archivadas > 0 ? ` (${counts.archivadas} archivadas)` : ''}
        </Button>
      </Box>
    </Menu>
  );
};
