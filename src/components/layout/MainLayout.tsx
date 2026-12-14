import { useState, useEffect, useCallback } from 'react';
import { 
  Box, AppBar, Toolbar, Typography, Drawer, List, ListItem, ListItemButton, 
  ListItemIcon, ListItemText, Select, MenuItem, FormControl, ListSubheader, 
  Badge, IconButton, Menu, Divider, Button, useTheme, useMediaQuery,
  Snackbar, Alert, Dialog, DialogTitle, DialogContent, DialogActions, LinearProgress
} from '@mui/material';
import { Outlet, useNavigate } from 'react-router-dom';
import HealthAndSafetyIcon from '@mui/icons-material/HealthAndSafety';
import DashboardIcon from '@mui/icons-material/Dashboard';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import SearchIcon from '@mui/icons-material/Search';
import GavelIcon from '@mui/icons-material/Gavel';
import NotificationsIcon from '@mui/icons-material/Notifications';
import CircleIcon from '@mui/icons-material/Circle';
import LogoutIcon from '@mui/icons-material/Logout';
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts';
import MenuIcon from '@mui/icons-material/Menu';
import VpnKeyIcon from '@mui/icons-material/VpnKey';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CambioClaveModal from '../auth/CambioClaveModal';
import { useIdleTimeout } from '../../hooks/useIdleTimeout';
import { useAuthStore, type Role } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { useCatalogStore } from '../../store/useCatalogStore';
import { listarEstablecimientos } from '../../services/adminService';
import { useContentProtection } from '../../hooks/useContentProtection';
import WatermarkOverlay from '../security/WatermarkOverlay';
import SecurityShield from '../security/SecurityShield';
import NetworkStatusBadge from '../offline/NetworkStatusBadge';

const drawerWidth = 260;

