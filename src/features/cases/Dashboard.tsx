import { useEffect, useMemo, useState } from 'react';
import { Alert, Box, Button, Checkbox, Typography, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Chip, Grid, TextField, MenuItem, InputAdornment, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, IconButton, Tooltip, Tabs, Tab, ToggleButton, ToggleButtonGroup, Stack, Divider } from '@mui/material';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import BubbleChartIcon from '@mui/icons-material/BubbleChart';
import SearchIcon from '@mui/icons-material/Search';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import DeleteIcon from '@mui/icons-material/Delete';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import ArchiveIcon from '@mui/icons-material/Archive';
import ViewAgendaIcon from '@mui/icons-material/ViewAgenda';
import TableRowsIcon from '@mui/icons-material/TableRows';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
dayjs.extend(customParseFormat);
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore, type CasoESAVI } from '../../store/useCasesStore';
import { getWorkflowMeta } from '../../config/workflowConfig';
import { detectarAlertasConglomerados, type AlertaConglomeradoSugerida, type Conglomerado } from '../../utils/clusterDetector';
import { calcularSLAsPOE } from '../../utils/slaCalculator';
import { evaluarParticipacionUsuario } from '../../utils/taskEngine';
import ModalConglomerado from './ModalConglomerado';

// Se eliminan los mocks. Ahora todo viene del Store (casosGlobales)

