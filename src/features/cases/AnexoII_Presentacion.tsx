/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useReactToPrint } from 'react-to-print';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  FormControlLabel,
  Grid,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import PrintIcon from '@mui/icons-material/Print';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { obtenerExpediente } from '../../services/firebaseService';
import { useCasesStore } from '../../store/useCasesStore';
import { calcularSLAsPOE } from '../../utils/slaCalculator';

export function enmascararPII(texto: string, ocultar: boolean): string {
  const raw = String(texto || '').trim();
  if (!raw) return 'N/A';
  if (!ocultar) return raw;

  // Si parece un número de documento / DUI (al menos 5 dígitos), conservar solo últimos 4 caracteres
  const digitsOnly = raw.replace(/\D/g, '');
  if (digitsOnly.length >= 5) {
    const visible = raw.slice(-4);
    return `${'*'.repeat(Math.max(4, raw.length - 4))}${visible}`;
  }

  // Enmascarar palabras (nombres propios) dejando solo la inicial
  return raw
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? part : `${part[0]}***`))
    .join(' ');
}

export default function AnexoII_Presentacion() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { casos, conglomerados } = useCasesStore();

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [ocultarPII, setOcultarPII] = useState(false);
  const [puntosDiscusion, setPuntosDiscusion] = useState('');

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Anexo_II_Presentacion_Caso_${id}`,
  });

  const casoStore = casos.find((c) => c.id === id);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!id) {
        setLoading(false);
        return;
      }
      const res = await obtenerExpediente(id);
      if (!active) return;
      if (res.success && res.data) {
        setData(res.data);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const expediente = data?.expediente || casoStore;
  if (!expediente) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Alert severity="error" sx={{ mb: 2 }}>Expediente {id} no encontrado.</Alert>
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)}>Volver</Button>
      </Box>
    );
  }

  const matriz = data?.matriz;
  const fase1Data =
    typeof expediente.datos_fase1_json === 'string'
      ? (() => { try { return JSON.parse(expediente.datos_fase1_json); } catch { return {}; } })()
      : (expediente.datos_fase1_json || casoStore?.datosFase1 || {});

  const medicamentosConcomitantes: any[] = Array.isArray(expediente.medicamentosConcomitantes)
    ? expediente.medicamentosConcomitantes
    : Array.isArray(casoStore?.medicamentosConcomitantes)
      ? casoStore!.medicamentosConcomitantes
      : typeof expediente.medicamentos_concomitantes_json === 'string'
        ? (() => { try { return JSON.parse(expediente.medicamentos_concomitantes_json); } catch { return []; } })()
        : [];

  const brighton = expediente.brighton_publicado_json || casoStore?.brightonPublicado;
  const clustersCaso = conglomerados.filter((cl) => (casoStore?.clusterIds || expediente.cluster_ids || []).includes(cl.idCluster));
  const slas = calcularSLAsPOE(casoStore || expediente);

  const nombrePaciente = String(fase1Data.nombrePaciente || expediente.nombre_paciente || casoStore?.paciente || 'Confidencial');
  const duiPaciente = String(fase1Data.pacienteDUI || expediente.paciente_dui || 'N/A');
  const eventoPrincipal = String(
    casoStore?.eventoPrincipal ||
      expediente.evento_principal ||
      fase1Data.eventoPrincipal ||
      expediente.sintomas ||
      fase1Data.sintomasReaccion ||
      'En estudio'
  );

  return (
    <Box sx={{ maxWidth: 1050, margin: '0 auto', pb: 8 }}>
      {/* BARRA DE ACCIONES */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' } }}
      >
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)}>
          Volver al Expediente
        </Button>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: 'center' }}>
          <FormControlLabel
            control={
              <Switch
                checked={ocultarPII}
                onChange={(e) => setOcultarPII(e.target.checked)}
                color="secondary"
              />
            }
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {ocultarPII ? <VisibilityOffIcon fontSize="small" color="secondary" /> : <VisibilityIcon fontSize="small" />}
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                  Ocultar PII (sesión ampliada)
                </Typography>
              </Box>
            }
          />
          <Button
            variant="contained"
            color="primary"
            startIcon={<PrintIcon />}
            onClick={() => handlePrint()}
            sx={{ fontWeight: 'bold' }}
          >
            Imprimir / Exportar Anexo II (PDF)
          </Button>
        </Stack>
      </Stack>

      {/* PUNTOS EDITABLES PARA CONVOCATORIA (ANTES DE IMPRIMIR) */}
      <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: '#f8fafc' }}>
        <TextField
          fullWidth
          multiline
          minRows={2}
          size="small"
          label="Puntos clave de discusión / necesidades logísticas para convocatoria (Fase 1A–2)"
          slotProps={{ inputLabel: { shrink: true } }}
          value={puntosDiscusion}
          onChange={(e) => setPuntosDiscusion(e.target.value)}
          placeholder="Ej. Confirmar disponibilidad de transporte ERR, revisar cadena de frío en puesto y validar criterios Brighton preliminares..."
        />
      </Paper>

      {/* PLANTILLA IMPRIMIBLE ANEXO II (HER-01) */}
      <Paper ref={printRef} elevation={3} sx={{ p: { xs: 2.5, md: 4 }, bgcolor: '#fff', color: '#1a1a1a' }}>
        <Box sx={{ textAlign: 'center', borderBottom: '2px solid #002b49', pb: 2, mb: 3 }}>
          <Typography variant="overline" sx={{ letterSpacing: 1.5, fontWeight: 'bold', color: '#555', display: 'block' }}>
            SISTEMA NACIONAL INTEGRADO DE SALUD (SNIS) · EL SALVADOR
          </Typography>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#002b49' }}>
            SUPERINTENDENCIA DE REGULACIÓN SANITARIA (SRS) · UNIDAD DE VIGILANCIA SANITARIA
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Documento SGC 05.03.01.HER.202608dd-01 · Convocatoria Fases 1A–2
          </Typography>
          <Typography variant="h6" sx={{ fontWeight: 'bold', mt: 1, color: '#002b49' }}>
            ANEXO II: PLANTILLA ESTÁNDAR DE PRESENTACIÓN DE CASO DE ESAVI GRAVE
          </Typography>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
            <Chip label={`ID / NCA: ${expediente.id || id}`} size="small" color="primary" sx={{ fontWeight: 'bold' }} />
            <Chip label={`Institución: ${casoStore?.institucionMacro || expediente.institucion_macro || 'SNIS'}`} size="small" variant="outlined" />
            <Chip label={slas.fase1y2.etiqueta} size="small" color={slas.fase1y2.color} />
            <Chip label={`Riesgo: ${casoStore?.riesgo || expediente.riesgo || matriz?.nivel_riesgo_final || 'En evaluación'}`} size="small" color="warning" variant="outlined" />
          </Stack>
        </Box>

        {/* 1. IDENTIFICACIÓN GENERAL */}
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
          1. DATOS GENERALES Y DE NOTIFICACIÓN
        </Typography>
        <TableContainer component={Paper} variant="outlined" sx={{ mb: 2.5, borderRadius: 0 }}>
          <Table size="small">
            <TableBody>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', width: '25%', bgcolor: '#fafafa' }}>Paciente</TableCell>
                <TableCell sx={{ width: '25%' }}>{enmascararPII(nombrePaciente, ocultarPII)}</TableCell>
                <TableCell sx={{ fontWeight: 'bold', width: '25%', bgcolor: '#fafafa' }}>DUI / Documento</TableCell>
                <TableCell sx={{ width: '25%' }}>{enmascararPII(duiPaciente, ocultarPII)}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Edad / Sexo</TableCell>
                <TableCell>
                  {expediente.edad || fase1Data.edad || 'N/E'} {expediente.unidad_edad || fase1Data.unidadEdad || 'Años'} · {expediente.sexo || fase1Data.genero || 'N/E'}
                </TableCell>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Fecha Notificación</TableCell>
                <TableCell>{expediente.fecha_notificacion || fase1Data.fechaNotificacion || casoStore?.fecha || 'N/E'}</TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Establecimiento Notificador</TableCell>
                <TableCell>{expediente.establecimiento_notificador || casoStore?.establecimiento || 'N/E'}</TableCell>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Código FACEDRA / NCA</TableCell>
                <TableCell>{fase1Data.numeroNotificacionFacedra || expediente.numero_notificacion || expediente.id || id}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {/* 2. VACUNA SOSPECHOSA Y CONCOMITANTES */}
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
          2. BIOLÓGICO SOSPECHOSO Y CONCOMITANTES
        </Typography>
        <TableContainer component={Paper} variant="outlined" sx={{ mb: 2.5, borderRadius: 0 }}>
          <Table size="small">
            <TableHead sx={{ bgcolor: '#fafafa' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold' }}>Tipo</TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>Producto</TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>Lote</TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>Dosis / Vía</TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>Fecha Administración</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell><Chip label="Sospechosa" size="small" color="warning" /></TableCell>
                <TableCell sx={{ fontWeight: 'bold' }}>{expediente.nombre_vacuna || fase1Data.nombreVacuna || casoStore?.vacuna || 'N/E'}</TableCell>
                <TableCell>{expediente.lote_vacuna || fase1Data.lote || casoStore?.lote || 'N/E'}</TableCell>
                <TableCell>{expediente.dosis_posologia || fase1Data.dosisYPosologia || 'N/E'} · {expediente.via_administracion || fase1Data.viaAdministracion || 'N/E'}</TableCell>
                <TableCell>{expediente.fecha_vacunacion || fase1Data.fechaAdministracion || 'N/E'}</TableCell>
              </TableRow>
              {medicamentosConcomitantes.map((m, idx) => (
                <TableRow key={idx}>
                  <TableCell><Chip label="Concomitante" size="small" variant="outlined" /></TableCell>
                  <TableCell>{m.nombre || m.vacuna || 'N/E'}</TableCell>
                  <TableCell>{m.lote || 'N/E'}</TableCell>
                  <TableCell>{m.dosis || m.posologia || 'N/E'}</TableCell>
                  <TableCell>{m.fecha || m.fechaAdministracion || 'N/E'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        {/* 3. EVENTO CLÍNICO, BRIGHTON Y CONGLOMERADOS */}
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
          3. EVENTO CLÍNICO, CRITERIOS DE GRAVEDAD Y CONTEXTO DE CLÚSTER
        </Typography>
        <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 2.5 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Evento Principal Normalizado:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>{eventoPrincipal}</Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Inicio de Síntomas y Desenlace:</Typography>
              <Typography variant="body2">
                {expediente.fecha_inicio_sintomas || fase1Data.fechaInicioReaccion || 'N/E'} · {expediente.desenlace || fase1Data.desenlace || 'En seguimiento'}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Criterios de Gravedad POE:</Typography>
              <Typography variant="body2">
                {expediente.criterio_gravedad || (Array.isArray(fase1Data.criterioGravedad) ? fase1Data.criterioGravedad.join(', ') : 'ESAVI Grave')}
              </Typography>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Narrativa Clínica Inicial:</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                {expediente.observaciones_adicionales || fase1Data.observacionesAdicionales || 'Sin narrativa adicional registrada.'}
              </Typography>
            </Grid>
            {brighton && (brighton.nivelCerteza || brighton.diagnosticoBrighton) && (
              <Grid size={{ xs: 12 }}>
                <Divider sx={{ my: 1 }} />
                <Typography variant="body2">
                  <strong>Definición Brighton Collaboration (SRS):</strong> {brighton.nivelCerteza || ''} — {brighton.diagnosticoBrighton || ''}
                </Typography>
              </Grid>
            )}
            {clustersCaso.length > 0 && (
              <Grid size={{ xs: 12 }}>
                <Typography variant="body2" color="warning.dark">
                  <strong>Conglomerados vinculados:</strong> {clustersCaso.map((c) => c.distintivo).join(' · ')}
                </Typography>
              </Grid>
            )}
          </Grid>
        </Box>

        {/* 4. PUNTOS DE DISCUSIÓN PARA LA REUNIÓN */}
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
          4. AGENDA Y PUNTOS DE DISCUSIÓN (FASE 1A–2)
        </Typography>
        <Box sx={{ p: 2, border: '1px solid #e0e0e0', minHeight: 72 }}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
            {puntosDiscusion.trim() || '1. Validación de criterios de caso y definición Brighton.\n2. Aplicación de Matriz de Riesgo (v2 Base 100) y conformación de ERR.\n3. Coordinación logística para investigación ≤ 48 horas.'}
          </Typography>
        </Box>
      </Paper>
    </Box>
  );
}