export default function MainLayout() {
  const navigate = useNavigate();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [securityAlert, setSecurityAlert] = useState<string | null>(null);
  const [openCambioClave, setOpenCambioClave] = useState(false);

  // Manejador de intentos de violación de seguridad (DLP)
  const handleSecurityViolation = useCallback((type: string) => {
    if (type === 'copy' || type === 'cut') {
      setSecurityAlert('Acción protegida: La copia directa de datos del expediente está restringida por confidencialidad médica.');
    } else if (type === 'print') {
      setSecurityAlert('La impresión directa del navegador (Ctrl+P) está deshabilitada por seguridad. Utilice los botones de exportación oficial.');
    } else if (type === 'devtools' || type === 'source') {
      setSecurityAlert('Las herramientas de inspección están inhabilitadas en este entorno clínico seguro.');
    } else if (type === 'contextmenu') {
      setSecurityAlert('El menú contextual está restringido en áreas de lectura clínica.');
    }
  }, []);

  // Hook central de protección contra capturas/copia
  const { isShieldActive, dismissShield } = useContentProtection({
    enabled: true,
    enableKeyboardBlock: true,
    enableContextMenuBlock: true,
    enableBlurOnFocusLoss: false, // Relajado para permitir trabajo médico fluido en doble pantalla o visores PDF paralelos
    blurDebounceMs: 250,
    onViolation: handleSecurityViolation
  });

  // Se extrae la función logout del store global
  const { currentRole, userSubRoleSRS, userName, logout, setRole } = useAuthStore();

  // Función para manejar el Cierre de Sesión
  const handleLogout = useCallback(() => {
    logout();
    navigate('/login');
  }, [logout, navigate]);

  // Cierre automático por inactividad (15 min + 60s de advertencia)
  const { isWarningOpen, secondsRemaining, stayActive } = useIdleTimeout({
    enabled: true,
    idleTimeMs: 15 * 60 * 1000,
    warningTimeSec: 60,
    onTimeout: handleLogout
  });

  // --- CONEXIÓN AL STORE CENTRAL DE CASOS ---
  const { notificaciones, marcarNotificacionLeidaStore, cargarDatosBackend } = useCasesStore();

  // --- CONEXIÓN AL STORE DE CATÁLOGOS ---
  const { setEstablecimientos } = useCatalogStore();

  useEffect(() => {
    let active = true;
    async function inicializarContexto() {
      // Garantizar carga previa del catálogo SNIS antes de filtrar casos por macro-institución
      const res = await listarEstablecimientos();
      if (active && res.success && res.data) {
        setEstablecimientos(res.data as any);
      }
      if (active) {
        await cargarDatosBackend();
      }
    }
    inicializarContexto();
    return () => { active = false; };
  }, [setEstablecimientos, cargarDatosBackend, currentRole]);

  // --- ESTADOS PARA EL MENÚ DE NOTIFICACIONES ---
  const [anchorElNotif, setAnchorElNotif] = useState<null | HTMLElement>(null);
  const openNotifMenu = Boolean(anchorElNotif);

  const handleOpenNotif = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorElNotif(event.currentTarget);
  };

  const handleCloseNotif = () => {
    setAnchorElNotif(null);
  };

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  // Calcula cuántas notificaciones no están leídas desde el Store
  const notificacionesNoLeidas = notificaciones.filter(n => !n.leido).length;

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: '#f5f5f5' }}>
      {/* ================= BARRA SUPERIOR ================= */}
      <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { md: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <HealthAndSafetyIcon sx={{ mr: 2, fontSize: 32, display: { xs: 'none', sm: 'block' } }} />
          <Box sx={{ flexGrow: 1 }}>
            <Typography variant="h6" noWrap component="div" sx={{ lineHeight: 1.2 }}>
              Sistema de Notificación ESAVI
            </Typography>
            <Typography variant="caption" sx={{ color: 'secondary.main', fontWeight: 'bold' }}>
              El Salvador
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 } }}>
            {/* INDICADOR DE CONECTIVIDAD Y GESTOR OFFLINE */}
            <NetworkStatusBadge />

            {/* IDENTIFICACIÓN DE USUARIO (Reemplazo del simulador) */}
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 1, mr: 1, ml: 1 }}>
              <Typography variant="body2" sx={{ color: 'white', fontWeight: 'bold' }}>
                Hola, {userName || 'Usuario'}
                {currentRole === 'SECRETARIADO' && userSubRoleSRS ? ` (${userSubRoleSRS})` : ''}
              </Typography>
            </Box>

            {/* CAMPANITA DE NOTIFICACIONES */}
            <IconButton color="inherit" onClick={handleOpenNotif} id="btn-notificaciones">
              <Badge badgeContent={notificacionesNoLeidas} color="error">
                <NotificationsIcon />
              </Badge>
            </IconButton>

            {/* BOTÓN DE CAMBIAR CONTRASEÑA */}
            <IconButton color="inherit" onClick={() => setOpenCambioClave(true)} title="Cambiar mi contraseña">
              <VpnKeyIcon />
            </IconButton>

            {/* BOTÓN DE CERRAR SESIÓN */}
            <IconButton color="inherit" onClick={handleLogout} title="Cerrar Sesión">
              <LogoutIcon />
            </IconButton>

            {/* MENÚ DESPLEGABLE DE NOTIFICACIONES */}
            <Menu
              anchorEl={anchorElNotif}
              open={openNotifMenu}
              onClose={handleCloseNotif}
              slotProps={{
                paper: {
                  elevation: 3,
                  sx: { width: 350, maxHeight: 400, mt: 1.5, overflowY: 'auto' }
                }
              }}
              transformOrigin={{ horizontal: 'right', vertical: 'top' }}
              anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            >
              <Box sx={{ px: 2, py: 1.5, bgcolor: '#f4f6f8', borderBottom: '1px solid #e0e0e0' }}>
                <Typography variant="subtitle1" color="primary" sx={{ fontWeight: 'bold' }}>Notificaciones Recientes</Typography>
              </Box>
              
              {notificaciones.map((notif) => (
                <Box key={notif.id}>
                  <MenuItem 
                    onClick={() => {
                      marcarNotificacionLeidaStore(notif.id);
                    }} 
                    sx={{ 
                      display: 'flex', alignItems: 'flex-start', py: 1.5, px: 2, gap: 1.5,
                      bgcolor: notif.leido ? 'transparent' : '#e3f2fd',
                      whiteSpace: 'normal' // Permite que el texto baje de línea si es largo
                    }}
                  >
                    <Box sx={{ mt: 0.5 }}>
                      <CircleIcon sx={{ fontSize: 10, color: notif.leido ? 'transparent' : 'primary.main' }} />
                    </Box>
                    <Box>
                      <Typography variant="body2" sx={{ fontWeight: notif.leido ? 'normal' : 'bold', color: 'text.primary', mb: 0.5 }}>
                        {notif.texto}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {notif.fecha}
                      </Typography>
                    </Box>
                  </MenuItem>
                  <Divider sx={{ my: 0 }} />
                </Box>
              ))}

              <Box sx={{ textAlign: 'center', p: 1 }}>
                <Button size="small" color="primary" onClick={handleCloseNotif}>Ver Todas</Button>
              </Box>
            </Menu>

          </Box>
        </Toolbar>
      </AppBar>

      {/* ================= MENÚ LATERAL ================= */}
      <Box component="nav" sx={{ width: { md: drawerWidth }, flexShrink: { md: 0 } }}>
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{ keepMounted: true }}
          sx={{
            display: { xs: 'block', md: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          <Toolbar />
          <Box sx={{ overflow: 'auto', mt: 2 }}>
          <List>
            <ListItem disablePadding>
              <ListItemButton onClick={() => navigate(currentRole === 'COMITE_EXTERNO' ? '/bandeja-comite' : '/')}>
                <ListItemIcon><DashboardIcon color="primary" /></ListItemIcon>
                <ListItemText primary="Bandeja de Casos" />
              </ListItemButton>
            </ListItem>

            {/* REGLA: MÓDULO DE ADMINISTRACIÓN (Exclusivo Secretariado Técnico) */}
            {currentRole === 'SECRETARIADO' && (
              <ListItem disablePadding>
                <ListItemButton onClick={() => navigate('/administracion')}>
                  <ListItemIcon><ManageAccountsIcon color="primary" /></ListItemIcon>
                  <ListItemText primary="Panel de Administración" />
                </ListItemButton>
              </ListItem>
            )}

            {/* REGLA: SOLO EL ESAVI INSTITUCIONAL CREA EL CASO */}
            {currentRole === 'ESAVI_INSTITUCIONAL' && (
              <ListItem disablePadding>
                <ListItemButton onClick={() => navigate('/notificacion-inicial')}>
                  <ListItemIcon><AddCircleIcon color="secondary" /></ListItemIcon>
                  <ListItemText primary="Notificar ESAVI (Fase 1)" />
                </ListItemButton>
              </ListItem>
            )}

            {/* REGLA: LOS LOCALES VEN EL BOTÓN DE CAMPO */}
            {currentRole?.includes('LOCAL') && (
              <ListItem disablePadding>
                <ListItemButton onClick={() => navigate('/trabajo-campo')}>
                  <ListItemIcon><SearchIcon color="secondary" /></ListItemIcon>
                  <ListItemText primary="Mi Trabajo de Campo" />
                </ListItemButton>
              </ListItem>
            )}

            {/* REGLA: EL COMITÉ VE LOS DICTÁMENES */}
            {currentRole === 'COMITE_EXTERNO' && (
              <ListItem disablePadding>
                <ListItemButton onClick={() => navigate('/comite-causalidad')}>
                  <ListItemIcon><GavelIcon color="secondary" /></ListItemIcon>
                  <ListItemText primary="Dictámenes Causalidad" />
                </ListItemButton>
              </ListItem>
            )}
          </List>

          <Divider sx={{ my: 2 }} />
          <List>
            <ListItem disablePadding>
              <ListItemButton onClick={handleLogout}>
                <ListItemIcon><LogoutIcon color="error" /></ListItemIcon>
                <ListItemText primary="Cerrar Sesión" sx={{ color: 'error.main' }} />
              </ListItemButton>
            </ListItem>
          </List>
        </Box>
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', md: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          open
        >
          <Toolbar /> 
          <Box sx={{ overflow: 'auto', mt: 2 }}>
            <List>
              <ListItem disablePadding>
                <ListItemButton onClick={() => navigate(currentRole === 'COMITE_EXTERNO' ? '/bandeja-comite' : '/')}>
                  <ListItemIcon><DashboardIcon color="primary" /></ListItemIcon>
                  <ListItemText primary="Bandeja de Casos" />
                </ListItemButton>
              </ListItem>

              {currentRole === 'SECRETARIADO' && (
                <ListItem disablePadding>
                  <ListItemButton onClick={() => navigate('/administracion')}>
                    <ListItemIcon><ManageAccountsIcon color="primary" /></ListItemIcon>
                    <ListItemText primary="Panel de Administración" />
                  </ListItemButton>
                </ListItem>
              )}

              {currentRole === 'ESAVI_INSTITUCIONAL' && (
                <ListItem disablePadding>
                  <ListItemButton onClick={() => navigate('/notificacion-inicial')}>
                    <ListItemIcon><AddCircleIcon color="secondary" /></ListItemIcon>
                    <ListItemText primary="Notificar ESAVI (Fase 1)" />
                  </ListItemButton>
                </ListItem>
              )}

              {currentRole?.includes('LOCAL') && (
                <ListItem disablePadding>
                  <ListItemButton onClick={() => navigate('/trabajo-campo')}>
                    <ListItemIcon><SearchIcon color="secondary" /></ListItemIcon>
                    <ListItemText primary="Mi Trabajo de Campo" />
                  </ListItemButton>
                </ListItem>
              )}

              {currentRole === 'COMITE_EXTERNO' && (
                <ListItem disablePadding>
                  <ListItemButton onClick={() => navigate('/comite-causalidad')}>
                    <ListItemIcon><GavelIcon color="secondary" /></ListItemIcon>
                    <ListItemText primary="Dictámenes Causalidad" />
                  </ListItemButton>
                </ListItem>
              )}
            </List>

            {/* BOTÓN CERRAR SESIÓN EN SIDEBAR (Solo visible en pantallas pequeñas si no caben arriba, pero se deja por consistencia) */}
            <Divider sx={{ my: 2 }} />
            <List>
              <ListItem disablePadding sx={{ display: { sm: 'none' } }}>
                <ListItemButton onClick={handleLogout}>
                  <ListItemIcon><LogoutIcon color="error" /></ListItemIcon>
                  <ListItemText primary="Cerrar Sesión" sx={{ color: 'error.main' }} />
                </ListItemButton>
              </ListItem>
            </List>
          </Box>
        </Drawer>
      </Box>

      {/* ================= CONTENIDO PRINCIPAL ================= */}
      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 4 }, width: { xs: '100%', md: `calc(100% - ${drawerWidth}px)` } }}>
        <Toolbar /> 
        <Typography variant="overline" color="secondary" sx={{ fontWeight: 'bold' }}>
          PERFIL ACTIVO: {currentRole?.replace(/_/g, ' ')}
        </Typography>
        <Box sx={{ mt: 2 }}><Outlet /></Box>
      </Box>

      {/* ================= CAPA DE PROTECCIÓN Y SEGURIDAD FORENSE ================= */}
      {/* 1. Marca de agua dinámica con identidad del usuario en tiempo real */}
      <WatermarkOverlay />

      {/* 2. Escudo de desenfoque al perder foco o activar herramienta de recortes */}
      <SecurityShield active={isShieldActive} onDismiss={dismissShield} />

      {/* 3. Notificación de advertencia al intentar realizar acciones restringidas */}
      <Snackbar
        open={Boolean(securityAlert)}
        autoHideDuration={4000}
        onClose={() => setSecurityAlert(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert 
          onClose={() => setSecurityAlert(null)} 
          severity="warning" 
          variant="filled" 
          sx={{ width: '100%', boxShadow: 4, fontWeight: 500 }}
        >
          {securityAlert}
        </Alert>
      </Snackbar>

      {/* MODAL PARA CAMBIO DE CONTRASEÑA AUTOSERVICIO */}
      <CambioClaveModal open={openCambioClave} onClose={() => setOpenCambioClave(false)} />

      {/* MODAL DE ADVERTENCIA POR INACTIVIDAD DE SESIÓN */}
      <Dialog open={isWarningOpen} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 'bold', color: 'warning.dark' }}>
          <AccessTimeIcon color="warning" /> Sesión por expirar
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Por seguridad de los datos clínicos, tu sesión se cerrará automáticamente por inactividad en{' '}
            <strong>{secondsRemaining} segundos</strong>.
          </Typography>
          <LinearProgress
            variant="determinate"
            value={(secondsRemaining / 60) * 100}
            color="warning"
            sx={{ height: 8, borderRadius: 4 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleLogout} color="error" variant="outlined">
            Cerrar Sesión Ahora
          </Button>
          <Button onClick={stayActive} color="primary" variant="contained" autoFocus>
            Continuar Sesión
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}