export default function Dashboard() {
  const navigate = useNavigate();
  const { currentRole, userSubRoleSRS, userInstitucionMacro, userEmail } = useAuthStore();
  const { eliminarCasoStore, quitarCasoDeConglomeradoStore, eliminarConglomeradoStore } = useCasesStore();

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [caseToDelete, setCaseToDelete] = useState<string | null>(null);
  const [selectedCaseIds, setSelectedCaseIds] = useState<string[]>([]);
  const [filtroCluster, setFiltroCluster] = useState('Todos');
  const [tabParticipacion, setTabParticipacion] = useState<0 | 1 | 2>(0);
  const [vistaModo, setVistaModo] = useState<'TAREAS' | 'TABLA'>('TAREAS');
  const [clusterModalOpen, setClusterModalOpen] = useState(false);
  const [clusterModalModo, setClusterModalModo] = useState<'INSTITUCIONAL' | 'SECRETARIADO'>('INSTITUCIONAL');
  const [clusterModalCasos, setClusterModalCasos] = useState<CasoESAVI[]>([]);
  const [clusterModalAlerta, setClusterModalAlerta] = useState<AlertaConglomeradoSugerida | null>(null);
  const [openGestionClusters, setOpenGestionClusters] = useState(false);
  const [confirmClusterAction, setConfirmClusterAction] = useState<
    | { tipo: 'QUITAR_CASO'; cluster: Conglomerado; idCaso: string }
    | { tipo: 'ELIMINAR_CLUSTER'; cluster: Conglomerado }
    | null
  >(null);
  const [procesandoCluster, setProcesandoCluster] = useState(false);

  const handleDeleteClick = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setCaseToDelete(id);
    setOpenDeleteDialog(true);
  };

  const confirmDelete = async () => {
    if (caseToDelete) {
      await eliminarCasoStore(caseToDelete);
    }
    setOpenDeleteDialog(false);
    setCaseToDelete(null);
  };

  // --- TRAEMOS LOS CASOS Y CONGLOMERADOS DEL STORE ---
  const casosGlobales = useCasesStore((state) => state.casos);
  const conglomerados = useCasesStore((state) => state.conglomerados);
  const conglomeradosActivos = useMemo(
    () => conglomerados.filter((c) => c.estado !== 'CERRADO'),
    [conglomerados]
  );

  const isSecretariado = currentRole === 'SECRETARIADO';
  const isSecretariadoApoyo = isSecretariado && userSubRoleSRS === 'APOYO';
  const isEsaviInstitucional = currentRole === 'ESAVI_INSTITUCIONAL';
  const canMultiSelectCluster = isSecretariado && !isSecretariadoApoyo;
  const canGestionarClusters = isEsaviInstitucional || canMultiSelectCluster;

  useEffect(() => {
    if (isSecretariadoApoyo || ['OBSERVADOR_EPIDEMIO', 'OBSERVADOR_INMUNO'].includes(currentRole || '')) {
      setTabParticipacion(2);
    }
  }, [currentRole, isSecretariadoApoyo]);

  const ejecutarConfirmacionCluster = async () => {
    if (!confirmClusterAction) return;
    setProcesandoCluster(true);
    if (confirmClusterAction.tipo === 'QUITAR_CASO') {
      const res = await quitarCasoDeConglomeradoStore({
        idCluster: confirmClusterAction.cluster.idCluster,
        idCaso: confirmClusterAction.idCaso,
      });
      if (res.success && res.clusterEliminado && filtroCluster === confirmClusterAction.cluster.idCluster) {
        setFiltroCluster('Todos');
      }
    } else {
      const res = await eliminarConglomeradoStore(confirmClusterAction.cluster.idCluster);
      if (res.success && filtroCluster === confirmClusterAction.cluster.idCluster) {
        setFiltroCluster('Todos');
      }
    }
    setProcesandoCluster(false);
    setConfirmClusterAction(null);
  };

  // =========================================================================
  // ESTADOS PARA FILTROS DE BÚSQUEDA
  // =========================================================================
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('Todos');
  const [filtroRiesgo, setFiltroRiesgo] = useState('Todos');

  // =========================================================================
  // CONTROL DE ACCESO (RBAC - Redirección Automática)
  // =========================================================================
  useEffect(() => {
    if (!currentRole) return;
    
    // Si es Comité Externo, va a su bandeja limpia
    if (currentRole === 'COMITE_EXTERNO') {
      navigate('/bandeja-comite', { replace: true });
    }
    // Si es personal Local/Operativo, va a su panel de campo
    else if (['ESAVI_LOCAL', 'INMUNO_LOCAL', 'EPIDEMIO_LOCAL'].includes(currentRole)) {
      navigate('/trabajo-campo', { replace: true });
    }
  }, [currentRole, navigate]);

  const parseDate = (dateStr: string) => {
    // Intentar parsear el formato DD/MM/YYYY HH:mm A primero
    let parsed = dayjs(dateStr, "DD/MM/YYYY hh:mm A", true);
    if (!parsed.isValid()) parsed = dayjs(dateStr, "DD/MM/YYYY HH:mm A", true);
    if (!parsed.isValid()) parsed = dayjs(dateStr);
    return parsed;
  };

  const getSLAStatus = (caso: any) => {
    if (getWorkflowMeta(caso.estadoFlujo).esFinalizado) {
      const cierreLog = caso.historial_cambios?.find((h: any) => ['DICTAMINADO', 'CERRADO_DICTAMINADO', 'CERRADO_DIRECTO', 'CERRADO'].includes(h.accion));
      if (cierreLog) {
        const horas = parseDate(cierreLog.fecha).diff(parseDate(caso.fecha), 'hour');
        return { label: `Cerrado en ${horas}h`, color: 'success', rowColor: 'inherit' };
      }
      return { label: `Cerrado`, color: 'success', rowColor: 'inherit' };
    }
    
    // Determinar desde cuándo empezar a contar el SLA
    let fechaInicioSLA = caso.fecha;
    let titulo = '';
    
    // Si el caso ya está en manos del ERR, contar desde el momento de asignación
    if (['EN_INVESTIGACION', 'DEVUELTO_A_ERR', 'ASIGNADO_A_ERR'].includes(caso.estadoFlujo)) {
      // Buscar el log que indica asignación al ERR o devolución
      const asignacionLog = caso.historial_cambios?.slice().reverse().find((h: any) => 
        h.accion.includes('asignado') || h.accion.includes('devuelto al ERR') || h.accion.includes('investigación') || h.accion.includes('ERR')
      );
      if (asignacionLog) {
        fechaInicioSLA = asignacionLog.fecha;
        titulo = ' (ERR)';
      }
    }

    const horas = dayjs().diff(parseDate(fechaInicioSLA), 'hour');
    if (horas > 24) return { label: `Vencido${titulo} (${horas}h)`, color: 'error', rowColor: '#ffebee' };
    if (horas > 20) return { label: `Por vencer${titulo} (${horas}h)`, color: 'warning', rowColor: '#fff8e1' };
    return { label: `A tiempo${titulo} (${horas}h)`, color: 'success', rowColor: 'inherit' };
  };

  // =========================================================================
  // LÓGICA DE FILTRADO (FRONTEND)
  // =========================================================================
  const casosPendientes = casosGlobales.filter((c) => c.estadoFlujo === 'NUEVO' || c.estadoFlujo === 'NORMAL');
  const casosActivos = casosGlobales.filter((c) => c.estadoFlujo !== 'NUEVO' && c.estadoFlujo !== 'NORMAL');

  const alertasConglomerados = useMemo(() => {
    if (!canGestionarClusters) return [];
    return detectarAlertasConglomerados(casosGlobales, conglomeradosActivos, 30);
  }, [canGestionarClusters, casosGlobales, conglomeradosActivos]);

  const abrirClusterDesdeAlerta = (alerta: AlertaConglomeradoSugerida) => {
    setClusterModalModo(isSecretariado ? 'SECRETARIADO' : 'INSTITUCIONAL');
    setClusterModalCasos(alerta.casos);
    setClusterModalAlerta(alerta);
    setClusterModalOpen(true);
  };

  const abrirClusterManualCaso = (e: React.MouseEvent, caso: CasoESAVI) => {
    e.stopPropagation();
    setClusterModalModo('INSTITUCIONAL');
    setClusterModalCasos([caso]);
    setClusterModalAlerta(null);
    setClusterModalOpen(true);
  };

  const abrirClusterMultiSecretariado = () => {
    const elegidos = casosActivos.filter((c) => selectedCaseIds.includes(c.id));
    if (elegidos.length === 0) return;
    setClusterModalModo('SECRETARIADO');
    setClusterModalCasos(elegidos);
    setClusterModalAlerta(null);
    setClusterModalOpen(true);
  };

  const toggleSeleccionCaso = (e: React.MouseEvent, idCaso: string) => {
    e.stopPropagation();
    setSelectedCaseIds((prev) =>
      prev.includes(idCaso) ? prev.filter((id) => id !== idCaso) : [...prev, idCaso]
    );
  };

  const casosFiltrados = useMemo(
    () =>
      casosActivos.filter((caso) => {
        const matchesSearch =
          caso.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
          caso.paciente.toLowerCase().includes(searchTerm.toLowerCase());

        const meta = getWorkflowMeta(caso.estadoFlujo);
        const matchesEstado = filtroEstado === 'Todos' || meta.filtroGrupo === filtroEstado;
        const matchesRiesgo = filtroRiesgo === 'Todos' || caso.riesgo === filtroRiesgo;
        const matchesCluster = filtroCluster === 'Todos' || (caso.clusterIds || []).includes(filtroCluster);

        return matchesSearch && matchesEstado && matchesRiesgo && matchesCluster;
      }),
    [casosActivos, searchTerm, filtroEstado, filtroRiesgo, filtroCluster]
  );

  const evaluacionesPorCaso = useMemo(
    () =>
      casosFiltrados.map((caso) => ({
        caso,
        evalTask: evaluarParticipacionUsuario(caso, {
          role: currentRole,
          subRoleSRS: userSubRoleSRS,
          userEmail,
        }),
      })),
    [casosFiltrados, currentRole, userSubRoleSRS, userEmail]
  );

  const casosMiAccion = useMemo(
    () => evaluacionesPorCaso.filter((x) => x.evalTask.participacion === 'MI_ACCION'),
    [evaluacionesPorCaso]
  );
  const casosEnEspera = useMemo(
    () => evaluacionesPorCaso.filter((x) => x.evalTask.participacion === 'EN_ESPERA'),
    [evaluacionesPorCaso]
  );
  const casosInformativos = useMemo(
    () => evaluacionesPorCaso.filter((x) => x.evalTask.participacion === 'INFORMATIVO'),
    [evaluacionesPorCaso]
  );

  const listaTabActiva =
    tabParticipacion === 0 ? casosMiAccion : tabParticipacion === 1 ? casosEnEspera : casosInformativos;

  const getEstadoChipProps = (estadoFlujo: string) => {
    const meta = getWorkflowMeta(estadoFlujo);
    if (meta.esDevolucion) {
      return { label: meta.chipLabel, color: 'error' as const, icon: <WarningAmberIcon fontSize="small" /> };
    }
    if (meta.chipBg) {
      return { label: meta.chipLabel, sx: { bgcolor: meta.chipBg, color: 'white' } };
    }
    return { label: meta.chipLabel, color: (meta.chipColor || 'default') as any };
  };

  const getFaseName = (estadoFlujo: string) => getWorkflowMeta(estadoFlujo).faseLabel;

  return (
    <Box sx={{ maxWidth: 1200, margin: 'auto' }}>
      
      <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, justifyContent: 'space-between', alignItems: { xs: 'flex-start', md: 'center' }, gap: 2, mb: 4 }}>
        <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold' }}>
          Bandeja Central de Casos
        </Typography>
        
        {/* BOTÓN CONDICIONAL: Solo el ESAVI Institucional puede notificar desde aquí */}
        {currentRole === 'ESAVI_INSTITUCIONAL' && (
          <Button variant="contained" color="secondary" size="large" onClick={() => navigate('/notificacion-inicial')}>
            + Registrar Notificación ESAVI
          </Button>
        )}
      </Box>

      {/* TABLA 1: PENDIENTES */}
      <Typography variant="h6" color="warning.dark" sx={{ mb: 2, fontWeight: 'bold' }}>⏳ Notificaciones Pendientes de Oficializar</Typography>
      <TableContainer component={Paper} elevation={2} sx={{ mb: 5, borderLeft: '5px solid', borderColor: 'warning.main', overflowX: 'auto' }}>
        <Table sx={{ minWidth: 700 }}>
          <TableHead sx={{ backgroundColor: '#fff8e1' }}>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold' }}>ID Local</TableCell>
              <TableCell sx={{ fontWeight: 'bold' }}>Paciente</TableCell>
              <TableCell sx={{ fontWeight: 'bold' }}>Establecimiento</TableCell>
              <TableCell sx={{ fontWeight: 'bold' }}>Acción</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {casosPendientes.length > 0 ? (
              casosPendientes.map((caso) => (
                <TableRow key={caso.id} hover onClick={() => navigate(`/caso/${caso.id}`)} sx={{ cursor: 'pointer' }}>
                  <TableCell>{caso.id}</TableCell>
                  <TableCell>{caso.paciente}</TableCell>
                  <TableCell>{caso.establecimiento}</TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      <Chip label="Oficializar" color="warning" size="small" variant="outlined" />
                      {currentRole === 'ESAVI_INSTITUCIONAL' && (
                        <IconButton size="small" color="error" onClick={(e) => handleDeleteClick(e, caso.id)}>
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      )}
                    </Box>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} align="center" sx={{ py: 3 }}>
                  <Typography variant="body2" color="text.secondary">
                    No hay casos pendientes de oficializar.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* ALERTAS AUTOMÁTICAS DE CONGLOMERADOS (LOTE + EVENTO <= 30 DÍAS) */}
      {alertasConglomerados.length > 0 && (
        <Alert severity="warning" icon={<BubbleChartIcon />} sx={{ mb: 4, borderLeft: '5px solid #ed6c02' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
            Alertas de Posible Conglomerado Detectadas ({alertasConglomerados.length})
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {alertasConglomerados.map((alerta) => (
              <Box key={alerta.key} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, bgcolor: 'rgba(255,255,255,0.6)', p: 1, borderRadius: 1 }}>
                <Typography variant="body2">
                  <strong>{alerta.casos.length} casos</strong> ({alerta.rangoDias} días) — Lote <strong>{alerta.lote}</strong> · Evento <strong>{alerta.eventoPrincipal}</strong> · Distintivo sugerido: <strong>{alerta.distintivoPropuesto}</strong>
                </Typography>
                <Button size="small" variant="contained" color="warning" onClick={() => abrirClusterDesdeAlerta(alerta)}>
                  Confirmar y Marcar Clúster
                </Button>
              </Box>
            ))}
          </Box>
        </Alert>
      )}

      {/* =========================================================================
          BARRA DE HERRAMIENTAS: BÚSQUEDA Y FILTROS
      ========================================================================= */}
      <Typography variant="h6" color="primary" sx={{ mb: 2, fontWeight: 'bold' }}>📂 Casos Oficializados Activos</Typography>
      
      <Paper elevation={2} sx={{ p: 2, mb: 3, bgcolor: '#f4f6f8' }}>
        <Grid container spacing={2} sx={{ alignItems: 'center' }}>
          <Grid size={{ xs: 12, md: conglomeradosActivos.length > 0 ? 4 : 6 }}>
            <TextField
              fullWidth
              size="small"
              placeholder="Buscar por ID de Caso o Nombre del Paciente..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon color="action" />
                    </InputAdornment>
                  ),
                  sx: { bgcolor: 'white' }
                }
              }}
            />
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Fase del Caso"
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              sx={{ bgcolor: 'white' }}
            >
              <MenuItem value="Todos">Todas las Fases</MenuItem>
              <MenuItem value="Fase 1A: Información General">Fase 1A: Información General</MenuItem>
              <MenuItem value="Fase 2: Evaluación">Fase 2: Evaluación Riesgo</MenuItem>
              <MenuItem value="Fase 3: Asignación ERR">Fase 3: Asignación ERR</MenuItem>
              <MenuItem value="Fase 4: Investigación">Fase 4: Trabajo de Campo</MenuItem>
              <MenuItem value="Fase 5: Control de Calidad y Cierre">Fase 5: Control Calidad y Cierre</MenuItem>
              <MenuItem value="Fase 6: Evaluación CONAFAV">Fase 6: Evaluación CONAFAV</MenuItem>
              <MenuItem value="Fase 7: Toma de Decisiones SRS">Fase 7: Toma Decisiones SRS</MenuItem>
              <MenuItem value="Fase 8: Seguimiento">Fase 8: Seguimiento</MenuItem>
              <MenuItem value="Fase 9: Validación de Cierre">Fase 9: Validación Cierre</MenuItem>
              <MenuItem value="Cerrado">Casos Cerrados</MenuItem>
            </TextField>
          </Grid>
          <Grid size={{ xs: 12, md: 3 }}>
            <TextField
              select
              fullWidth
              size="small"
              label="Nivel de Riesgo"
              value={filtroRiesgo}
              onChange={(e) => setFiltroRiesgo(e.target.value)}
              sx={{ bgcolor: 'white' }}
            >
              <MenuItem value="Todos">Todos los Riesgos</MenuItem>
              <MenuItem value="RIESGO BAJO">Riesgo Bajo (Local)</MenuItem>
              <MenuItem value="RIESGO MODERADO">Riesgo Moderado (Dept.)</MenuItem>
              <MenuItem value="RIESGO ALTO">Riesgo Alto (Regional)</MenuItem>
              <MenuItem value="RIESGO CRÍTICO">Riesgo Crítico (Nacional)</MenuItem>
            </TextField>
          </Grid>
          {conglomeradosActivos.length > 0 && (
            <Grid size={{ xs: 12, md: 2 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="Clúster"
                value={filtroCluster}
                onChange={(e) => setFiltroCluster(e.target.value)}
                sx={{ bgcolor: 'white' }}
              >
                <MenuItem value="Todos">Todos</MenuItem>
                {conglomeradosActivos.map((cl) => (
                  <MenuItem key={cl.idCluster} value={cl.idCluster}>{cl.distintivo}</MenuItem>
                ))}
              </TextField>
            </Grid>
          )}
        </Grid>
        {canGestionarClusters && conglomeradosActivos.length > 0 && (
          <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid #e0e0e0', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
            <Typography variant="caption" color="text.secondary">
              Conglomerados activos: <strong>{conglomeradosActivos.length}</strong> (puede quitar un caso desde la etiqueta &quot;×&quot; en la tabla o gestionar/eliminar clústeres completos).
            </Typography>
            <Button
              size="small"
              variant="outlined"
              color="warning"
              startIcon={<BubbleChartIcon />}
              onClick={() => setOpenGestionClusters(true)}
            >
              Gestionar / Quitar Clústeres ({conglomeradosActivos.length})
            </Button>
          </Box>
        )}
      </Paper>

      {/* =========================================================================
          NIVEL 1: MI TRABAJO (TAREAS / PARTICIPACIÓN) + TOGGLE TABLA COMPLETA
      ========================================================================= */}
      <Paper elevation={1} sx={{ mb: 3, px: 2, pt: 1, pb: 1, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
        <Tabs
          value={tabParticipacion}
          onChange={(_, val: 0 | 1 | 2) => setTabParticipacion(val)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label="Pestañas de participación"
        >
          <Tab
            icon={<AssignmentTurnedInIcon fontSize="small" />}
            iconPosition="start"
            label={`Requieren mi acción (${casosMiAccion.length})`}
            sx={{ fontWeight: 'bold' }}
          />
          <Tab
            icon={<HourglassEmptyIcon fontSize="small" />}
            iconPosition="start"
            label={`En espera de otro rol (${casosEnEspera.length})`}
          />
          <Tab
            icon={<ArchiveIcon fontSize="small" />}
            iconPosition="start"
            label={`Cerrados / Informativos (${casosInformativos.length})`}
          />
        </Tabs>

        <ToggleButtonGroup
          size="small"
          exclusive
          value={vistaModo}
          onChange={(_, next) => { if (next) setVistaModo(next); }}
          aria-label="Modo de visualización"
        >
          <ToggleButton value="TAREAS">
            <ViewAgendaIcon fontSize="small" sx={{ mr: 0.5 }} />
            Mis Tareas
          </ToggleButton>
          <ToggleButton value="TABLA">
            <TableRowsIcon fontSize="small" sx={{ mr: 0.5 }} />
            Tabla Completa ({casosFiltrados.length})
          </ToggleButton>
        </ToggleButtonGroup>
      </Paper>

      {vistaModo === 'TAREAS' ? (
        <Box sx={{ mb: 4 }}>
          {listaTabActiva.length === 0 ? (
            <Paper variant="outlined" sx={{ p: 4, textAlign: 'center', bgcolor: '#fafafa' }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                {tabParticipacion === 0
                  ? '¡Al día! No tienes tareas pendientes en este momento.'
                  : tabParticipacion === 1
                    ? 'No hay casos activos esperando por otro rol con los filtros actuales.'
                    : 'No hay expedientes cerrados o informativos con los filtros actuales.'}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {tabParticipacion === 0
                  ? 'Puedes revisar los casos en espera de otros roles o cambiar a Tabla Completa para consultar todo el padrón.'
                  : 'Ajusta los filtros de búsqueda o revisa la pestaña Requieren mi acción.'}
              </Typography>
              {tabParticipacion === 0 && casosEnEspera.length > 0 && (
                <Button size="small" variant="outlined" onClick={() => setTabParticipacion(1)}>
                  Ver casos en espera ({casosEnEspera.length})
                </Button>
              )}
            </Paper>
          ) : (
            <Stack spacing={2}>
              {listaTabActiva.map(({ caso, evalTask }) => {
                const sla = getSLAStatus(caso);
                const slasPOE = calcularSLAsPOE(caso);
                const meta = getWorkflowMeta(caso.estadoFlujo);
                const clustersCaso = conglomeradosActivos.filter((cl) => (caso.clusterIds || []).includes(cl.idCluster));
                const tarea = evalTask.tareaPrincipal;
                const tareasSecundarias = evalTask.tareas.slice(1);
                const esMiAccion = evalTask.participacion === 'MI_ACCION';
                const riesgoUpper = String(caso.riesgo || '').toUpperCase();
                const riesgoColor: 'error' | 'warning' | 'info' | 'success' =
                  (riesgoUpper.includes('CRÍTICO') || riesgoUpper.includes('CRITICO')) ? 'error' :
                  riesgoUpper.includes('ALTO') ? 'warning' :
                  (riesgoUpper.includes('MODERADO') || riesgoUpper.includes('MEDIO')) ? 'info' : 'success';

                return (
                  <Paper
                    key={caso.id}
                    elevation={2}
                    sx={{
                      p: 2.5,
                      borderLeft: '6px solid',
                      borderColor: esMiAccion
                        ? (tarea?.prioridad === 'ALTA' ? 'warning.main' : 'primary.main')
                        : evalTask.participacion === 'EN_ESPERA'
                          ? '#90a4ae'
                          : 'success.main',
                      bgcolor: meta.esDevolucion ? '#fff8f8' : '#ffffff',
                    }}
                  >
                    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'flex-start' } }}>
                      <Box sx={{ flex: 1 }}>
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mb: 1 }}>
                          <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.dark' }}>
                            {esMiAccion && tarea ? tarea.verbo : evalTask.etapaLabel}
                          </Typography>
                          {esMiAccion && tarea && (
                            <Chip
                              size="small"
                              label={tarea.tipo === 'PARALELA' ? 'Paralela CMMN' : 'Etapa activa'}
                              color={tarea.tipo === 'PARALELA' ? 'secondary' : 'primary'}
                              variant="outlined"
                            />
                          )}
                          {esMiAccion && tarea?.prioridad === 'ALTA' && (
                            <Chip size="small" label="Prioridad Alta" color="warning" />
                          )}
                          <Chip size="small" {...getEstadoChipProps(caso.estadoFlujo)} />
                        </Box>

                        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, mb: 1.5 }}>
                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{caso.id}</Typography>
                          <Typography variant="body2" color="text.secondary">· {caso.paciente} · {caso.vacuna}</Typography>
                          <Chip size="small" label={caso.riesgo || 'Sin clasificar'} color={riesgoColor} variant="outlined" />
                          <Chip icon={<AccessTimeIcon />} size="small" label={sla.label} color={sla.color as any} />
                          <Tooltip title={slasPOE.global14Dias.detalle}>
                            <Chip size="small" label={slasPOE.global14Dias.etiqueta} color={slasPOE.global14Dias.color} variant="outlined" />
                          </Tooltip>
                          {clustersCaso.map((cl) => (
                            <Chip
                              key={cl.idCluster}
                              icon={<BubbleChartIcon />}
                              label={cl.distintivo}
                              size="small"
                              color="warning"
                              variant="outlined"
                              onDelete={
                                canGestionarClusters
                                  ? () => setConfirmClusterAction({ tipo: 'QUITAR_CASO', cluster: cl, idCaso: caso.id })
                                  : undefined
                              }
                            />
                          ))}
                        </Box>

                        <Divider sx={{ my: 1 }} />

                        {esMiAccion && tarea ? (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>Por qué me toca:</strong> {tarea.porQueEsMia}
                            </Typography>
                            {tarea.prerrequisitos && (
                              <Typography variant="caption" color="warning.dark">
                                <strong>Requisitos previos:</strong> {tarea.prerrequisitos}
                              </Typography>
                            )}
                            <Typography variant="caption" color="text.secondary">
                              <strong>Al completarla:</strong> {tarea.siguienteAlTerminar}
                            </Typography>
                          </Box>
                        ) : (
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.4 }}>
                            <Typography variant="body2" color="text.secondary">
                              <strong>Quién tiene el turno:</strong> {evalTask.responsableActual}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {evalTask.motivoEspera}
                            </Typography>
                          </Box>
                        )}

                        {evalTask.ultimoHandoff && (
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                            <strong>Último movimiento:</strong> {evalTask.ultimoHandoff.usuario} ({evalTask.ultimoHandoff.fecha}) — {evalTask.ultimoHandoff.accion}
                          </Typography>
                        )}

                        {tareasSecundarias.length > 0 && (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.25 }}>
                            {tareasSecundarias.map((sec) => (
                              <Button
                                key={sec.id}
                                size="small"
                                variant="outlined"
                                color="secondary"
                                onClick={() => navigate(sec.rutaDestino)}
                              >
                                + {sec.verbo}
                              </Button>
                            ))}
                          </Box>
                        )}
                      </Box>

                      <Stack direction={{ xs: 'row', md: 'column' }} spacing={1} sx={{ minWidth: { md: 220 }, alignItems: 'stretch' }}>
                        {esMiAccion && tarea && (
                          <Button
                            variant="contained"
                            color={tarea.prioridad === 'ALTA' ? 'warning' : 'primary'}
                            endIcon={<ArrowForwardIcon />}
                            onClick={() => navigate(tarea.rutaDestino)}
                            sx={{ fontWeight: 'bold' }}
                          >
                            {tarea.verbo}
                          </Button>
                        )}
                        <Button
                          variant={esMiAccion ? 'outlined' : 'contained'}
                          color="inherit"
                          size="small"
                          onClick={() => navigate(`/caso/${caso.id}`)}
                        >
                          {esMiAccion ? 'Ver expediente' : 'Consultar expediente'}
                        </Button>
                        {isEsaviInstitucional && (
                          <Button
                            size="small"
                            variant="text"
                            color="warning"
                            startIcon={<BubbleChartIcon />}
                            onClick={(e) => abrirClusterManualCaso(e, caso)}
                          >
                            Clúster
                          </Button>
                        )}
                      </Stack>
                    </Stack>
                  </Paper>
                );
              })}
            </Stack>
          )}
        </Box>
      ) : (
        <>
          {canMultiSelectCluster && selectedCaseIds.length > 0 && (
            <Paper elevation={1} sx={{ p: 1.5, mb: 2, bgcolor: '#e8f5e9', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                {selectedCaseIds.length} caso(s) seleccionado(s) para agrupación de clúster
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" color="inherit" onClick={() => setSelectedCaseIds([])}>
                  Limpiar selección
                </Button>
                <Button
                  size="small"
                  variant="contained"
                  color="secondary"
                  startIcon={<BubbleChartIcon />}
                  disabled={selectedCaseIds.length < 2}
                  onClick={abrirClusterMultiSecretariado}
                >
                  Determinar Clúster (LOTE/PRODUCTO/INSTITUCIÓN(ES))
                </Button>
              </Box>
            </Paper>
          )}

          {/* TABLA 2: OFICIALES (Aplica el filtro: casosFiltrados) */}
          <TableContainer component={Paper} elevation={2} sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 780 }}>
              <TableHead sx={{ backgroundColor: '#e0e0e0' }}>
                <TableRow>
                  {canMultiSelectCluster && <TableCell padding="checkbox" />}
                  <TableCell sx={{ fontWeight: 'bold' }}>ID Caso</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Paciente</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Fase Actual</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Estado de Flujo</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Turno Actual</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Nivel de Riesgo</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Tiempo SLA</TableCell>
                  {isEsaviInstitucional && <TableCell sx={{ fontWeight: 'bold', textAlign: 'center' }}>Clúster</TableCell>}
                </TableRow>
              </TableHead>
              <TableBody>
                {evaluacionesPorCaso.length > 0 ? (
                  evaluacionesPorCaso.map(({ caso, evalTask }) => {
                    const sla = getSLAStatus(caso);
                    const slasPOE = calcularSLAsPOE(caso);
                    const meta = getWorkflowMeta(caso.estadoFlujo);
                    const miTurno = evalTask.participacion === 'MI_ACCION';
                    const isError = meta.esDevolucion;
                    const clustersCaso = conglomeradosActivos.filter((cl) => (caso.clusterIds || []).includes(cl.idCluster));
                    const riesgoUpper = String(caso.riesgo || '').toUpperCase();
                    const riesgoColor = (riesgoUpper.includes('CRÍTICO') || riesgoUpper.includes('CRITICO')) ? 'error.main' :
                                        riesgoUpper.includes('ALTO') ? 'warning.main' :
                                        (riesgoUpper.includes('MODERADO') || riesgoUpper.includes('MEDIO')) ? 'info.main' : 'success.main';
                    return (
                      <TableRow key={caso.id} hover onClick={() => navigate(`/caso/${caso.id}`)} sx={{ backgroundColor: isError ? '#ffebee' : sla.rowColor, cursor: 'pointer' }}>
                        {canMultiSelectCluster && (
                          <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              size="small"
                              checked={selectedCaseIds.includes(caso.id)}
                              onClick={(e) => toggleSeleccionCaso(e, caso.id)}
                            />
                          </TableCell>
                        )}
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{caso.id}</Typography>
                          {isSecretariado && caso.fase1bActiva && (
                            <Chip
                              label={
                                (caso.fase1bVobosPendientes || 0) > 0
                                  ? `1B: ${caso.fase1bVobosPendientes} VoBo`
                                  : '1B Activa'
                              }
                              size="small"
                              color={(caso.fase1bVobosPendientes || 0) > 0 ? 'warning' : 'info'}
                              variant={(caso.fase1bVobosPendientes || 0) > 0 ? 'filled' : 'outlined'}
                              sx={{ mt: 0.5, mr: 0.5 }}
                            />
                          )}
                          {clustersCaso.map((cl) => (
                            <Tooltip
                              key={cl.idCluster}
                              title={canGestionarClusters ? `Clúster ${cl.distintivo} — clic en × para quitar de este caso` : cl.distintivo}
                            >
                              <Chip
                                icon={<BubbleChartIcon />}
                                label={cl.distintivo}
                                size="small"
                                color="warning"
                                variant="outlined"
                                onClick={(e) => e.stopPropagation()}
                                onDelete={
                                  canGestionarClusters
                                    ? (e) => {
                                        e.stopPropagation();
                                        setConfirmClusterAction({ tipo: 'QUITAR_CASO', cluster: cl, idCaso: caso.id });
                                      }
                                    : undefined
                                }
                                sx={{ mt: 0.5, mr: 0.5, maxWidth: 240 }}
                              />
                            </Tooltip>
                          ))}
                        </TableCell>
                        <TableCell>{caso.paciente}</TableCell>
                        <TableCell><Chip label={getFaseName(caso.estadoFlujo)} size="small" /></TableCell>
                        
                        <TableCell>
                          <Chip size="small" {...getEstadoChipProps(caso.estadoFlujo)} />
                        </TableCell>

                        <TableCell>
                          <Chip
                            size="small"
                            label={miTurno ? 'Tu turno' : evalTask.responsableActual}
                            color={miTurno ? 'success' : 'default'}
                            variant={miTurno ? 'filled' : 'outlined'}
                          />
                        </TableCell>

                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 'bold', color: riesgoColor }}>
                            {caso.riesgo}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                            <Chip icon={<AccessTimeIcon />} label={sla.label} color={sla.color as any} size="small" />
                            <Tooltip title={slasPOE.global14Dias.detalle}>
                              <Chip
                                label={slasPOE.global14Dias.etiqueta}
                                color={slasPOE.global14Dias.color}
                                size="small"
                                variant="outlined"
                              />
                            </Tooltip>
                          </Box>
                        </TableCell>
                        {isEsaviInstitucional && (
                          <TableCell align="center" onClick={(e) => e.stopPropagation()}>
                            <Tooltip title="Marcar o vincular conglomerado (LOTE/PRODUCTO/INSTITUCIÓN)">
                              <Button size="small" variant="outlined" color="warning" startIcon={<BubbleChartIcon />} onClick={(e) => abrirClusterManualCaso(e, caso)}>
                                Clúster
                              </Button>
                            </Tooltip>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={7 + (canMultiSelectCluster ? 1 : 0) + (isEsaviInstitucional ? 1 : 0)} align="center" sx={{ py: 3 }}>
                      <Typography variant="body1" color="text.secondary">
                        No se encontraron expedientes que coincidan con los criterios de búsqueda.
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      <ModalConglomerado
        open={clusterModalOpen}
        onClose={() => {
          setClusterModalOpen(false);
          setSelectedCaseIds([]);
        }}
        modo={clusterModalModo}
        casosIniciales={clusterModalCasos}
        todosCasosVisibles={casosGlobales}
        alertaOrigen={clusterModalAlerta}
        institucionAutomatica={userInstitucionMacro || clusterModalCasos[0]?.institucionMacro}
      />

      {/* MODAL: GESTIONAR / QUITAR CLÚSTERES */}
      <Dialog open={openGestionClusters} onClose={() => setOpenGestionClusters(false)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'warning.main', color: 'white' }}>
          <BubbleChartIcon />
          Gestionar / Quitar Conglomerados Activos ({conglomeradosActivos.length})
        </DialogTitle>
        <DialogContent dividers>
          {conglomeradosActivos.length === 0 ? (
            <Alert severity="info">No hay conglomerados activos registrados.</Alert>
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {conglomeradosActivos.map((cl) => (
                <Paper key={cl.idCluster} variant="outlined" sx={{ p: 2, bgcolor: '#fafafa' }}>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 1 }}>
                    <Box>
                      <Typography variant="subtitle1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                        {cl.distintivo}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        ID: {cl.idCluster} · Lote: {cl.lote || 'N/D'} · Evento: {cl.eventoPrincipal || 'N/D'} · Origen: {cl.origen}
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      startIcon={<DeleteIcon />}
                      onClick={() => setConfirmClusterAction({ tipo: 'ELIMINAR_CLUSTER', cluster: cl })}
                    >
                      Eliminar Clúster
                    </Button>
                  </Box>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
                    {cl.casosIds.map((cid) => (
                      <Chip
                        key={cid}
                        label={cid}
                        size="small"
                        color="primary"
                        variant="outlined"
                        onDelete={() => setConfirmClusterAction({ tipo: 'QUITAR_CASO', cluster: cl, idCaso: cid })}
                      />
                    ))}
                  </Box>
                </Paper>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenGestionClusters(false)} variant="contained">
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>

      {/* MODAL: CONFIRMACIÓN PARA QUITAR CASO DE CLÚSTER O ELIMINAR CLÚSTER */}
      <Dialog open={Boolean(confirmClusterAction)} onClose={() => !procesandoCluster && setConfirmClusterAction(null)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ color: 'error.main' }}>
          {confirmClusterAction?.tipo === 'QUITAR_CASO'
            ? 'Quitar Caso del Conglomerado'
            : 'Eliminar Conglomerado Completo'}
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirmClusterAction?.tipo === 'QUITAR_CASO' ? (
              <>
                ¿Desea desvincular el expediente <strong>{confirmClusterAction.idCaso}</strong> del conglomerado{' '}
                <strong>{confirmClusterAction.cluster.distintivo}</strong>?
                {confirmClusterAction.cluster.casosIds.length <= 1 && (
                  <> Al quedar vacío, el conglomerado también se eliminará.</>
                )}
              </>
            ) : confirmClusterAction ? (
              <>
                ¿Está seguro de eliminar el conglomerado{' '}
                <strong>{confirmClusterAction.cluster.distintivo}</strong> ({confirmClusterAction.cluster.casosIds.length}{' '}
                caso(s))? Todos los casos asociados quedarán desvinculados.
              </>
            ) : null}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmClusterAction(null)} disabled={procesandoCluster} color="inherit">
            Cancelar
          </Button>
          <Button onClick={ejecutarConfirmacionCluster} disabled={procesandoCluster} color="error" variant="contained">
            {procesandoCluster ? 'Procesando...' : 'Sí, Quitar'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* MODAL DE CONFIRMACIÓN DE ELIMINACIÓN */}
      <Dialog open={openDeleteDialog} onClose={() => setOpenDeleteDialog(false)}>
        <DialogTitle sx={{ color: 'error.main' }}>Eliminar Notificación</DialogTitle>
        <DialogContent>
          <DialogContentText>
            ¿Estás seguro que deseas eliminar la notificación pendiente <strong>{caseToDelete}</strong>?
            Esta acción es irreversible.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenDeleteDialog(false)} color="inherit">Cancelar</Button>
          <Button onClick={confirmDelete} color="error" variant="contained">
            Sí, Eliminar
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}