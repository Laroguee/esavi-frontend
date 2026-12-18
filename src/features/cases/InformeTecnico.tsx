/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import GavelIcon from '@mui/icons-material/Gavel';
import AttachFileIcon from '@mui/icons-material/AttachFile';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SaveIcon from '@mui/icons-material/Save';
import EditIcon from '@mui/icons-material/Edit';
import VisibilityIcon from '@mui/icons-material/Visibility';
import AddCircleIcon from '@mui/icons-material/AddCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import {
  obtenerExpediente,
  actualizarCaso,
  registrarLog,
} from '../../services/firebaseService';
import {
  obtenerAnexoVIII,
  guardarAnexoVIII,
  vacioVacunaRNIRow,
} from '../../services/fase5Service';
import { solicitarBorradorAnexoVIII_IA } from '../../services/iaAssistantService';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore } from '../../store/useCasesStore';
import { getPermisosSRS } from '../../utils/srsPermissions';
import type { AnexoVIIIInformeData, VacunaRNIRow } from '../../types/fase5';

function buildInitialAnexoVIII(params: {
  id: string;
  expediente: any;
  fase1Data: any;
  medicamentosConcomitantes: any[];
  a5: any;
  a6: any;
  a7: any;
  brighton: any;
}): AnexoVIIIInformeData {
  const { id, expediente, fase1Data, medicamentosConcomitantes, a5, a6, a7, brighton } = params;

  const filaPrincipal: VacunaRNIRow = {
    nombreVacuna: String(a5?.traz_nombreComercial || expediente?.nombre_vacuna || fase1Data?.nombreVacuna || ''),
    fabricante: String(a5?.traz_fabricante || fase1Data?.fabricante || ''),
    lote: String(a5?.traz_lote || expediente?.lote_vacuna || fase1Data?.lote || ''),
    fechaVencimiento: String(a5?.traz_fechaVencimiento || fase1Data?.fechaCaducidad || ''),
    numeroDosis: String(expediente?.dosis_posologia || fase1Data?.dosisYPosologia || '1'),
    fechaAplicacion: String(expediente?.fecha_vacunacion || fase1Data?.fechaAdministracion || ''),
    horaAplicacion: String(expediente?.hora_vacunacion || fase1Data?.horaAdministracion || ''),
    viaAdministracion: String(expediente?.via_administracion || fase1Data?.viaAdministracion || ''),
    sitioAnatomico: String(expediente?.sitio_anatomico || fase1Data?.sitioAnatomico || ''),
    tipoVial: '',
    volumenMl: String(fase1Data?.volumenMl || ''),
    diluyenteNombre: String(fase1Data?.diluyenteNombre || ''),
    diluyenteLote: String(fase1Data?.diluyenteLote || ''),
    diluyenteVencimiento: String(fase1Data?.diluyenteVencimiento || ''),
    establecimientoVacunador: String(expediente?.establecimiento_vacunacion || a5?.nombrePuesto || ''),
    motivoVacunacion: String(a7?.lugarVacunacion || 'Esquema nacional / campaña'),
  };

  const filasConcomitantes: VacunaRNIRow[] = medicamentosConcomitantes.slice(0, 3).map((m: any) => ({
    nombreVacuna: String(m?.nombre || m?.vacuna || ''),
    fabricante: String(m?.fabricante || ''),
    lote: String(m?.lote || ''),
    fechaVencimiento: String(m?.fechaVencimiento || m?.vencimiento || ''),
    numeroDosis: String(m?.dosis || m?.posologia || ''),
    fechaAplicacion: String(m?.fecha || m?.fechaAdministracion || expediente?.fecha_vacunacion || ''),
    horaAplicacion: String(m?.hora || ''),
    viaAdministracion: String(m?.via || m?.viaAdministracion || ''),
    sitioAnatomico: String(m?.sitio || ''),
    tipoVial: '',
    volumenMl: String(m?.volumen || ''),
    diluyenteNombre: String(m?.diluyente || ''),
    diluyenteLote: String(m?.diluyenteLote || ''),
    diluyenteVencimiento: '',
    establecimientoVacunador: String(expediente?.establecimiento_vacunacion || ''),
    motivoVacunacion: 'Administración concomitante',
  }));

  const tablaVacunasRNI = [filaPrincipal, ...filasConcomitantes].slice(0, 4);

  return {
    idCaso: id,
    pais: 'El Salvador',
    nivelSubnacionalReporte: String(expediente?.departamento_reporte || fase1Data?.departamento || 'Nivel Local / SIBASI'),
    nivelSubnacionalResidencia: String(fase1Data?.pacienteDireccion || expediente?.paciente_direccion || ''),
    certezaBrighton: String(brighton?.nivelCerteza || ''),
    diagnosticoBrighton: String(brighton?.diagnosticoBrighton || ''),
    fechaDefuncion: String(a7?.fechaMuerte || expediente?.fecha_defuncion || ''),
    fechaNecropsia: String(a7?.fechaPrevistaAutopsia || ''),
    fechaAutopsiaVerbal: String(a7?.fuentes_autopsiaVerbal ? (a7?.fechaInicioInvestigacion || '') : ''),
    fechaNotificacionNacional: String(expediente?.fecha_notificacion || fase1Data?.fechaNotificacion || ''),
    fechaInicioInvestigacion: String(a7?.fechaInicioInvestigacion || expediente?.fecha_asignacion_err || ''),
    fechaEvaluacionCausalidad: String(expediente?.dictamen_fecha || ''),
    clasificacionFinalCausalidad: String(expediente?.dictamen_clasificacion || ''),

    resumenEjecutivo: String(expediente?.observaciones_adicionales || fase1Data?.observacionesAdicionales || ''),

    antecedentesClinicos30d: [
      a7?.hosp30Dias ? `Hospitalización últimos 30 días: ${a7.hosp30Dias}. ${a7.obs_hosp30Dias || ''}` : '',
      fase1Data?.padeceOtrasEnfermedades ? `Enfermedad previa: ${fase1Data.nombreEnfermedad || 'Sí'}` : '',
      a6?.opt_b1 || a6?.entrevista_b1 || '',
    ].filter(Boolean).join(' · '),
    antecedentesQuirurgicos: '',
    antecedentesPerinatales: a7?.embarazada === 'SI'
      ? `Gestante (${a7.semGestacion || 'N/E'} sem.). Parto: ${a7.parto || 'N/E'}. Nacimiento: ${a7.nacimiento || 'N/E'}. Peso al nacer: ${a7.pesoNacer || 'N/E'} g.`
      : String(a6?.opt_b4 || ''),
    antecedentesMedicamentosHerbales: [
      a6?.opt_b2 || a6?.entrevista_b2 || '',
      a6?.entrevista_b3 || '',
    ].filter(Boolean).join(' · '),
    antecedentesSustanciasPsicoactivas: String(a6?.fase1_nota_8 || ''),
    antecedentesFamiliaresYMadre: [
      a7?.antFamiliares ? `Familiares: ${a7.antFamiliares}. ${a7.obs_antFamiliares || ''}` : '',
      a7?.antecedentesMadre ? `Madre: ${a7.antecedentesMadre}. ${a7.obs_antecedentesMadre || ''}` : '',
    ].filter(Boolean).join(' · '),
    antecedentesViajes: String(a6?.opt_d4 || a6?.entrevista_e4 || ''),
    antecedentesExposicionesAmbientales: String(a6?.opt_d3 || a6?.domicilio_obs_4 || a6?.dom_ambiental || ''),

    tablaVacunasRNI,

    cronologiaClinicaConsolidada: String(a7?.signosCronologicos || ''),
    hallazgosClinicosYParaclinicos: String(a7?.resumenParaclinico || ''),
    revisionRegulatoriaSintesis: '',
    evaluacionPuestoSintesis: [
      a5?.nombrePuesto ? `Puesto: ${a5.nombrePuesto} (${a5.fechaVisita || ''}).` : '',
      a5?.s1_obs_7 ? `Cadena de frío: ${a5.s1_obs_7}.` : '',
      a5?.entrevista_e1 || '',
    ].filter(Boolean).join(' '),

    cohorteDosisAplicadasLote: String(a5?.traz_dosisAplicadasLote || a5?.entrevista_d1 || ''),
    cohortePersonasContactadas: String(a5?.traz_personasVacunadasLote || ''),
    cohorteOtrosEsaviDetectados: String(a5?.traz_otrosEsaviDetalle || a5?.entrevista_d2 || ''),
    cohorteEstadoSeguimiento: a5?.traz_otrosEsaviMismoLote === 'SI' ? 'Con casos adicionales bajo investigación' : 'Seguimiento completado sin conglomerado',
    cohorteObservaciones: String(a5?.traz_otrosEstablecimientosLote || a5?.entrevista_d3 || ''),

    comunicacionIndividualFamiliar: String(a6?.cierre_observacionesFinales || a6?.dom_percepcionFamilia || ''),
    comunicacionComunitariaRumores: String(a6?.opt_e4 || a6?.fase1_nota_9 || a6?.fase1_nota_10 || ''),
    comunicacionMediosLocalNacional: '',

    conclusionesYRecomendaciones: '',
    generadoConIA: false,
    origenBorrador: 'MANUAL',
  };
}

