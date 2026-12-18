import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Autocomplete, Box, Paper, Typography, Grid, TextField, Button, MenuItem, Divider, Alert, Checkbox, FormControlLabel, Chip, LinearProgress } from '@mui/material';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import SaveIcon from '@mui/icons-material/Save';
import AddIcon from '@mui/icons-material/Add';
import { useNavigate, useParams } from 'react-router-dom';
import { useCasesStore } from '../../../store/useCasesStore';
import { useAuthStore, type MockUser } from '../../../store/useAuthStore';
import { useCatalogStore } from '../../../store/useCatalogStore';
import { listarUsuarios } from '../../../services/adminService';
import { guardarEnSheets, registrarLog, crearNotificacion, obtenerExpediente } from '../../../services/firebaseService';

export default function AsignacionERR() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { userEmail, currentRole } = useAuthStore();
  const { establecimientos } = useCatalogStore();
  const avanzarCaso = useCasesStore(state => state.avanzarCaso);
  const asignarMiembrosERR = useCasesStore(state => state.asignarMiembrosERR);
  const guardarEquipoCoordinadorNacionalStore = useCasesStore(state => state.guardarEquipoCoordinadorNacionalStore);
  const casoActual = useCasesStore(state => state.casos.find(c => c.id === id));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [usuariosBD, setUsuariosBD] = useState<MockUser[]>([]);
  const [loadingUsuarios, setLoadingUsuarios] = useState(true);

  // Estado local para apoyos (Casos Críticos)
  const [apoyoManualNombre, setApoyoManualNombre] = useState('');
  const [apoyoManualCargo, setApoyoManualCargo] = useState('');
  const [apoyosManuales, setApoyosManuales] = useState<{nombre: string, cargo: string}[]>([]);
  const [apoyosSistema, setApoyosSistema] = useState<{email: string, permiso: 'VER' | 'LLENAR', areaApoyo?: string}[]>([]);

    const getOpcionesLocal = (rolBase: 'ESAVI' | 'INMUNO' | 'EPIDEMIO', instNombre: string) => {
    const norm = normalizeEstablecimiento(instNombre).toLowerCase().trim();
    let opts = usuariosBD.filter(u => {
      const roleOk = String(u.role).includes(rolBase) || (rolBase === 'ESAVI' && String(u.role).includes('LOCAL'));
      const estOk = !norm || normalizeEstablecimiento(u.establecimiento).toLowerCase().trim() === norm;
      return roleOk && estOk;
    });

    if (opts.length === 0 && norm) {
      opts = usuariosBD.filter(u => String(u.role).includes(rolBase) || String(u.role).includes('LOCAL'));
    }
    return opts;
  };

  const normalizeEstablecimiento = (est: string | undefined) => {
    if (!est) return '';
    const upper = est.toUpperCase().trim();
    if (upper === 'OFICINA CENTRAL MINSAL') return 'Nivel Central MINSAL';
    if (upper === 'OFICINA CENTRAL ISSS') return 'Nivel Central ISSS';
    if (upper === 'UCSF SAN JACINTO') return 'Unidad de Salud San Jacinto';
    return est;
  };

  useEffect(() => {
    setLoadingUsuarios(true);
    listarUsuarios()
      .then(res => {
        if (res.success) {
          const normalized = (res.data as any[]).map(u => ({
            ...u,
            establecimiento: normalizeEstablecimiento(u.establecimiento)
          }));
          setUsuariosBD(normalized);
        }
      })
      .finally(() => {
        setLoadingUsuarios(false);
      });
  }, []);

  const [chkReporte, setChkReporte] = useState(false);
  // Detección de nivel de riesgo
  const riesgoStr = casoActual?.riesgo?.toUpperCase() || '';
  const esRiesgoAlto = riesgoStr.includes('ALTO') || riesgoStr.includes('CRÍTICO') || riesgoStr.includes('CRITICO') || riesgoStr.includes('NACIONAL');
  const esRiesgoCritico = riesgoStr.includes('CRÍTICO') || riesgoStr.includes('CRITICO') || riesgoStr.includes('NACIONAL');

  // Equipo Coordinador Nacional (POE — casos Críticos)
  const [nacSRS, setNacSRS] = useState(casoActual?.equipoCoordinadorNacional?.representanteSRS || '');
  const [nacDI, setNacDI] = useState(casoActual?.equipoCoordinadorNacional?.representanteDI || '');
  const [nacDE, setNacDE] = useState(casoActual?.equipoCoordinadorNacional?.representanteDE || '');
  const [nacRefNoPerm, setNacRefNoPerm] = useState(casoActual?.equipoCoordinadorNacional?.referenteNoPermanente || '');

  const buildNacionalOptions = (pred: (u: MockUser) => boolean): string[] => {
    const activos = usuariosBD.filter((u) => u.activo !== false);
    const filtrados = activos.filter(pred);
    const fuente = filtrados.length > 0 ? filtrados : activos;
    return Array.from(new Set(fuente.map((u) => `${u.name} (${u.email})`)));
  };

  const opcionesNacSRS = buildNacionalOptions((u) => String(u.role) === 'SECRETARIADO');
  const opcionesNacDI = buildNacionalOptions((u) => String(u.role).includes('INMUNO'));
  const opcionesNacDE = buildNacionalOptions((u) => String(u.role).includes('EPIDEMIO'));
  const opcionesNacRefNoPerm = buildNacionalOptions((u) => String(u.role).includes('INSTITUCIONAL'));

  const { control, handleSubmit, watch, setValue, reset, getValues } = useForm({
    defaultValues: {
      inst_farmacovigilancia: '', farmacovigilancia: '',
      inst_inmunizaciones: '', inmunizaciones: '',
      inst_epidemiologia: '', epidemiologia: '',
      instrucciones: '',
      
      // Campos Críticos (Referentes Centrales + 3 Responsables Locales Especializados)
      inst_esavi_inst: '', esavi_inst: '',
      inst_epidemio_inst: '', epidemio_inst: '',
      inst_inmuno_inst: '', inmuno_inst: '',
      inst_secretariado_inst: '', secretariado_inst: '',
      inst_err_local_clinico: '', err_local_clinico: '',
      inst_err_local_inmuno: '', err_local_inmuno: '',
      inst_err_local_epidemio: '', err_local_epidemio: ''
    }
  });

  // Pre-llenar si ya hay asignados (Reasignación) o preseleccionar al notificador ESAVI Institucional en casos Alto/Crítico
  useEffect(() => {
    if (usuariosBD.length === 0) return;

    const creadorEsavi =
      usuariosBD.find(u => u.email === casoActual?.id_creador && String(u.role).includes('ESAVI_INSTITUCIONAL')) ||
      (currentRole === 'ESAVI_INSTITUCIONAL' ? usuariosBD.find(u => u.email === userEmail) : undefined);

    if (casoActual?.miembrosERR && casoActual.miembrosERR.length > 0) {
      if (esRiesgoAlto && casoActual.equipoERR) {
        // Modo crítico pre-llenado
        const eq = casoActual.equipoERR;
        const emailClinico = eq.idLocalClinico || eq.idLocal;
        const emailInmuno = eq.idLocalInmuno;
        const emailEpidemio = eq.idLocalEpidemio || eq.idLocal2;

        const uLocalClinico = usuariosBD.find(u => u.email === emailClinico);
        const uLocalInmuno = usuariosBD.find(u => u.email === emailInmuno);
        const uLocalEpidemio = usuariosBD.find(u => u.email === emailEpidemio);

        const uSecretariado = (eq.idSecretariado ? usuariosBD.find(u => u.email === eq.idSecretariado) : null) ||
                              usuariosBD.find(u => String(u.role) === 'SECRETARIADO' && eq.idsInstitucionales?.includes(u.email)) ||
                              usuariosBD.find(u => u.email === eq.idsInstitucionales?.[3]);
        const uEsaviInst = usuariosBD.find(u => String(u.role).includes('ESAVI_INSTITUCIONAL') && eq.idsInstitucionales?.includes(u.email)) ||
                           usuariosBD.find(u => u.email === eq.idsInstitucionales?.[0]) ||
                           creadorEsavi;
        const uEpidemioInst = usuariosBD.find(u => String(u.role).includes('EPIDEMIO_INSTITUCIONAL') && eq.idsInstitucionales?.includes(u.email)) ||
                              usuariosBD.find(u => u.email === eq.idsInstitucionales?.[1]);
        const uInmunoInst = usuariosBD.find(u => String(u.role).includes('INMUNO_INSTITUCIONAL') && eq.idsInstitucionales?.includes(u.email)) ||
                            usuariosBD.find(u => u.email === eq.idsInstitucionales?.[2]);

        reset({
          inst_farmacovigilancia: '', farmacovigilancia: '',
          inst_inmunizaciones: '', inmunizaciones: '',
          inst_epidemiologia: '', epidemiologia: '',
          instrucciones: '',
          inst_err_local_clinico: uLocalClinico?.establecimiento || '', err_local_clinico: uLocalClinico?.email || '',
          inst_err_local_inmuno: uLocalInmuno?.establecimiento || '', err_local_inmuno: uLocalInmuno?.email || '',
          inst_err_local_epidemio: uLocalEpidemio?.establecimiento || '', err_local_epidemio: uLocalEpidemio?.email || '',
          inst_esavi_inst: uEsaviInst?.establecimiento || '', esavi_inst: uEsaviInst?.email || '',
          inst_epidemio_inst: uEpidemioInst?.establecimiento || '', epidemio_inst: uEpidemioInst?.email || '',
          inst_inmuno_inst: uInmunoInst?.establecimiento || '', inmuno_inst: uInmunoInst?.email || '',
          inst_secretariado_inst: uSecretariado?.establecimiento || '', secretariado_inst: uSecretariado?.email || ''
        });
        setApoyosSistema(eq.apoyosSistema || []);
        setApoyosManuales(eq.apoyosManuales || []);
      } else {
        // Modo normal pre-llenado
        const farma = usuariosBD.find(u => String(u.role).includes('ESAVI') && casoActual.miembrosERR.includes(u.email));
        const inmuno = usuariosBD.find(u => String(u.role).includes('INMUNO') && casoActual.miembrosERR.includes(u.email));
        const epidemio = usuariosBD.find(u => String(u.role).includes('EPIDEMIO') && casoActual.miembrosERR.includes(u.email));

        reset({
          inst_farmacovigilancia: farma?.establecimiento || '', farmacovigilancia: farma?.email || '',
          inst_inmunizaciones: inmuno?.establecimiento || '', inmunizaciones: inmuno?.email || '',
          inst_epidemiologia: epidemio?.establecimiento || '', epidemiologia: epidemio?.email || '',
          instrucciones: '',
          inst_esavi_inst: '', esavi_inst: '', inst_epidemio_inst: '', epidemio_inst: '', inst_inmuno_inst: '', inmuno_inst: '', inst_secretariado_inst: '', secretariado_inst: '', inst_err_local_clinico: '', err_local_clinico: '', inst_err_local_inmuno: '', err_local_inmuno: '', inst_err_local_epidemio: '', err_local_epidemio: ''
        });
        if (casoActual.equipoERR) {
          setApoyosSistema(casoActual.equipoERR.apoyosSistema || []);
          setApoyosManuales(casoActual.equipoERR.apoyosManuales || []);
        }
      }
    } else if (esRiesgoAlto && creadorEsavi && !getValues('esavi_inst')) {
      setValue('inst_esavi_inst', creadorEsavi.establecimiento || '');
      setValue('esavi_inst', creadorEsavi.email);
    }
  }, [casoActual, usuariosBD, reset, esRiesgoAlto, userEmail, currentRole, getValues, setValue]);

  const valores = watch();

  const handleAddApoyoManual = () => {
    if (apoyoManualNombre && apoyoManualCargo) {
      setApoyosManuales([...apoyosManuales, { nombre: apoyoManualNombre, cargo: apoyoManualCargo }]);
      setApoyoManualNombre('');
      setApoyoManualCargo('');
    }
  };

  const onSubmit = async (data: any) => {
    if (id) {
      setIsSubmitting(true);
      
      let historicoInactivos: string[] = [];
      if (import.meta.env.VITE_USE_API === 'true') {
        const resExp = await obtenerExpediente(id);
        if (resExp.success && resExp.data?.asignaciones) {
          try {
             const oldData = typeof resExp.data.asignaciones.datos_formulario_json === 'string' 
                ? JSON.parse(resExp.data.asignaciones.datos_formulario_json) 
                : resExp.data.asignaciones.datos_formulario_json;
             if (oldData?.personal_inactivo) {
               historicoInactivos = Array.isArray(oldData.personal_inactivo) 
                 ? oldData.personal_inactivo 
                 : oldData.personal_inactivo.split(',').map((s: string) => s.trim());
             }
          } catch (e) {}
        }
      }

      let nuevosMiembros: string[] = [];
      let equipoERR: any = {
        apoyosSistema,
        apoyosManuales
      };

      if (esRiesgoAlto) {
        nuevosMiembros = [
          data.err_local_clinico,
          data.err_local_inmuno,
          data.err_local_epidemio,
          data.esavi_inst,
          data.epidemio_inst,
          data.inmuno_inst,
          data.secretariado_inst,
          ...apoyosSistema.map(a => a.email)
        ].filter(Boolean);

        equipoERR.idLocalClinico = data.err_local_clinico;
        equipoERR.idLocalInmuno = data.err_local_inmuno;
        equipoERR.idLocalEpidemio = data.err_local_epidemio;
        equipoERR.idLocal = data.err_local_clinico; // Retrocompatibilidad
        equipoERR.idLocal2 = data.err_local_epidemio; // Retrocompatibilidad
        equipoERR.idSecretariado = data.secretariado_inst;
        equipoERR.idsInstitucionales = [data.esavi_inst, data.epidemio_inst, data.inmuno_inst, data.secretariado_inst].filter(Boolean);
      } else {
        nuevosMiembros = [data.farmacovigilancia, data.inmunizaciones, data.epidemiologia, ...apoyosSistema.map(a => a.email)].filter(Boolean);
        equipoERR.idLocalClinico = data.farmacovigilancia;
        equipoERR.idLocalInmuno = data.inmunizaciones;
        equipoERR.idLocalEpidemio = data.epidemiologia;
        equipoERR.idLocal = data.farmacovigilancia;
      }

      const inactivosNuevos = casoActual?.miembrosERR?.filter(m => !nuevosMiembros.includes(m)) || [];
      const todosInactivos = Array.from(new Set([...historicoInactivos, ...inactivosNuevos])).filter(Boolean);

      const dataToSave = { ...data, apoyosSistema, apoyosManuales };
      if (todosInactivos.length > 0) {
        (dataToSave as any).personal_inactivo = todosInactivos.join(', ');
      }

      // Registrar o preservar la fecha de asignación del ERR para SLA acumulado
      const fechaAsignacion = casoActual?.fechaAsignacionERR || new Date().toISOString();

      const payloadAsignacion = {
        tabla: 'ASIGNACIONES_ERR',
        datos: {
          id_asignacion: `ERR-${Date.now()}`,
          id_caso: id,
          fecha_registro: fechaAsignacion,
          id_clinico: esRiesgoAlto ? data.err_local_clinico : data.farmacovigilancia || '',
          id_inmuno: esRiesgoAlto ? data.err_local_inmuno : data.inmunizaciones || '',
          id_epidemio: esRiesgoAlto ? data.err_local_epidemio : data.epidemiologia || '',
          instrucciones_especiales: data.instrucciones || '',
          datos_formulario_json: JSON.stringify(dataToSave)
        }
      };

      if (import.meta.env.VITE_USE_API === 'true') {
        try {
          await guardarEnSheets('ASIGNACIONES_ERR', payloadAsignacion.datos);
          await registrarLog(id, userEmail || 'desconocido', 'Se asignó el Equipo de Respuesta Rápida (ERR).');
        } catch (error) {
          console.error("Error al guardar la asignación en Sheets", error);
          alert("Error de conexión con la base de datos.");
          setIsSubmitting(false);
          return;
        }
      }

      // Guardar en Store con la nueva firma
      await asignarMiembrosERR(id, nuevosMiembros, equipoERR, fechaAsignacion);

      if (esRiesgoCritico) {
        await guardarEquipoCoordinadorNacionalStore(id, {
          activo: true,
          representanteSRS: nacSRS || data.secretariado_inst || '',
          representanteDI: nacDI || data.inmuno_inst || '',
          representanteDE: nacDE || data.epidemio_inst || '',
          referenteNoPermanente: nacRefNoPerm || data.esavi_inst || '',
        });
      }

      // Notificar con rol_destino resuelto para que las bandejas por rol reciban la alerta
      if (import.meta.env.VITE_USE_API === 'true') {
        const resolverRolDestino = (miembroEmail: string): string => {
          const emailLower = miembroEmail.toLowerCase().trim();
          const encontrado = usuariosBD.find((u) => String(u.email || '').toLowerCase().trim() === emailLower);
          if (encontrado?.role) return String(encontrado.role);
          if (emailLower === String(equipoERR.idLocalClinico || '').toLowerCase().trim()) return 'ESAVI_LOCAL';
          if (emailLower === String(equipoERR.idLocalInmuno || '').toLowerCase().trim()) return 'INMUNO_LOCAL';
          if (emailLower === String(equipoERR.idLocalEpidemio || '').toLowerCase().trim()) return 'EPIDEMIO_LOCAL';
          if (esRiesgoAlto) {
            if (emailLower === String(data.inmuno_inst || '').toLowerCase().trim()) return 'INMUNO_INSTITUCIONAL';
            if (emailLower === String(data.epidemio_inst || '').toLowerCase().trim()) return 'EPIDEMIO_INSTITUCIONAL';
            if (emailLower === String(data.secretariado_inst || '').toLowerCase().trim()) return 'SECRETARIADO';
          }
          return 'ESAVI_INSTITUCIONAL';
        };

        const destinatariosNuevos = Array.from(new Set(nuevosMiembros)).filter(
          (miembroEmail) => !casoActual?.miembrosERR?.includes(miembroEmail)
        );
        await Promise.all(
          destinatariosNuevos.map((miembroEmail) =>
            crearNotificacion({
              id_caso: id,
              rol_destino: resolverRolDestino(miembroEmail),
              email_destino: miembroEmail,
              texto: `Ha sido asignado al Equipo de Respuesta Rápida para la investigación del Caso ${id}.`,
            })
          )
        );
      }

      if (casoActual?.estadoFlujo === 'ASIGNADO_A_ERR' || casoActual?.estadoFlujo === 'EN_EVALUACION') {
        const msg = esRiesgoAlto 
          ? `ERR Crítico asignado. Local: Clínico(${data.err_local_clinico || 'N/A'}), Inmuno(${data.err_local_inmuno || 'N/A'}), Epidemio(${data.err_local_epidemio || 'N/A'}). Inst: Esavi(${data.esavi_inst}), Epidemio(${data.epidemio_inst}), Inmuno(${data.inmuno_inst}).`
          : `Equipo ERR asignado. Clínico(${data.farmacovigilancia}), Inmuno(${data.inmunizaciones}), Epidemio(${data.epidemiologia}).`;
        await avanzarCaso(id, 'EN_INVESTIGACION', 'Fase 4: Investigación', msg);
      } else {
        const msg = `Se ha actualizado la asignación del ERR.`;
        await useCasesStore.getState().agregarLogStore(id, msg);
      }
      alert("Asignación de equipo completada exitosamente.");
      navigate('/caso/' + id);
    }
  };

  const establecimientosMap = new Map();
  establecimientos.forEach(e => establecimientosMap.set(e.nombre, e));

  // Se ha restaurado la lógica de establecimientos "fantasma" PERO después de aplicar
  // un normalizador a los usuarios. Así evitamos duplicados conocidos ("Oficina" vs "Nivel"),
  // pero seguimos permitiendo que usuarios sin establecimiento en el catálogo (ej. SRS) sigan apareciendo.
  usuariosBD.forEach(u => {
    if (u.establecimiento && !establecimientosMap.has(u.establecimiento)) {
      let macro = u.institucionMacro || 'MINSAL';
      if (!u.institucionMacro) {
          const nameUpper = u.establecimiento.toUpperCase();
          if (nameUpper.includes('ISSS')) macro = 'ISSS';
          if (nameUpper.includes('SRS')) macro = 'SRS';
      }
      establecimientosMap.set(u.establecimiento, {
        id: `usr-est-${Math.random()}`,
        nombre: u.establecimiento,
        tipo: 'Agregado de Usuarios',
        sibasi: 'Desconocido',
        institucionMacro: macro,
        activo: true
      });
    }
  });

  const establecimientosCombinados = Array.from(establecimientosMap.values());
  const establecimientosActivos = establecimientosCombinados.filter((e: any) => e.activo === true || String(e.activo).toLowerCase() === 'true');
  
  let macroDelCaso = establecimientosCombinados.find((e: any) => e.nombre === casoActual?.establecimiento)?.institucionMacro;
  if (!macroDelCaso && casoActual) {
    const searchString = (casoActual.establecimiento + " " + casoActual.id).toUpperCase();
    if (searchString.includes("ISSS")) macroDelCaso = "ISSS";
    else if (searchString.includes("MINSAL")) macroDelCaso = "MINSAL";
  }

  const establecimientosFiltrados = establecimientosActivos.filter((e: any) => 
    (!macroDelCaso || e.institucionMacro === macroDelCaso || e.institucionMacro === 'MINSAL' || macroDelCaso === 'MINSAL')
  );

  // Filtro exclusivo de entidades centrales para Auditoría Institucional y Regulatoria (Nivel Central)
  const establecimientosCentrales = establecimientosActivos.filter((e: any) => {
    const nombre = (e.nombre || '').toUpperCase().trim();
    const tipo = (e.tipo || '').toUpperCase().trim();

    // Descartar explícitamente unidades locales, clínicas, ucsf y hospitales locales
    if (
      nombre.includes('CLINICA') || 
      nombre.includes('CLÍNICA') || 
      nombre.includes('UCSF') || 
      nombre.includes('UNIDAD DE SALUD') || 
      nombre.includes('SAN JACINTO') ||
      (nombre.includes('HOSPITAL') && tipo !== 'OFICINA CENTRAL')
    ) {
      return false;
    }

    // Aceptar si es de tipo 'Oficina Central'
    if (tipo === 'OFICINA CENTRAL' || tipo.includes('CENTRAL')) return true;

    // Aceptar si el nombre denota entidad central/rectora o regulatoria
    if (
      nombre.includes('CENTRAL') || 
      nombre.includes('SRS') || 
      nombre.includes('SECRETARIADO') || 
      nombre.includes('REGULACI') ||
      nombre.includes('DIRECCIÓN NACIONAL') ||
      nombre.includes('DIRECCION NACIONAL')
    ) return true;

    // Aceptar si tiene algún usuario con rol central/institucional registrado en este establecimiento
    return usuariosBD.some(u => 
      u.establecimiento === e.nombre && 
      (String(u.role).includes('INSTITUCIONAL') || String(u.role) === 'SECRETARIADO')
    );
  });

  // Opciones específicas para cada rol institucional garantizando coherencia con usuarios registrados
  const estSecretariado = establecimientosCentrales.filter(inst => 
    usuariosBD.some(u => String(u.role) === 'SECRETARIADO' && u.establecimiento === inst.nombre)
  );
  const opcionesInstSecretariado = estSecretariado.length > 0 ? estSecretariado : establecimientosCentrales.filter(e => {
    const n = e.nombre.toUpperCase();
    return n.includes('SRS') || n.includes('REGULAC') || n.includes('SECRETARIADO') || n.includes('CENTRAL');
  });

  const estEsavi = establecimientosCentrales.filter(inst => 
    usuariosBD.some(u => String(u.role).includes('ESAVI_INSTITUCIONAL') && u.establecimiento === inst.nombre)
  );
  const opcionesInstEsavi = estEsavi.length > 0 ? estEsavi : establecimientosCentrales;

  const estEpidemio = establecimientosCentrales.filter(inst => 
    usuariosBD.some(u => String(u.role).includes('EPIDEMIO_INSTITUCIONAL') && u.establecimiento === inst.nombre)
  );
  const opcionesInstEpidemio = estEpidemio.length > 0 ? estEpidemio : establecimientosCentrales;

  const estInmuno = establecimientosCentrales.filter(inst => 
    usuariosBD.some(u => String(u.role).includes('INMUNO_INSTITUCIONAL') && u.establecimiento === inst.nombre)
  );
  const opcionesInstInmuno = estInmuno.length > 0 ? estInmuno : establecimientosCentrales;

  const faltaOficializarORiesgo = casoActual && (
    ['NUEVO', 'NOTIFICADO', 'EN_EVALUACION', 'PENDIENTE_OFICIALIZAR'].includes(casoActual.estadoFlujo) ||
    !casoActual.riesgo ||
    casoActual.riesgo === 'Sin clasificar'
  );

  if (faltaOficializarORiesgo) {
    return (
      <Box sx={{ maxWidth: 750, margin: 'auto', pb: 8, pt: 4 }}>
        <Alert severity="warning" sx={{ mb: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }}>
            Paso previo requerido: Oficialización y Matriz de Riesgo (Fase 2)
          </Typography>
          <Typography variant="body2" sx={{ mt: 1 }}>
            No se puede asignar el Equipo de Respuesta Rápida (ERR) para el expediente <strong>{id}</strong> mientras no haya sido oficializado y evaluado en la Matriz de Riesgo (estado actual: <strong>{casoActual.estadoFlujo}</strong>).
          </Typography>
        </Alert>
        <Button variant="contained" onClick={() => navigate('/caso/' + id)}>
          Volver al Expediente
        </Button>
      </Box>
    );
  }

  return (
    <Box component="form" onSubmit={handleSubmit(onSubmit)} sx={{ maxWidth: 800, margin: 'auto', pb: 8, pt: 2 }}>
      
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" color="primary" sx={{ fontWeight: 'bold' }}>
          Fase 3: Asignación de ERR <Typography component="span" variant="h6" color="text.secondary">(Llenado por: Jefaturas)</Typography>
        </Typography>
        <Button variant="outlined" onClick={() => navigate('/caso/' + id)}>
          Cancelar
        </Button>
      </Box>

      {esRiesgoAlto && (
        <Alert severity="error" sx={{ mb: 3, p: 2, border: '1px solid', borderColor: 'error.main' }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>
            CASO CRÍTICO / NIVEL NACIONAL DETECTADO
          </Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            De acuerdo a la matriz de riesgo, se requiere una respuesta NACIONAL inmediata involucrando al Nivel Central. 
            Debe designar a los 4 perfiles de Auditoría Institucional y a los 3 responsables Locales del trabajo de campo.
          </Typography>
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 4, borderColor: '#e0e0e0', borderTop: '4px solid', borderTopColor: esRiesgoAlto ? 'error.main' : 'primary.main' }}>
        {loadingUsuarios && (
          <Box sx={{ mb: 2 }}>
            <LinearProgress sx={{ mb: 0.75 }} />
            <Typography variant="caption" color="text.secondary">
              Cargando catálogo de personal...
            </Typography>
          </Box>
        )}
        <Typography variant="h6" color={esRiesgoAlto ? "error" : "primary"} gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1, fontWeight: 'bold' }}>
          <GroupAddIcon /> {esRiesgoAlto ? 'Conformación de ERR (Modo Crítico Nacional)' : 'Selección de Personal Investigador Local'}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
          Designe al personal que conformará el Equipo de Respuesta Rápida para el caso <strong>{id}</strong>.
        </Typography>

        <Grid container spacing={3}>
          
          {/* MODO CRÍTICO */}
          {esRiesgoAlto && (
            <>
              {/* 1. ERR Institucional */}
              <Grid size={{ xs: 12 }}>
                <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '1px solid #ccc', pb: 1 }}>
                  1. Auditoría Institucional y Regulatoria (Obligatorio)
                </Typography>
                
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  {/* SECRETARIADO SRS (REGULACIÓN) */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_secretariado_inst" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Regulación)" onChange={(e) => { field.onChange(e); setValue('secretariado_inst', ''); }}>
                        {opcionesInstSecretariado.map((inst: any) => (<MenuItem key={inst.id || inst.nombre} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                        {field.value && !opcionesInstSecretariado.some((i: any) => i.nombre === field.value) && (
                          <MenuItem value={field.value}>{field.value}</MenuItem>
                        )}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="secretariado_inst" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role) === 'SECRETARIADO' && (!valores.inst_secretariado_inst || u.establecimiento === valores.inst_secretariado_inst));
                      return (
                        <TextField {...field} select fullWidth size="small" label="Referente Secretariado SRS" required helperText="Auditoría del expediente completo (Fase 5.2) y carga de documentación en el Espacio Regulatorio.">
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name}</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>

                  {/* ESAVI Institucional */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_esavi_inst" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (ESAVI)" onChange={(e) => { field.onChange(e); setValue('esavi_inst', ''); }}>
                        {opcionesInstEsavi.map((inst: any) => (<MenuItem key={inst.id || inst.nombre} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                        {field.value && !opcionesInstEsavi.some((i: any) => i.nombre === field.value) && (
                          <MenuItem value={field.value}>{field.value}</MenuItem>
                        )}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="esavi_inst" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('ESAVI_INSTITUCIONAL') && (!valores.inst_esavi_inst || u.establecimiento === valores.inst_esavi_inst));
                      return (
                        <TextField {...field} select fullWidth size="small" label="Referente ESAVI Institucional" required helperText="Auditoría y aprobación técnica del Anexo VII (Evaluación Clínica).">
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name}</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>

                  {/* EPIDEMIO Institucional */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_epidemio_inst" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Epidemiología)" onChange={(e) => { field.onChange(e); setValue('epidemio_inst', ''); }}>
                        {opcionesInstEpidemio.map((inst: any) => (<MenuItem key={inst.id || inst.nombre} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                        {field.value && !opcionesInstEpidemio.some((i: any) => i.nombre === field.value) && (
                          <MenuItem value={field.value}>{field.value}</MenuItem>
                        )}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="epidemio_inst" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('EPIDEMIO_INSTITUCIONAL') && (!valores.inst_epidemio_inst || u.establecimiento === valores.inst_epidemio_inst));
                      return (
                        <TextField {...field} select fullWidth size="small" label="Referente Epidemio Institucional" required helperText="Auditoría y aprobación técnica del Anexo VI (Domicilio y Comunidad).">
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name}</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>

                  {/* INMUNO Institucional */}
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_inmuno_inst" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Inmunizaciones)" onChange={(e) => { field.onChange(e); setValue('inmuno_inst', ''); }}>
                        {opcionesInstInmuno.map((inst: any) => (<MenuItem key={inst.id || inst.nombre} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                        {field.value && !opcionesInstInmuno.some((i: any) => i.nombre === field.value) && (
                          <MenuItem value={field.value}>{field.value}</MenuItem>
                        )}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inmuno_inst" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('INMUNO_INSTITUCIONAL') && (!valores.inst_inmuno_inst || u.establecimiento === valores.inst_inmuno_inst));
                      return (
                        <TextField {...field} select fullWidth size="small" label="Referente Inmuno Institucional" required helperText="Auditoría y aprobación técnica del Anexo V (Puesto de Vacunación).">
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name}</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>
                </Grid>
              </Grid>

              {/* 2. ERR Local (3 Responsables Especializados de Campo) */}
              <Grid size={{ xs: 12 }} sx={{ mt: 4 }}>
                <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '1px solid #ccc', pb: 1 }}>
                  2. Responsables de Trabajo de Campo Local (Obligatorio)
                </Typography>
                
                {/* 1. COMPONENTE CLÍNICO LOCAL (ANEXO VII) */}
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mt: 2, color: 'text.primary' }}>
                  Componente de Farmacovigilancia / Clínico (Anexo VII)
                </Typography>
                <Grid container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_err_local_clinico" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Clínico Local)" onChange={(e) => { field.onChange(e); setValue('err_local_clinico', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="err_local_clinico" control={control} render={({ field }) => {
                      const options = getOpcionesLocal('ESAVI', valores.inst_err_local_clinico);
                      const isManual = field.value && !options.some(p => p.email === field.value);
                      return (
                        <Box>
                          <TextField {...field} select fullWidth size="small" label="Responsable Clínico Local" required helperText="Encargado exclusivo de la evaluación clínica del paciente y llenado del Anexo VII.">
                            {options.map((p) => (
                              <MenuItem key={p.email} value={p.email}>
                                {p.name} ({p.role}) {valores.inst_err_local_clinico && normalizeEstablecimiento(p.establecimiento) !== normalizeEstablecimiento(valores.inst_err_local_clinico) ? `[${p.establecimiento || 'Red General'}]` : ''}
                              </MenuItem>
                            ))}
                            <MenuItem value="__MANUAL__">➕ Designar Profesional Directo (Ingresar correo)</MenuItem>
                            {isManual && field.value !== '__MANUAL__' && (
                              <MenuItem value={field.value}>{field.value}</MenuItem>
                            )}
                          </TextField>
                          {field.value === '__MANUAL__' && (
                            <TextField
                              fullWidth
                              size="small"
                              label="Correo del profesional / médico responsable"
                              placeholder="ejemplo: medico.clinico@isss.gob.sv"
                              sx={{ mt: 1 }}
                              onChange={(e) => field.onChange(e.target.value.trim())}
                              helperText="Ingrese el correo oficial para asignarle la investigación del Anexo VII"
                            />
                          )}
                        </Box>
                      );
                    }}/>
                  </Grid>
                </Grid>

                {/* 2. COMPONENTE DE INMUNIZACIONES LOCAL (ANEXO V) */}
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mt: 3, color: 'text.primary' }}>
                  Componente de Inmunizaciones (Puesto de Vacunación - Anexo V)
                </Typography>
                <Grid container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_err_local_inmuno" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Inmunizaciones Local)" onChange={(e) => { field.onChange(e); setValue('err_local_inmuno', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="err_local_inmuno" control={control} render={({ field }) => {
                      const options = getOpcionesLocal('INMUNO', valores.inst_err_local_inmuno);
                      const isManual = field.value && !options.some(p => p.email === field.value);
                      return (
                        <Box>
                          <TextField {...field} select fullWidth size="small" label="Responsable de Inmunizaciones Local" required helperText="Encargado exclusivo de la auditoría en puesto de vacunación y llenado del Anexo V.">
                            {options.map((p) => (
                              <MenuItem key={p.email} value={p.email}>
                                {p.name} ({p.role}) {valores.inst_err_local_inmuno && normalizeEstablecimiento(p.establecimiento) !== normalizeEstablecimiento(valores.inst_err_local_inmuno) ? `[${p.establecimiento || 'Red General'}]` : ''}
                              </MenuItem>
                            ))}
                            <MenuItem value="__MANUAL__">➕ Designar Profesional Directo (Ingresar correo)</MenuItem>
                            {isManual && field.value !== '__MANUAL__' && (
                              <MenuItem value={field.value}>{field.value}</MenuItem>
                            )}
                          </TextField>
                          {field.value === '__MANUAL__' && (
                            <TextField
                              fullWidth
                              size="small"
                              label="Correo del referente de inmunizaciones"
                              placeholder="ejemplo: inmuno.local@isss.gob.sv"
                              sx={{ mt: 1 }}
                              onChange={(e) => field.onChange(e.target.value.trim())}
                              helperText="Ingrese el correo oficial para asignarle la investigación del Anexo V"
                            />
                          )}
                        </Box>
                      );
                    }}/>
                  </Grid>
                </Grid>

                {/* 3. COMPONENTE EPIDEMIOLÓGICO LOCAL (ANEXO VI) */}
                <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mt: 3, color: 'text.primary' }}>
                  Componente de Epidemiología (Trabajo de Campo y Domicilio - Anexo VI)
                </Typography>
                <Grid container spacing={2} sx={{ mt: 0.5 }}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_err_local_epidemio" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Institución (Epidemiología Local)" onChange={(e) => { field.onChange(e); setValue('err_local_epidemio', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="err_local_epidemio" control={control} render={({ field }) => {
                      const options = getOpcionesLocal('EPIDEMIO', valores.inst_err_local_epidemio);
                      const isManual = field.value && !options.some(p => p.email === field.value);
                      return (
                        <Box>
                          <TextField {...field} select fullWidth size="small" label="Responsable Epidemiológico Local" required helperText="Encargado exclusivo de la investigación comunitaria/domiciliaria y llenado del Anexo VI.">
                            {options.map((p) => (
                              <MenuItem key={p.email} value={p.email}>
                                {p.name} ({p.role}) {valores.inst_err_local_epidemio && normalizeEstablecimiento(p.establecimiento) !== normalizeEstablecimiento(valores.inst_err_local_epidemio) ? `[${p.establecimiento || 'Red General'}]` : ''}
                              </MenuItem>
                            ))}
                            <MenuItem value="__MANUAL__">➕ Designar Profesional Directo (Ingresar correo)</MenuItem>
                            {isManual && field.value !== '__MANUAL__' && (
                              <MenuItem value={field.value}>{field.value}</MenuItem>
                            )}
                          </TextField>
                          {field.value === '__MANUAL__' && (
                            <TextField
                              fullWidth
                              size="small"
                              label="Correo del epidemiólogo local"
                              placeholder="ejemplo: epidemio.local@isss.gob.sv"
                              sx={{ mt: 1 }}
                              onChange={(e) => field.onChange(e.target.value.trim())}
                              helperText="Ingrese el correo oficial para asignarle la investigación del Anexo VI"
                            />
                          )}
                        </Box>
                      );
                    }}/>
                  </Grid>
                </Grid>
              </Grid>

            </>
          )}

          {/* MODO NORMAL (Mantiene estructura actual) */}
          {!esRiesgoAlto && (
            <>
              <Grid size={{ xs: 12 }}>
                <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Componente de Farmacovigilancia (Clínico)</Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_farmacovigilancia" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Seleccione Institución" onChange={(e) => { field.onChange(e); setValue('farmacovigilancia', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="farmacovigilancia" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('ESAVI') && u.establecimiento === valores.inst_farmacovigilancia);
                      return (
                        <TextField {...field} select fullWidth size="small" label="Seleccione Referente Clínico" required disabled={loadingUsuarios || !valores.inst_farmacovigilancia}>
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name} ({p.email})</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>
                </Grid>
              </Grid>

              <Grid size={{ xs: 12 }}>
                <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Componente de Inmunizaciones (Puesto de Vacunación)</Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_inmunizaciones" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Seleccione Institución" onChange={(e) => { field.onChange(e); setValue('inmunizaciones', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inmunizaciones" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('INMUNO') && u.establecimiento === valores.inst_inmunizaciones);
                      return (
                        <TextField {...field} select fullWidth size="small" label="Seleccione Referente de Inmunizaciones" required disabled={loadingUsuarios || !valores.inst_inmunizaciones}>
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name} ({p.email})</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>
                </Grid>
              </Grid>

              <Grid size={{ xs: 12 }}>
                <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Componente de Epidemiología (Trabajo de Campo)</Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="inst_epidemiologia" control={control} render={({ field }) => (
                      <TextField {...field} select fullWidth size="small" label="Seleccione Institución" onChange={(e) => { field.onChange(e); setValue('epidemiologia', ''); }}>
                        {establecimientosFiltrados.map((inst: any) => (<MenuItem key={inst.id} value={inst.nombre}>{inst.nombre}</MenuItem>))}
                      </TextField>
                    )}/>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Controller name="epidemiologia" control={control} render={({ field }) => {
                      const options = usuariosBD.filter(u => String(u.role).includes('EPIDEMIO') && u.establecimiento === valores.inst_epidemiologia);
                      return (
                        <TextField {...field} select fullWidth size="small" label="Seleccione Referente Epidemiológico" required disabled={loadingUsuarios || !valores.inst_epidemiologia}>
                          {options.map((p) => (<MenuItem key={p.email} value={p.email}>{p.name} ({p.email})</MenuItem>))}
                        </TextField>
                      );
                    }}/>
                  </Grid>
                </Grid>
              </Grid>
            </>
          )}

          {/* Personal de Apoyo al ERR (Para cualquier nivel) */}
          <Grid size={{ xs: 12 }} sx={{ mt: 2 }}>
            <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold', color: 'primary.main', borderBottom: '1px solid #ccc', pb: 1 }}>
              Personal de Apoyo al ERR (Opcional)
            </Typography>
            
            {/* Apoyo en Sistema */}
            <Box sx={{ mb: 3, mt: 2, p: 2, bgcolor: '#f8f9fa', borderRadius: 1 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>Apoyos con usuario en plataforma:</Typography>
              <TextField 
                select 
                fullWidth 
                size="small" 
                label="Seleccione un usuario del catálogo para agregarlo" 
                value=""
                onChange={(e) => {
                  if (e.target.value && !apoyosSistema.some(a => a.email === e.target.value)) {
                    setApoyosSistema([...apoyosSistema, { email: e.target.value, permiso: 'VER', areaApoyo: 'GENERAL' }]);
                  }
                }}
              >
                {usuariosBD.filter(u => {
                  const rolesExcluidos = ['SECRETARIADO', 'COMITE_EXTERNO', 'OBSERVADOR_EPIDEMIO', 'OBSERVADOR_INMUNO'];
                  if (rolesExcluidos.includes(u.role)) return false;

                  const yaElegidos = [
                    valores.esavi_inst, valores.epidemio_inst, valores.inmuno_inst, valores.secretariado_inst,
                    valores.err_local_clinico, valores.err_local_inmuno, valores.err_local_epidemio,
                    valores.farmacovigilancia, valores.inmunizaciones, valores.epidemiologia,
                    ...apoyosSistema.map(a => a.email)
                  ];
                  return !yaElegidos.includes(u.email);
                }).map((p) => (<MenuItem key={p.email} value={p.email}>{p.name} ({p.role})</MenuItem>))}
              </TextField>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 2 }}>
                {apoyosSistema.map(apoyo => {
                   const u = usuariosBD.find(x => x.email === apoyo.email);
                   return (
                     <Box key={apoyo.email} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', border: '1px solid #ccc', p: 1, borderRadius: 1, bgcolor: '#fff' }}>
                       <Typography variant="body2" sx={{ fontWeight: 'bold', width: '30%' }}>
                         {u ? u.name : apoyo.email} ({u ? u.role : ''})
                       </Typography>
                       <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1, justifyContent: 'flex-end' }}>
                         <TextField
                           select
                           size="small"
                           label="Apoyando a"
                           value={apoyo.areaApoyo}
                           onChange={(e) => {
                             const newVal = e.target.value;
                             setApoyosSistema(apoyosSistema.map(a => a.email === apoyo.email ? { ...a, areaApoyo: newVal } : a));
                           }}
                           sx={{ minWidth: 220 }}
                         >
                           <MenuItem value="GENERAL">General (Solo Visor)</MenuItem>
                           <MenuItem value="CLINICA">Farmacovigilancia (Anexo VII)</MenuItem>
                           <MenuItem value="INMUNO">Inmunizaciones (Anexo V)</MenuItem>
                           <MenuItem value="EPIDEMIO">Epidemiología (Anexo VI)</MenuItem>
                         </TextField>
                         <TextField
                           select
                           size="small"
                           label="Permisos"
                           value={apoyo.permiso}
                           disabled={apoyo.areaApoyo === 'GENERAL'}
                           onChange={(e) => {
                             const newPermiso = e.target.value as 'VER' | 'LLENAR';
                             setApoyosSistema(apoyosSistema.map(a => a.email === apoyo.email ? { ...a, permiso: newPermiso } : a));
                           }}
                           sx={{ minWidth: 150 }}
                         >
                           <MenuItem value="VER">Solo lectura</MenuItem>
                           <MenuItem value="LLENAR">Llenar Anexo</MenuItem>
                         </TextField>
                         <Button color="error" size="small" onClick={() => setApoyosSistema(apoyosSistema.filter(x => x.email !== apoyo.email))}>
                           Quitar
                         </Button>
                       </Box>
                     </Box>
                   );
                })}
              </Box>
            </Box>

            {/* Apoyo Manual */}
            <Box sx={{ p: 2, bgcolor: '#f8f9fa', borderRadius: 1 }}>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 'bold' }}>Apoyos Externos (Nominación manual sin sistema):</Typography>
              <Grid container spacing={2} sx={{ alignItems: 'center' }}>
                <Grid size={{ xs: 12, md: 5 }}>
                  <TextField size="small" fullWidth label="Nombre Completo" value={apoyoManualNombre} onChange={e => setApoyoManualNombre(e.target.value)} />
                </Grid>
                <Grid size={{ xs: 12, md: 5 }}>
                  <TextField size="small" fullWidth label="Cargo / Institución" value={apoyoManualCargo} onChange={e => setApoyoManualCargo(e.target.value)} />
                </Grid>
                <Grid size={{ xs: 12, md: 2 }}>
                  <Button variant="outlined" fullWidth startIcon={<AddIcon />} onClick={handleAddApoyoManual} disabled={!apoyoManualNombre || !apoyoManualCargo}>
                    Añadir
                  </Button>
                </Grid>
              </Grid>
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
                {apoyosManuales.map((apoyo, idx) => (
                   <Chip key={idx} label={`${apoyo.nombre} - ${apoyo.cargo}`} color="info" variant="outlined" onDelete={() => setApoyosManuales(apoyosManuales.filter((_, i) => i !== idx))} />
                ))}
              </Box>
            </Box>
          </Grid>

          <Grid size={{ xs: 12 }}>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>Instrucciones especiales para el equipo</Typography>
            <Controller name="instrucciones" control={control} render={({ field }) => (
              <TextField {...field} fullWidth multiline rows={3} size="small" placeholder="Ej. Priorizar visita comunitaria debido a rumores en la zona..." />
            )}/>
          </Grid>
        </Grid>
      </Paper>

      {/* Se eliminó la alerta estática y checkbox del "Reporte de Situación" a solicitud del usuario */}

      {esRiesgoAlto && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          <strong>Principio de Respuesta Acumulativa (POE):</strong> En casos de riesgo Alto o Crítico, la activación de referentes institucionales, regionales o del Equipo Coordinador Nacional acompaña y fortalece la investigación, <strong>sin sustituir las acciones operativas locales del ERR</strong>.
        </Alert>
      )}

      {esRiesgoCritico && (
        <Paper elevation={3} sx={{ p: 3, mb: 3, borderLeft: '5px solid', borderColor: 'error.main', bgcolor: '#fff8f8' }}>
          <Typography variant="subtitle1" color="error.dark" sx={{ fontWeight: 'bold', mb: 1 }}>
            Equipo Coordinador Nacional (POE — Casos Críticos)
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
            Conformado por SRS, Dirección de Inmunizaciones (DI), Dirección de Epidemiología (DE) y un Referente Institucional no permanente según institución SNIS involucrada.
          </Typography>
          <Alert severity="info" sx={{ mb: 2 }}>
            <strong>Rol en el caso (POE):</strong> Coordinación estratégica nacional ante riesgo Crítico (seguimiento de SitRep, comunicación de riesgo, enlace OPS/OMS y fabricante). No sustituye el llenado de anexos del ERR ni la auditoría institucional.
          </Alert>
          <Grid container spacing={2}>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                freeSolo
                options={opcionesNacSRS}
                value={nacSRS}
                inputValue={nacSRS}
                onInputChange={(_, newValue) => setNacSRS(newValue)}
                onChange={(_, newValue) => setNacSRS(typeof newValue === 'string' ? newValue : (newValue || ''))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    size="small"
                    label="Representante SRS (Coordinación Nacional)"
                    slotProps={{ inputLabel: { shrink: true } }}
                    placeholder="Seleccione del catálogo o escriba nombre/correo"
                  />
                )}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                freeSolo
                options={opcionesNacDI}
                value={nacDI}
                inputValue={nacDI}
                onInputChange={(_, newValue) => setNacDI(newValue)}
                onChange={(_, newValue) => setNacDI(typeof newValue === 'string' ? newValue : (newValue || ''))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    size="small"
                    label="Dirección de Inmunizaciones (DI)"
                    slotProps={{ inputLabel: { shrink: true } }}
                    placeholder="Seleccione del catálogo o escriba nombre/correo"
                  />
                )}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                freeSolo
                options={opcionesNacDE}
                value={nacDE}
                inputValue={nacDE}
                onInputChange={(_, newValue) => setNacDE(newValue)}
                onChange={(_, newValue) => setNacDE(typeof newValue === 'string' ? newValue : (newValue || ''))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    size="small"
                    label="Dirección de Epidemiología (DE)"
                    slotProps={{ inputLabel: { shrink: true } }}
                    placeholder="Seleccione del catálogo o escriba nombre/correo"
                  />
                )}
              />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <Autocomplete
                freeSolo
                options={opcionesNacRefNoPerm}
                value={nacRefNoPerm}
                inputValue={nacRefNoPerm}
                onInputChange={(_, newValue) => setNacRefNoPerm(newValue)}
                onChange={(_, newValue) => setNacRefNoPerm(typeof newValue === 'string' ? newValue : (newValue || ''))}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    fullWidth
                    size="small"
                    label="Referente Institucional No Permanente (SNIS)"
                    slotProps={{ inputLabel: { shrink: true } }}
                    placeholder="Seleccione del catálogo o indique delegado ISSS / FOSALUD / COSAM / ISBM / ISRI"
                  />
                )}
              />
            </Grid>
          </Grid>
        </Paper>
      )}

      <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2, mt: 3 }}>
        <Button 
          variant="contained" 
          color="secondary" 
          type="submit" 
          size="large" 
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Guardando...' : 'Confirmar Asignación'}
        </Button>
      </Box>

    </Box>
  );
}