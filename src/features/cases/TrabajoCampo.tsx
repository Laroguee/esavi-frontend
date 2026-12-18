import { Box, Paper, Typography, Grid, Card, CardContent, Chip, TableContainer, Table, TableHead, TableRow, TableCell, TableBody, Button, Alert } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import AssignmentLateIcon from '@mui/icons-material/AssignmentLate';
import FactCheckIcon from '@mui/icons-material/FactCheck';
import MapIcon from '@mui/icons-material/Map';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
dayjs.extend(customParseFormat);
import { useAuthStore } from '../../store/useAuthStore';

import { useCasesStore } from '../../store/useCasesStore';
import { calcularSLA_ERR } from '../../utils/slaCalculator';
import { evaluarParticipacionUsuario } from '../../utils/taskEngine';

export default function TrabajoCampo() {
  const navigate = useNavigate();
  const { currentRole, userEmail } = useAuthStore();
  const { casos } = useCasesStore();

  // Validación de acceso estricto a roles locales
  const isLocalOperativo = ['ESAVI_LOCAL', 'INMUNO_LOCAL', 'EPIDEMIO_LOCAL'].includes(currentRole as string);

  if (!isLocalOperativo) {
    return (
      <Box sx={{ maxWidth: 800, margin: 'auto', mt: 4 }}>
        <Alert severity="warning" variant="filled" sx={{ fontWeight: 'bold' }}>
          ACCESO DENEGADO: Esta sección de "Mi Trabajo de Campo" es exclusiva para el personal de salud en funciones operativas locales. Las jefaturas deben utilizar la Bandeja Central.
        </Alert>
        <Button variant="outlined" sx={{ mt: 2 }} onClick={() => navigate('/')}>
          Regresar a la Bandeja Central
        </Button>
      </Box>
    );
  }

  const parseDate = (dateStr: string) => {
    let parsed = dayjs(dateStr, "DD/MM/YYYY hh:mm A", true);
    if (!parsed.isValid()) parsed = dayjs(dateStr, "DD/MM/YYYY HH:mm A", true);
    if (!parsed.isValid()) parsed = dayjs(dateStr);
    return parsed;
  };

  const getSLAStatus = (caso: any) => {
    let fechaInicioSLA = caso.fecha;
    const asignacionLog = caso.historial_cambios?.slice().reverse().find((h: any) => 
      h.accion.includes('asignado') || h.accion.includes('devuelto al ERR') || h.accion.includes('investigación') || h.accion.includes('ERR')
    );
    if (asignacionLog) {
      fechaInicioSLA = asignacionLog.fecha;
    }
    const horas = dayjs().diff(parseDate(fechaInicioSLA), 'hour');
    if (horas > 24) return { label: `Vencido (${horas}h)`, color: 'error' };
    if (horas > 20) return { label: `Por vencer (${horas}h)`, color: 'warning' };
    return { label: `A tiempo (${horas}h)`, color: 'success' };
  };

  function MetricCard({ title, value, icon, color }: any) {
    return (
      <Card elevation={2} sx={{ borderLeft: '4px solid', borderColor: color, height: '100%' }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box sx={{ bgcolor: `${color}20`, p: 1.5, borderRadius: '50%', display: 'flex' }}>
            {icon}
          </Box>
          <Box>
            <Typography variant="h4" sx={{ fontWeight: 'bold', color }}>{value}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 'medium' }}>{title}</Typography>
          </Box>
        </CardContent>
      </Card>
    );
  }

  return (
    <Box sx={{ maxWidth: 1200, margin: 'auto', pb: 8 }}>
      
      {/* HEADER DE CAMPO */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 4 }}>
        <Box>
          <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold' }}>
            Mi Trabajo de Campo
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mt: 0.5 }}>
            Panel de control operativo territorial.
          </Typography>
        </Box>
        <Box sx={{ textAlign: 'right' }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>ROL ACTIVO</Typography>
          <Chip label={currentRole?.replace('_', ' ')} color="primary" sx={{ fontWeight: 'bold', fontSize: '0.9rem' }} />
        </Box>
      </Box>

      {/* DASHBOARD DE MÉTRICAS */}
      {(() => {
        const userEmailClean = (userEmail || '').trim().toLowerCase();
        const userEstabClean = (useAuthStore.getState().userEstablecimiento || '').trim().toLowerCase();

        const casosParaMostrar = casos.filter(caso => {
          const estadoValido = (
            caso.estadoFlujo === 'EN_INVESTIGACION' || 
            caso.estadoFlujo === 'ASIGNADO_A_ERR' || 
            caso.estadoFlujo === 'DEVUELTO_A_ERR' ||
            caso.estadoFlujo === 'CORREGIDO_POR_ERR'
          );
          if (!estadoValido) return false;

          // 1. Es miembro asignado del ERR (normalizando minúsculas y espacios)
          const esMiembro = (caso.miembrosERR || []).some(
            (m: string) => m.trim().toLowerCase() === userEmailClean
          );
          if (esMiembro) return true;

          // 2. O pertenece al establecimiento notificador del caso
          const casoEstab = (caso.establecimiento || '').trim().toLowerCase();
          if (userEstabClean && casoEstab && (
            casoEstab === userEstabClean || 
            casoEstab.includes(userEstabClean) || 
            userEstabClean.includes(casoEstab)
          )) {
            return true;
          }

          return false;
        });

        const evaluados = casosParaMostrar.map((caso) => ({
          caso,
          evalTask: evaluarParticipacionUsuario(caso, { role: currentRole, userEmail }),
        }));

        const fichasPendientes = evaluados.filter((e) => e.evalTask.participacion === 'MI_ACCION').length;

        const casosAsignados = casosParaMostrar.length;
        const formulariosCompletados = casosAsignados - fichasPendientes;

        return (
          <>
            <Grid container spacing={3} sx={{ mb: 5 }}>
              <Grid size={{ xs: 12, md: 4 }}>
                <MetricCard title="Casos Asignados a mi Región" value={casosAsignados} color="#1976d2" icon={<MapIcon color="primary" fontSize="large" />} />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <MetricCard title="Fichas Pendientes de Llenar" value={fichasPendientes} color="#ed6c02" icon={<AssignmentLateIcon color="warning" fontSize="large" />} />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <MetricCard title="Formularios Completados (Mes)" value={formulariosCompletados} color="#2e7d32" icon={<FactCheckIcon color="success" fontSize="large" />} />
              </Grid>
            </Grid>

            {/* TABLA DE CASOS ASIGNADOS */}
            <Typography variant="h6" color="primary.dark" sx={{ fontWeight: 'bold', mb: 2 }}>
              Expedientes Asignados para Investigación de Campo
            </Typography>
            
            <TableContainer component={Paper} elevation={3} sx={{ borderRadius: 2 }}>
              <Table sx={{ minWidth: 700 }}>
                <TableHead sx={{ bgcolor: '#f4f6f8' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold' }}>ID Caso</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Paciente</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Territorio / Municipio</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Estado del Flujo</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>Tiempo SLA</TableCell>
                    <TableCell sx={{ fontWeight: 'bold', textAlign: 'center' }}>Acción Requerida</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {evaluados.length > 0 ? (
                    evaluados.map(({ caso, evalTask }) => {
                      const esMiAccion = evalTask.participacion === 'MI_ACCION';
                      const tarea = evalTask.tareaPrincipal;
                      const labelEstado = caso.estadoFlujo === 'DEVUELTO_A_ERR'
                        ? 'Devuelto por Observaciones'
                        : caso.estadoFlujo === 'ASIGNADO_A_ERR'
                          ? 'Recién Asignado'
                          : esMiAccion
                            ? 'Tu turno'
                            : 'En espera del equipo';
                      
                      return (
                        <TableRow key={caso.id} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                          <TableCell sx={{ fontWeight: 'medium' }}>{caso.id}</TableCell>
                          <TableCell>{caso.paciente}</TableCell>
                          <TableCell>{caso.establecimiento}</TableCell>
                          <TableCell>
                            <Chip 
                              label={labelEstado} 
                              size="small" 
                              color={caso.estadoFlujo === 'DEVUELTO_A_ERR' ? 'error' : esMiAccion ? 'warning' : 'success'} 
                              variant={esMiAccion ? 'filled' : 'outlined'} 
                            />
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                              {esMiAccion ? tarea?.porQueEsMia : evalTask.motivoEspera}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip icon={<AccessTimeIcon />} label={calcularSLA_ERR(caso, currentRole || undefined).etiqueta} color={calcularSLA_ERR(caso, currentRole || undefined).color as any} size="small" />
                          </TableCell>
                          <TableCell align="center">
                            {tarea ? (
                              <Button
                                size="small"
                                variant="contained"
                                color={tarea.prioridad === 'ALTA' ? 'warning' : 'primary'}
                                endIcon={<ArrowForwardIcon />}
                                onClick={() => navigate(tarea.rutaDestino)}
                              >
                                {tarea.verbo}
                              </Button>
                            ) : (
                              <Button
                                size="small"
                                variant="outlined"
                                color="success"
                                onClick={() => navigate(`/caso/${caso.id}`)}
                              >
                                Ver Expediente
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                        <Typography color="text.secondary">No hay casos asignados a tu cuenta en este momento.</Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        );
      })()}

    </Box>
  );
}