export default function InformeTecnico() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fromReunionCierre = searchParams.get('from') === 'reunion-cierre';
  const { currentRole, userSubRoleSRS, userEmail } = useAuthStore();
  const { casos } = useCasesStore();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingIA, setGeneratingIA] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState<AnexoVIIIInformeData | null>(null);
  const [iaAviso, setIaAviso] = useState<string | null>(null);
  const [saveMsg, setSaveMsg] = useState<{ tipo: 'success' | 'error'; texto: string } | null>(null);

  const casoStore = casos.find((c) => c.id === id);
  const srsPerms = getPermisosSRS({
    role: currentRole,
    subRoleSRS: userSubRoleSRS,
    userEmail,
    equipoRegulatorio: casoStore?.equipoRegulatorio,
  });

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      if (!id) {
        setLoading(false);
        return;
      }
      const [res, savedAnexoVIII] = await Promise.all([
        obtenerExpediente(id),
        obtenerAnexoVIII(id),
      ]);
      if (!active) return;

      if (res.success && res.data) {
        setData(res.data);
        const { expediente, anexos } = res.data;
        const fase1Data =
          typeof expediente?.datos_fase1_json === 'string'
            ? (() => { try { return JSON.parse(expediente.datos_fase1_json); } catch { return {}; } })()
            : (expediente?.datos_fase1_json || {});
        const medicamentosConcomitantes: any[] = Array.isArray(expediente?.medicamentosConcomitantes)
          ? expediente.medicamentosConcomitantes
          : typeof expediente?.medicamentos_concomitantes_json === 'string'
            ? (() => { try { return JSON.parse(expediente.medicamentos_concomitantes_json); } catch { return []; } })()
            : (Array.isArray(fase1Data?.medicamentosConcomitantes) ? fase1Data.medicamentosConcomitantes : []);

        const getAnexo = (tipo: string) => {
          const found: any = anexos?.find((a: any) =>
            String(a.tipo_anexo || '').toLowerCase().includes(tipo.toLowerCase()) ||
            String(a.name || '').toLowerCase().includes(tipo.toLowerCase())
          );
          if (!found) return {};
          if (typeof found.datos_formulario_json === 'string') {
            try { return JSON.parse(found.datos_formulario_json); } catch { return found; }
          }
          return found.datos_formulario_json || found;
        };

        const a7 = getAnexo('clínico') || getAnexo('clinico');
        const a6 = getAnexo('domicilio') || getAnexo('campo');
        const a5 = getAnexo('puesto') || getAnexo('vacunación') || getAnexo('vacunacion');
        const brighton = expediente?.brighton_publicado_json || casoStore?.brightonPublicado || {};

        if (savedAnexoVIII) {
          setForm({
            ...buildInitialAnexoVIII({ id, expediente, fase1Data, medicamentosConcomitantes, a5, a6, a7, brighton }),
            ...savedAnexoVIII,
            tablaVacunasRNI:
              Array.isArray(savedAnexoVIII.tablaVacunasRNI) && savedAnexoVIII.tablaVacunasRNI.length > 0
                ? savedAnexoVIII.tablaVacunasRNI
                : [vacioVacunaRNIRow()],
          });
        } else {
          setForm(
            buildInitialAnexoVIII({ id, expediente, fase1Data, medicamentosConcomitantes, a5, a6, a7, brighton })
          );
        }
      }
      setLoading(false);
    };
    fetchData();
    return () => { active = false; };
  }, [id, casoStore?.brightonPublicado]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!data || !data.expediente || !form) {
    return (
      <Box sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6" color="error">Expediente no encontrado</Typography>
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)} sx={{ mt: 2 }}>
          Volver
        </Button>
      </Box>
    );
  }

  const { expediente, matriz, anexos } = data;
  const estadoFlujoActual = String(casoStore?.estadoFlujo || expediente.estado_flujo || expediente.estadoFlujo || '');
  const canEditAnexoVIII =
    (currentRole === 'ESAVI_INSTITUCIONAL' &&
      ['CONSOLIDADO_ERR', 'EN_REVISION_INSTITUCIONAL', 'EN_REUNION_CIERRE_F5', 'DEVUELTO_A_INSTITUCIONAL'].includes(estadoFlujoActual)) ||
    srsPerms.isCoordinador ||
    srsPerms.isAnalista;

  const fase1Data =
    typeof expediente.datos_fase1_json === 'string'
      ? (() => { try { return JSON.parse(expediente.datos_fase1_json); } catch { return {}; } })()
      : (expediente.datos_fase1_json || {});

  const getAnexoData = (tipo: string) => {
    const found: any = anexos?.find((a: any) =>
      String(a.tipo_anexo || '').toLowerCase().includes(tipo.toLowerCase()) ||
      String(a.name || '').toLowerCase().includes(tipo.toLowerCase())
    );
    if (!found) return {};
    if (typeof found.datos_formulario_json === 'string') {
      try { return JSON.parse(found.datos_formulario_json); } catch { return found; }
    }
    return found.datos_formulario_json || found;
  };

  const a7 = getAnexoData('clínico') || getAnexoData('clinico');
  const a6 = getAnexoData('domicilio') || getAnexoData('campo');
  const a5 = getAnexoData('puesto') || getAnexoData('vacunación') || getAnexoData('vacunacion');
  const a3 = getAnexoData('logística') || getAnexoData('logistica');
  const brighton = expediente.brighton_publicado_json || casoStore?.brightonPublicado || {};

  const equipoRegulatorio =
    typeof expediente.equipo_regulatorio_json === 'string'
      ? (() => { try { return JSON.parse(expediente.equipo_regulatorio_json); } catch { return {}; } })()
      : (expediente.equipoRegulatorio || casoStore?.equipoRegulatorio || {});

  const evaluacionesFase5 = expediente.evaluaciones_fase5 || casoStore?.evaluaciones_fase5 || {};
  const evidencias: any[] = Array.isArray(expediente.archivosAdjuntos)
    ? expediente.archivosAdjuntos
    : (casoStore?.archivosAdjuntos || []);

  const desenlaceStr = String(expediente.desenlace || fase1Data.desenlace || a7.estadoPaciente || '').toLowerCase();
  const esFatal = desenlaceStr.includes('mortal') || desenlaceStr.includes('fallecid') || desenlaceStr.includes('defunc');

  const tituloInforme = esFatal
    ? 'ANEXO VIII (HER-07): INFORME TÉCNICO DE ESAVI GRAVE CON DESENLACE FATAL'
    : 'ANEXO VIII (HER-07): INFORME TÉCNICO DE INVESTIGACIÓN DE ESAVI GRAVE';

  const handlePrint = () => {
    if (editMode) {
      setEditMode(false);
    }
    setTimeout(() => {
      document.body.classList.add('allow-print');
      window.print();
      window.addEventListener(
        'afterprint',
        () => {
          document.body.classList.remove('allow-print');
        },
        { once: true }
      );
      setTimeout(() => {
        document.body.classList.remove('allow-print');
      }, 3000);
    }, 150);
  };

  const handleGenerarBorradorIA = async () => {
    if (!id) return;
    if (form.resumenEjecutivo.trim().length > 20) {
      const ok = window.confirm(
        'Ya existe contenido en el Resumen Ejecutivo. ¿Desea sobrescribir los campos narrativos con un borrador asistido por IA?'
      );
      if (!ok) return;
    }

    setGeneratingIA(true);
    setIaAviso(null);
    const resp = await solicitarBorradorAnexoVIII_IA(id, {
      expediente,
      fase1Data,
      matriz,
      anexoV: a5,
      anexoVI: a6,
      anexoVII: a7,
      brighton,
    });
    setGeneratingIA(false);

    if (resp.success) {
      setForm((prev) =>
        prev
          ? {
              ...prev,
              ...resp.camposSugeridos,
              generadoConIA: true,
              origenBorrador: resp.origen,
              fechaGeneracionBorrador: new Date().toISOString(),
            }
          : prev
      );
      setIaAviso(resp.aviso);
      setEditMode(true);
    }
  };

  const handleGuardarAnexoVIII = async () => {
    if (!id || !form) return;
    const resumenOk = (form.resumenEjecutivo || '').trim().length >= 20;
    const conclusionesOk = (form.conclusionesYRecomendaciones || '').trim().length >= 15;
    if (!resumenOk || !conclusionesOk) {
      setEditMode(true);
      setSaveMsg({
        tipo: 'error',
        texto:
          "Complete al menos el Resumen Ejecutivo (mín. 20 caracteres) y las Conclusiones y Recomendaciones (mín. 15 caracteres), o utilice 'Generar Borrador con IA' antes de guardar el Anexo VIII.",
      });
      return;
    }
    setSaving(true);
    setSaveMsg(null);
    const res = await guardarAnexoVIII(id, {
      ...form,
      actualizadoPor: userEmail || 'Usuario',
    });

    if (res.success) {
      if (import.meta.env.VITE_USE_API === 'true') {
        await actualizarCaso(id, { anexoVIII: true });
        await registrarLog(
          id,
          userEmail || 'Usuario',
          `Anexo VIII (HER-07) guardado${form.generadoConIA ? ` con borrador asistido (${form.origenBorrador})` : ''}.`
        );
      }
      useCasesStore.setState((state) => ({
        casos: state.casos.map((c) => (c.id === id ? { ...c, anexoVIII_completado: true } : c)),
      }));
      setSaveMsg({ tipo: 'success', texto: 'Informe Técnico (Anexo VIII) guardado exitosamente en el expediente.' });
    } else {
      setSaveMsg({ tipo: 'error', texto: res.error || 'No se pudo guardar el Anexo VIII.' });
    }
    setSaving(false);
  };

  const updateVacunaRow = (idx: number, key: keyof VacunaRNIRow, val: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const next = [...prev.tablaVacunasRNI];
      next[idx] = { ...next[idx], [key]: val };
      return { ...prev, tablaVacunasRNI: next };
    });
  };

  // Resumen de conteo C/NC/NA/NE de Anexo V
  const resumenEscalaA5 = (() => {
    const counts = { C: 0, NC: 0, NA: 0, NE: 0 };
    for (let i = 1; i <= 14; i++) {
      const raw = String(a5?.[`s1_chk_${i}`] || '').trim().toUpperCase();
      const norm = raw === 'SI' || raw === 'SÍ' ? 'C' : raw === 'NO' ? 'NC' : raw;
      if (norm === 'C') counts.C += 1;
      else if (norm === 'NC') counts.NC += 1;
      else if (norm === 'NA') counts.NA += 1;
      else if (norm === 'NE') counts.NE += 1;
    }
    return counts;
  })();

  return (
    <Box sx={{ p: { xs: 2, sm: 4 }, maxWidth: 1120, margin: '0 auto', bgcolor: '#fff', color: '#1a1a1a', '@media print': { p: 1 } }}>
      {/* BARRA SUPERIOR DE ACCIONES */}
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        spacing={1.5}
        sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', md: 'center' }, '@media print': { display: 'none' } }}
      >
        <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate(-1)}>
          Volver al Expediente
        </Button>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          {canEditAnexoVIII && (
            <>
              <Button
                variant={editMode ? 'contained' : 'outlined'}
                color="primary"
                startIcon={editMode ? <VisibilityIcon /> : <EditIcon />}
                onClick={() => setEditMode((v) => !v)}
              >
                {editMode ? 'Vista Imprimible' : 'Editar Anexo VIII'}
              </Button>
              <Button
                variant="outlined"
                color="secondary"
                startIcon={<AutoAwesomeIcon />}
                onClick={handleGenerarBorradorIA}
                disabled={generatingIA}
              >
                {generatingIA ? 'Generando borrador...' : 'Generar Borrador con IA'}
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={<SaveIcon />}
                onClick={handleGuardarAnexoVIII}
                disabled={saving}
              >
                {saving ? 'Guardando...' : 'Guardar Anexo VIII'}
              </Button>
            </>
          )}
          <Button variant="contained" color="primary" startIcon={<PrintIcon />} onClick={handlePrint} sx={{ fontWeight: 'bold' }}>
            Imprimir / PDF
          </Button>
        </Stack>
      </Stack>

      {iaAviso && (
        <Alert severity="info" sx={{ mb: 2, '@media print': { display: 'none' } }} onClose={() => setIaAviso(null)}>
          {iaAviso}
        </Alert>
      )}
      {fromReunionCierre && (
        <Alert
          severity="info"
          sx={{ mb: 2, '@media print': { display: 'none' } }}
          action={
            <Button
              color="inherit"
              size="small"
              variant="outlined"
              onClick={() => navigate(`/reunion-cierre/${id}`)}
              sx={{ fontWeight: 'bold' }}
            >
              Volver a Reunión de Cierre (Paso 3)
            </Button>
          }
        >
          <strong>Paso 2 de Fase 5.1 (Anexo VIII):</strong> Genere o edite el Informe Técnico y haga clic en <em>Guardar Anexo VIII</em>; luego regrese a Reunión de Cierre para remitir el expediente a SRS.
        </Alert>
      )}
      {saveMsg && (
        <Alert
          severity={saveMsg.tipo}
          sx={{ mb: 2, '@media print': { display: 'none' } }}
          onClose={() => setSaveMsg(null)}
          action={
            saveMsg.tipo === 'success' && fromReunionCierre ? (
              <Button
                color="inherit"
                size="small"
                variant="outlined"
                onClick={() => navigate(`/reunion-cierre/${id}`)}
                sx={{ fontWeight: 'bold' }}
              >
                Regresar a Reunión de Cierre (Remitir a SRS)
              </Button>
            ) : undefined
          }
        >
          {saveMsg.texto}
        </Alert>
      )}

      {/* ENCABEZADO OFICIAL */}
      <Box sx={{ textAlign: 'center', mb: 3, borderBottom: '2px solid #002b49', pb: 2 }}>
        <Typography variant="overline" sx={{ letterSpacing: 1.5, fontWeight: 'bold', color: '#555', display: 'block' }}>
          REPÚBLICA DE EL SALVADOR · SISTEMA NACIONAL INTEGRADO DE SALUD (SNIS)
        </Typography>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#002b49' }}>
          SUPERINTENDENCIA DE REGULACIÓN SANITARIA (SRS) · CENTRO NACIONAL DE FARMACOVIGILANCIA
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Documento SGC 05.03.01.HER.202608dd-07 · Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV)
        </Typography>
        <Typography variant="h6" sx={{ fontWeight: 'bold', mt: 1.5, color: '#002b49', textTransform: 'uppercase' }}>
          {tituloInforme}
        </Typography>
        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 1, mt: 1, flexWrap: 'wrap' }}>
          <Chip label={`Expediente / NCA: ${expediente.id || id}`} size="small" color="primary" sx={{ fontWeight: 'bold' }} />
          {(fase1Data.numeroNotificacionFacedra || expediente.numero_notificacion) && (
            <Chip label={`FACEDRA: ${fase1Data.numeroNotificacionFacedra || expediente.numero_notificacion}`} size="small" color="secondary" sx={{ fontWeight: 'bold' }} />
          )}
          <Chip label={`Estado: ${estadoFlujoActual || 'Activo'}`} size="small" color={esFatal ? 'error' : 'success'} />
          <Chip label={`Riesgo: ${expediente.riesgo || matriz?.nivel_riesgo_final || 'No evaluado'}`} size="small" variant="outlined" color="warning" />
          {form.certezaBrighton && (
            <Chip label={`Brighton: ${form.certezaBrighton}`} size="small" color="info" />
          )}
          {form.generadoConIA && (
            <Chip
              size="small"
              icon={<AutoAwesomeIcon />}
              color="secondary"
              variant="outlined"
              label={form.origenBorrador === 'VERTEX_AI_BACKEND' ? 'Asistido por Vertex AI' : 'Borrador Preliminar Asistido'}
            />
          )}
        </Box>
      </Box>

      {/* ================= 1. DATOS GENERALES Y TRAZABILIDAD REGULATORIA ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        1. DATOS GENERALES, CERTEZA BRIGHTON Y TRAZABILIDAD REGULATORIA
      </Typography>

      {editMode ? (
        <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth size="small" label="País" slotProps={{ inputLabel: { shrink: true } }} value={form.pais} onChange={(e) => setForm({ ...form, pais: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth size="small" label="Nivel subnacional de reporte" slotProps={{ inputLabel: { shrink: true } }} value={form.nivelSubnacionalReporte} onChange={(e) => setForm({ ...form, nivelSubnacionalReporte: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth size="small" label="Nivel subnacional de residencia" slotProps={{ inputLabel: { shrink: true } }} value={form.nivelSubnacionalResidencia} onChange={(e) => setForm({ ...form, nivelSubnacionalResidencia: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField
                select
                fullWidth
                size="small"
                label="Certeza diagnóstica Brighton"
                slotProps={{ inputLabel: { shrink: true } }}
                value={form.certezaBrighton}
                onChange={(e) => setForm({ ...form, certezaBrighton: e.target.value })}
              >
                <MenuItem value="">Sin definir</MenuItem>
                <MenuItem value="Nivel 1 (Máxima certeza)">Nivel 1 (Máxima certeza)</MenuItem>
                <MenuItem value="Nivel 2 (Certeza intermedia)">Nivel 2 (Certeza intermedia)</MenuItem>
                <MenuItem value="Nivel 3 (Certeza mínima)">Nivel 3 (Certeza mínima)</MenuItem>
                <MenuItem value="Nivel 4 (Reporte insuficiente)">Nivel 4 (Reporte insuficiente)</MenuItem>
                <MenuItem value="Nivel 5 (Descartado / No es un caso)">Nivel 5 (No es un caso)</MenuItem>
              </TextField>
            </Grid>
            <Grid size={{ xs: 12, sm: 8 }}>
              <TextField fullWidth size="small" label="Diagnóstico según definición de caso Brighton" slotProps={{ inputLabel: { shrink: true } }} value={form.diagnosticoBrighton} onChange={(e) => setForm({ ...form, diagnosticoBrighton: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha notificación nacional" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaNotificacionNacional} onChange={(e) => setForm({ ...form, fechaNotificacionNacional: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha inicio investigación" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaInicioInvestigacion} onChange={(e) => setForm({ ...form, fechaInicioInvestigacion: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha autopsia verbal" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaAutopsiaVerbal} onChange={(e) => setForm({ ...form, fechaAutopsiaVerbal: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha defunción (si aplica)" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaDefuncion} onChange={(e) => setForm({ ...form, fechaDefuncion: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha necropsia (si aplica)" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaNecropsia} onChange={(e) => setForm({ ...form, fechaNecropsia: e.target.value })} />
            </Grid>
            <Grid size={{ xs: 12, sm: 4 }}>
              <TextField fullWidth type="date" size="small" label="Fecha evaluación causalidad" slotProps={{ inputLabel: { shrink: true } }} value={form.fechaEvaluacionCausalidad} onChange={(e) => setForm({ ...form, fechaEvaluacionCausalidad: e.target.value })} />
            </Grid>
          </Grid>
        </Paper>
      ) : null}

      <TableContainer component={Paper} variant="outlined" sx={{ mb: 3, borderRadius: 0 }}>
        <Table size="small">
          <TableBody>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold', width: '25%', bgcolor: '#fafafa' }}>Paciente / Documento</TableCell>
              <TableCell sx={{ width: '25%' }}>
                {fase1Data.nombrePaciente || expediente.nombre_paciente || expediente.paciente || 'Confidencial'} ({fase1Data.pacienteDUI || expediente.paciente_dui || 'N/A'})
              </TableCell>
              <TableCell sx={{ fontWeight: 'bold', width: '25%', bgcolor: '#fafafa' }}>País y Nivel Subnacional</TableCell>
              <TableCell sx={{ width: '25%' }}>{form.pais} · Reporte: {form.nivelSubnacionalReporte || 'N/A'}</TableCell>
            </TableRow>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Edad / Sexo / Residencia</TableCell>
              <TableCell>
                {expediente.edad || fase1Data.edad || 'N/A'} {expediente.unidad_edad || fase1Data.unidadEdad || 'Años'} · {expediente.sexo || fase1Data.genero || 'N/A'} ({form.nivelSubnacionalResidencia || 'N/A'})
              </TableCell>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Certeza Brighton Collaboration</TableCell>
              <TableCell sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                {form.certezaBrighton || 'Pendiente'} {form.diagnosticoBrighton ? `— ${form.diagnosticoBrighton}` : ''}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Notificación Nacional / Inicio Inv.</TableCell>
              <TableCell>Notif: {form.fechaNotificacionNacional || 'N/A'} · Inv: {form.fechaInicioInvestigacion || 'N/A'}</TableCell>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Autopsia Verbal / Necropsia / Defunción</TableCell>
              <TableCell>
                AV: {form.fechaAutopsiaVerbal || 'N/A'} · Nec: {form.fechaNecropsia || 'N/A'} · Def: {form.fechaDefuncion || 'N/A'}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Establecimiento Notificador / Vacunación</TableCell>
              <TableCell>
                {expediente.establecimiento_notificador || expediente.establecimiento || 'N/A'} / {expediente.establecimiento_vacunacion || a7.lugarVacunacion || 'N/A'}
              </TableCell>
              <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Evaluación Causalidad / Desenlace</TableCell>
              <TableCell sx={{ fontWeight: 'bold', color: esFatal ? 'error.main' : 'success.main' }}>
                {form.fechaEvaluacionCausalidad || 'Pendiente'} · {expediente.desenlace || fase1Data.desenlace || (esFatal ? 'Defunción' : 'No fatal')}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      {/* ================= 2. RESUMEN EJECUTIVO ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        2. RESUMEN EJECUTIVO DE LA INVESTIGACIÓN
      </Typography>
      <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 3 }}>
        {editMode ? (
          <TextField
            fullWidth
            multiline
            minRows={4}
            label="Resumen ejecutivo consolidado"
            slotProps={{ inputLabel: { shrink: true } }}
            value={form.resumenEjecutivo}
            onChange={(e) => setForm({ ...form, resumenEjecutivo: e.target.value })}
          />
        ) : (
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
            {form.resumenEjecutivo || 'Sin resumen ejecutivo redactado aún.'}
          </Typography>
        )}
      </Box>

      {/* ================= 3. TABLA RNI (HASTA 4 VACUNAS × 16 VARIABLES) ================= */}
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', bgcolor: '#f0f4f8', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', color: '#002b49' }}>
          3. REGISTRO NOMINAL DE INMUNIZACIONES (RNI) — HASTA 4 VACUNAS × 16 VARIABLES (HER-07)
        </Typography>
        {editMode && form.tablaVacunasRNI.length < 4 && (
          <Button
            size="small"
            startIcon={<AddCircleIcon />}
            onClick={() => setForm({ ...form, tablaVacunasRNI: [...form.tablaVacunasRNI, vacioVacunaRNIRow()] })}
          >
            Agregar Vacuna (máx. 4)
          </Button>
        )}
      </Stack>

      {editMode ? (
        <Stack spacing={2} sx={{ mb: 3 }}>
          {form.tablaVacunasRNI.map((row, idx) => (
            <Paper key={idx} variant="outlined" sx={{ p: 2, bgcolor: idx === 0 ? '#fffde7' : '#fafafa' }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
                  Vacuna #{idx + 1} {idx === 0 ? '(Sospechosa Principal)' : '(Concomitante / Adicional)'}
                </Typography>
                {form.tablaVacunasRNI.length > 1 && (
                  <IconButton
                    size="small"
                    color="error"
                    onClick={() =>
                      setForm({
                        ...form,
                        tablaVacunasRNI: form.tablaVacunasRNI.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
              </Stack>
              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="1. Nombre vacuna" slotProps={{ inputLabel: { shrink: true } }} value={row.nombreVacuna} onChange={(e) => updateVacunaRow(idx, 'nombreVacuna', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="2. Fabricante" slotProps={{ inputLabel: { shrink: true } }} value={row.fabricante} onChange={(e) => updateVacunaRow(idx, 'fabricante', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="3. Lote" slotProps={{ inputLabel: { shrink: true } }} value={row.lote} onChange={(e) => updateVacunaRow(idx, 'lote', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="4. Fecha vencimiento" slotProps={{ inputLabel: { shrink: true } }} value={row.fechaVencimiento} onChange={(e) => updateVacunaRow(idx, 'fechaVencimiento', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="5. Número de dosis" slotProps={{ inputLabel: { shrink: true } }} value={row.numeroDosis} onChange={(e) => updateVacunaRow(idx, 'numeroDosis', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="6. Fecha aplicación" slotProps={{ inputLabel: { shrink: true } }} value={row.fechaAplicacion} onChange={(e) => updateVacunaRow(idx, 'fechaAplicacion', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="7. Hora aplicación" slotProps={{ inputLabel: { shrink: true } }} value={row.horaAplicacion} onChange={(e) => updateVacunaRow(idx, 'horaAplicacion', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="8. Vía administración" slotProps={{ inputLabel: { shrink: true } }} value={row.viaAdministracion} onChange={(e) => updateVacunaRow(idx, 'viaAdministracion', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="9. Sitio anatómico" slotProps={{ inputLabel: { shrink: true } }} value={row.sitioAnatomico} onChange={(e) => updateVacunaRow(idx, 'sitioAnatomico', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}>
                  <TextField select fullWidth size="small" label="10. Vial (Mono/Multi)" slotProps={{ inputLabel: { shrink: true } }} value={row.tipoVial} onChange={(e) => updateVacunaRow(idx, 'tipoVial', e.target.value)}>
                    <MenuItem value="">N/E</MenuItem>
                    <MenuItem value="Monodosis">Monodosis</MenuItem>
                    <MenuItem value="Multidosis">Multidosis</MenuItem>
                  </TextField>
                </Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="11. Volumen (mL)" slotProps={{ inputLabel: { shrink: true } }} value={row.volumenMl} onChange={(e) => updateVacunaRow(idx, 'volumenMl', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="12. Diluyente" slotProps={{ inputLabel: { shrink: true } }} value={row.diluyenteNombre} onChange={(e) => updateVacunaRow(idx, 'diluyenteNombre', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="13. Lote diluyente" slotProps={{ inputLabel: { shrink: true } }} value={row.diluyenteLote} onChange={(e) => updateVacunaRow(idx, 'diluyenteLote', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="14. Vencimiento diluyente" slotProps={{ inputLabel: { shrink: true } }} value={row.diluyenteVencimiento} onChange={(e) => updateVacunaRow(idx, 'diluyenteVencimiento', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="15. Establecimiento" slotProps={{ inputLabel: { shrink: true } }} value={row.establecimientoVacunador} onChange={(e) => updateVacunaRow(idx, 'establecimientoVacunador', e.target.value)} /></Grid>
                <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="16. Motivo vacunación" slotProps={{ inputLabel: { shrink: true } }} value={row.motivoVacunacion} onChange={(e) => updateVacunaRow(idx, 'motivoVacunacion', e.target.value)} /></Grid>
              </Grid>
            </Paper>
          ))}
        </Stack>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ mb: 3, borderRadius: 0, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead sx={{ bgcolor: '#e3f2fd' }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', minWidth: 180 }}>Variable RNI (16 campos)</TableCell>
                {form.tablaVacunasRNI.map((_, idx) => (
                  <TableCell key={idx} sx={{ fontWeight: 'bold', minWidth: 160 }}>
                    Vacuna #{idx + 1}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {(
                [
                  ['1. Nombre de vacuna', 'nombreVacuna'],
                  ['2. Fabricante', 'fabricante'],
                  ['3. Número de lote', 'lote'],
                  ['4. Fecha de vencimiento', 'fechaVencimiento'],
                  ['5. Número de dosis', 'numeroDosis'],
                  ['6. Fecha aplicación', 'fechaAplicacion'],
                  ['7. Hora aplicación', 'horaAplicacion'],
                  ['8. Vía de administración', 'viaAdministracion'],
                  ['9. Sitio anatómico', 'sitioAnatomico'],
                  ['10. Presentación vial', 'tipoVial'],
                  ['11. Volumen (mL)', 'volumenMl'],
                  ['12. Diluyente utilizado', 'diluyenteNombre'],
                  ['13. Lote del diluyente', 'diluyenteLote'],
                  ['14. Vencimiento diluyente', 'diluyenteVencimiento'],
                  ['15. Establecimiento vacunador', 'establecimientoVacunador'],
                  ['16. Motivo de vacunación', 'motivoVacunacion'],
                ] as Array<[string, keyof VacunaRNIRow]>
              ).map(([label, key]) => (
                <TableRow key={key}>
                  <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>{label}</TableCell>
                  {form.tablaVacunasRNI.map((row, idx) => (
                    <TableCell key={idx}>{row[key] || 'N/A'}</TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* ================= 4. ANTECEDENTES MÉDICOS Y EPIDEMIOLÓGICOS AMPLIADOS ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        4. ANTECEDENTES MÉDICOS Y EPIDEMIOLÓGICOS AMPLIADOS (HER-07)
      </Typography>
      {editMode ? (
        <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Antecedentes clínicos / hospitalización (30d)" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesClinicos30d} onChange={(e) => setForm({ ...form, antecedentesClinicos30d: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Antecedentes quirúrgicos" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesQuirurgicos} onChange={(e) => setForm({ ...form, antecedentesQuirurgicos: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Antecedentes perinatales / obstétricos" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesPerinatales} onChange={(e) => setForm({ ...form, antecedentesPerinatales: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Medicamentos, herbales, inmunomoduladores y transfusiones" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesMedicamentosHerbales} onChange={(e) => setForm({ ...form, antecedentesMedicamentosHerbales: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Consumo / exposición a sustancias psicoactivas" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesSustanciasPsicoactivas} onChange={(e) => setForm({ ...form, antecedentesSustanciasPsicoactivas: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Antecedentes familiares y antecedentes médicos de la madre" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesFamiliaresYMadre} onChange={(e) => setForm({ ...form, antecedentesFamiliaresYMadre: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Antecedentes de viajes recientes" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesViajes} onChange={(e) => setForm({ ...form, antecedentesViajes: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 6 }}><TextField fullWidth multiline minRows={2} size="small" label="Exposiciones ambientales / laborales" slotProps={{ inputLabel: { shrink: true } }} value={form.antecedentesExposicionesAmbientales} onChange={(e) => setForm({ ...form, antecedentesExposicionesAmbientales: e.target.value })} /></Grid>
          </Grid>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ mb: 3, borderRadius: 0 }}>
          <Table size="small">
            <TableBody>
              <TableRow><TableCell sx={{ fontWeight: 'bold', width: '32%', bgcolor: '#fafafa' }}>Clínicos / Hospitalizaciones (30 días)</TableCell><TableCell>{form.antecedentesClinicos30d || 'Sin registro'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Antecedentes Quirúrgicos</TableCell><TableCell>{form.antecedentesQuirurgicos || 'Sin antecedentes quirúrgicos reportados'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Antecedentes Perinatales / Gestación</TableCell><TableCell>{form.antecedentesPerinatales || 'No aplica / sin alteraciones'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Medicamentos, Herbales, Inmunomoduladores / Transfusiones</TableCell><TableCell>{form.antecedentesMedicamentosHerbales || 'Sin consumo reportado'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Sustancias Psicoactivas</TableCell><TableCell>{form.antecedentesSustanciasPsicoactivas || 'Sin reporte de exposición'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Antecedentes Familiares y de la Madre</TableCell><TableCell>{form.antecedentesFamiliaresYMadre || 'Sin antecedentes familiares relevantes'}</TableCell></TableRow>
              <TableRow><TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Viajes y Exposiciones Ambientales</TableCell><TableCell>{[form.antecedentesViajes, form.antecedentesExposicionesAmbientales].filter(Boolean).join(' · ') || 'Sin viajes ni exposiciones relevantes'}</TableCell></TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* ================= 5. CRONOLOGÍA CLÍNICA, PARACLÍNICOS Y NECROPSIA ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        5. CRONOLOGÍA CLÍNICA, HALLAZGOS PARACLÍNICOS Y NECROPSIA (ANEXO VII)
      </Typography>
      <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 3 }}>
        {editMode ? (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={3} size="small" label="Cronología clínica consolidada" slotProps={{ inputLabel: { shrink: true } }} value={form.cronologiaClinicaConsolidada} onChange={(e) => setForm({ ...form, cronologiaClinicaConsolidada: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={3} size="small" label="Hallazgos clínicos, paraclínicos y necropsia" slotProps={{ inputLabel: { shrink: true } }} value={form.hallazgosClinicosYParaclinicos} onChange={(e) => setForm({ ...form, hallazgosClinicosYParaclinicos: e.target.value })} /></Grid>
          </Grid>
        ) : (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Diagnóstico Clínico Principal:</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'primary.main' }}>{a7.diagnosticoFinal || expediente.diagnostico_principal || expediente.sintomas || 'N/A'}</Typography>
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>¿Se realizó autopsia / necropsia?</Typography>
              <Typography variant="body2">{a7.seRealizoAutopsia || (esFatal ? 'No especificado' : 'No aplica')}</Typography>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Cronología Clínica:</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{form.cronologiaClinicaConsolidada || 'Sin cronología consolidada.'}</Typography>
            </Grid>
            <Grid size={{ xs: 12 }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 'bold', display: 'block' }}>Hallazgos Clínicos y Paraclínicos:</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{form.hallazgosClinicosYParaclinicos || 'Sin hallazgos paraclínicos adicionales.'}</Typography>
            </Grid>
          </Grid>
        )}
      </Box>

      {/* ================= 6. REVISIÓN REGULATORIA, PUESTO (ANEXO V) Y SEGUIMIENTO A COHORTE ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        6. REVISIÓN REGULATORIA, PUESTO DE VACUNACIÓN (ANEXO V) Y SEGUIMIENTO A COHORTE
      </Typography>
      <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 3 }}>
        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1, mb: 2 }}>
          <Chip size="small" color="success" label={`Anexo V Cumple (C): ${resumenEscalaA5.C}`} />
          <Chip size="small" color="error" label={`No Cumple (NC): ${resumenEscalaA5.NC}`} />
          <Chip size="small" label={`No Aplica (NA): ${resumenEscalaA5.NA}`} />
          <Chip size="small" color="warning" label={`No Evaluable (NE): ${resumenEscalaA5.NE}`} />
        </Stack>

        {editMode ? (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Síntesis de revisión regulatoria (global / regional / nacional)" slotProps={{ inputLabel: { shrink: true } }} value={form.revisionRegulatoriaSintesis} onChange={(e) => setForm({ ...form, revisionRegulatoriaSintesis: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Evaluación programática del puesto de vacunación" slotProps={{ inputLabel: { shrink: true } }} value={form.evaluacionPuestoSintesis} onChange={(e) => setForm({ ...form, evaluacionPuestoSintesis: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="Cohorte: Dosis aplicadas lote" slotProps={{ inputLabel: { shrink: true } }} value={form.cohorteDosisAplicadasLote} onChange={(e) => setForm({ ...form, cohorteDosisAplicadasLote: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="Cohorte: Personas contactadas" slotProps={{ inputLabel: { shrink: true } }} value={form.cohortePersonasContactadas} onChange={(e) => setForm({ ...form, cohortePersonasContactadas: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="Cohorte: Otros ESAVI detectados" slotProps={{ inputLabel: { shrink: true } }} value={form.cohorteOtrosEsaviDetectados} onChange={(e) => setForm({ ...form, cohorteOtrosEsaviDetectados: e.target.value })} /></Grid>
            <Grid size={{ xs: 12, sm: 3 }}><TextField fullWidth size="small" label="Cohorte: Estado seguimiento" slotProps={{ inputLabel: { shrink: true } }} value={form.cohorteEstadoSeguimiento} onChange={(e) => setForm({ ...form, cohorteEstadoSeguimiento: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Observaciones de seguimiento a cohorte de vacunados" slotProps={{ inputLabel: { shrink: true } }} value={form.cohorteObservaciones} onChange={(e) => setForm({ ...form, cohorteObservaciones: e.target.value })} /></Grid>
          </Grid>
        ) : (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Revisión regulatoria: </strong>{form.revisionRegulatoriaSintesis || 'Sin alertas de calidad o retiro de lote vigentes reportadas.'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Evaluación del puesto: </strong>{form.evaluacionPuestoSintesis || 'Sin desviaciones programáticas consignadas.'}</Typography></Grid>
            <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2"><strong>Dosis aplicadas del lote: </strong>{form.cohorteDosisAplicadasLote || 'N/A'}</Typography></Grid>
            <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2"><strong>Vacunados contactados: </strong>{form.cohortePersonasContactadas || 'N/A'}</Typography></Grid>
            <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2"><strong>Otros ESAVI en cohorte: </strong>{form.cohorteOtrosEsaviDetectados || 'Ninguno'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Seguimiento a cohorte ({form.cohorteEstadoSeguimiento || 'Evaluado'}): </strong>{form.cohorteObservaciones || 'Sin observaciones adicionales.'}</Typography></Grid>
          </Grid>
        )}
      </Box>

      {/* ================= 7. DOMICILIO (ANEXO VI) Y SITUACIÓN COMUNICACIONAL ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        7. INVESTIGACIÓN DOMICILIARIA (ANEXO VI) Y SITUACIÓN COMUNICACIONAL DEL EVENTO
      </Typography>
      <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 3 }}>
        {editMode ? (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Situación comunicacional: Percepción individual / familiar" slotProps={{ inputLabel: { shrink: true } }} value={form.comunicacionIndividualFamiliar} onChange={(e) => setForm({ ...form, comunicacionIndividualFamiliar: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Situación comunicacional: Percepción comunitaria y rumores" slotProps={{ inputLabel: { shrink: true } }} value={form.comunicacionComunitariaRumores} onChange={(e) => setForm({ ...form, comunicacionComunitariaRumores: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={2} size="small" label="Situación comunicacional: Repercusión en medios locales / nacionales" slotProps={{ inputLabel: { shrink: true } }} value={form.comunicacionMediosLocalNacional} onChange={(e) => setForm({ ...form, comunicacionMediosLocalNacional: e.target.value })} /></Grid>
            <Grid size={{ xs: 12 }}><TextField fullWidth multiline minRows={3} size="small" label="Conclusiones del Equipo Coordinador y recomendaciones" slotProps={{ inputLabel: { shrink: true } }} value={form.conclusionesYRecomendaciones} onChange={(e) => setForm({ ...form, conclusionesYRecomendaciones: e.target.value })} /></Grid>
          </Grid>
        ) : (
          <Grid container spacing={2}>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Entorno domiciliario y búsqueda activa (Anexo VI): </strong>{a6?.opt_e1 || a6?.entrevista_casosAdicionales || 'Sin casos secundarios comunitarios reportados.'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Comunicación individual / familiar: </strong>{form.comunicacionIndividualFamiliar || 'Devolución respetuosa realizada sin incidentes.'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Comunicación comunitaria / rumores: </strong>{form.comunicacionComunitariaRumores || 'Sin rumores comunitarios detectados.'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2"><strong>Repercusión en medios (local / nacional): </strong>{form.comunicacionMediosLocalNacional || 'Sin cobertura mediática adversa reportada.'}</Typography></Grid>
            <Grid size={{ xs: 12 }}><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}><strong>Conclusiones del Equipo Coordinador: </strong>{form.conclusionesYRecomendaciones || 'Investigación integrada concluida y remitida para evaluación CONAFAV.'}</Typography></Grid>
          </Grid>
        )}
      </Box>

      {/* ================= 8. EVIDENCIAS, EQUIPO, AUDITORÍA Y CONAFAV ================= */}
      <Typography variant="subtitle2" sx={{ fontWeight: 'bold', bgcolor: '#f0f4f8', color: '#002b49', p: 1, mb: 1, borderLeft: '4px solid #002b49' }}>
        8. EVIDENCIAS (ANEXOS III Y I), EQUIPO INVESTIGADOR, AUDITORÍA Y DICTAMEN CONAFAV
      </Typography>
      <Box sx={{ p: 2, border: '1px solid #e0e0e0', mb: 3 }}>
        <Typography variant="body2" sx={{ mb: 1.5 }}>
          <strong>Validación Logística ERR (Anexo III): </strong>
          {a3.observaciones || 'Requisitos logísticos de despliegue verificados.'}
        </Typography>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
          <AttachFileIcon fontSize="small" /> Evidencias en Repositorio Anexo I ({evidencias.length})
        </Typography>
        {evidencias.length > 0 && (
          <TableContainer component={Paper} variant="outlined" sx={{ mb: 2, borderRadius: 0 }}>
            <Table size="small">
              <TableHead sx={{ bgcolor: '#fafafa' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 'bold' }}>Documento</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Categoría</TableCell>
                  <TableCell sx={{ fontWeight: 'bold' }}>Fecha</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {evidencias.map((ev, idx) => (
                  <TableRow key={idx}>
                    <TableCell>{ev.name}</TableCell>
                    <TableCell><Chip label={String(ev.categoria || 'General').toUpperCase()} size="small" variant="outlined" /></TableCell>
                    <TableCell>{ev.fecha_subida ? new Date(ev.fecha_subida).toLocaleDateString() : 'N/A'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}

        <TableContainer component={Paper} variant="outlined" sx={{ mb: 2, borderRadius: 0 }}>
          <Table size="small">
            <TableBody>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', width: '30%', bgcolor: '#fafafa' }}>Equipo ERR Local</TableCell>
                <TableCell>
                  Clínico: {a7.eq_farma_nombre || 'Asignado'} · Inmuno: {a7.eq_inmuno_nombre || 'Asignado'} · Epidemio: {a7.eq_epi_nombre || 'Asignado'}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Equipo Regulatorio SRS</TableCell>
                <TableCell>
                  Coordinador: {equipoRegulatorio.coordinador || 'SRS'} · Analista: {equipoRegulatorio.analista || 'SRS'}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Matriz de Riesgo (Fase 2)</TableCell>
                <TableCell>
                  {expediente.riesgo || matriz?.nivel_riesgo_final || 'No evaluado'} (Versión: {matriz?.version_matriz || 'v1'})
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell sx={{ fontWeight: 'bold', bgcolor: '#fafafa' }}>Control de Calidad Fase 5.1</TableCell>
                <TableCell>
                  Anexo V: {evaluacionesFase5['Anexo V (Puesto de Vacunación)']?.estado || 'Aprobado'} · Anexo VI: {evaluacionesFase5['Anexo VI (Domiciliaria)']?.estado || 'Aprobado'} · Anexo VII: {evaluacionesFase5['Anexo VII (Clínico)']?.estado || 'Aprobado'}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>

        {expediente.dictamen_clasificacion || expediente.dictamenData || casoStore?.dictamenData ? (
          <Box sx={{ p: 2, border: '2px solid #2e7d32', bgcolor: '#f1f8e9' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <GavelIcon color="success" />
              <Typography variant="subtitle1" color="success.dark" sx={{ fontWeight: 'bold' }}>
                Dictamen de Causalidad OMS (CONAFAV):{' '}
                {expediente.dictamen_clasificacion || expediente.dictamenData?.clasificacionFinal || casoStore?.dictamenData?.clasificacionFinal}
              </Typography>
            </Box>
            <Typography variant="body2">
              {expediente.dictamen_comentarios || expediente.dictamenData?.justificacionCausalidad || casoStore?.dictamenData?.justificacionCausalidad || ''}
            </Typography>
          </Box>
        ) : (
          <Alert severity="info">
            <strong>Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV):</strong> Pendiente de sesión deliberativa de causalidad OMS.
          </Alert>
        )}
      </Box>

      {/* PIE DE FIRMAS PARA VERSIÓN IMPRESA */}
      <Box sx={{ mt: 4, pt: 3, borderTop: '1px solid #ccc', display: 'flex', justifyContent: 'space-around', textAlign: 'center' }}>
        <Box sx={{ width: '40%' }}>
          <Box sx={{ borderBottom: '1px solid #000', mb: 1, height: 40 }} />
          <Typography variant="caption" sx={{ fontWeight: 'bold', display: 'block' }}>
            Equipo Coordinador / {equipoRegulatorio.coordinador || 'Secretariado Técnico SRS'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Superintendencia de Regulación Sanitaria (SRS)
          </Typography>
        </Box>
        <Box sx={{ width: '40%' }}>
          <Box sx={{ borderBottom: '1px solid #000', mb: 1, height: 40 }} />
          <Typography variant="caption" sx={{ fontWeight: 'bold', display: 'block' }}>
            Comité Nacional de Farmacovigilancia de Vacunas (CONAFAV)
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Sistema Nacional Integrado de Salud · El Salvador
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
