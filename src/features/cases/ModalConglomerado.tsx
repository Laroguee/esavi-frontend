import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  Paper,
  TextField,
  Typography,
} from '@mui/material';
import BubbleChartIcon from '@mui/icons-material/BubbleChart';
import { useAuthStore } from '../../store/useAuthStore';
import { useCasesStore, type CasoESAVI } from '../../store/useCasesStore';
import {
  analizarDuplicidadConglomerado,
  construirDistintivoCluster,
  extraerEventoPrincipalCaso,
  extraerLoteCaso,
  type AlertaConglomeradoSugerida,
  type OrigenConglomerado,
} from '../../utils/clusterDetector';

interface ModalConglomeradoProps {
  open: boolean;
  onClose: () => void;
  modo: 'INSTITUCIONAL' | 'SECRETARIADO';
  casosIniciales: CasoESAVI[];
  todosCasosVisibles: CasoESAVI[];
  alertaOrigen?: AlertaConglomeradoSugerida | null;
  institucionAutomatica?: string;
}

export default function ModalConglomerado({
  open,
  onClose,
  modo,
  casosIniciales,
  todosCasosVisibles,
  alertaOrigen,
  institucionAutomatica,
}: ModalConglomeradoProps) {
  const { userEmail, currentRole, userInstitucionMacro } = useAuthStore();
  const registrarConglomeradoStore = useCasesStore((state) => state.registrarConglomeradoStore);
  const agregarCasosAConglomeradoStore = useCasesStore((state) => state.agregarCasosAConglomeradoStore);
  const conglomerados = useCasesStore((state) => state.conglomerados);

  const [lote, setLote] = useState('');
  const [producto, setProducto] = useState('');
  const [eventoPrincipal, setEventoPrincipal] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmaClusterDiferente, setConfirmaClusterDiferente] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setConfirmaClusterDiferente(false);
    const primerCaso = casosIniciales[0];
    setLote(alertaOrigen?.lote || (primerCaso ? extraerLoteCaso(primerCaso) : ''));
    setProducto(alertaOrigen?.producto || primerCaso?.vacuna || '');
    setEventoPrincipal(
      alertaOrigen?.eventoPrincipal || (primerCaso ? extraerEventoPrincipalCaso(primerCaso) : '')
    );
    setSelectedIds(casosIniciales.map((c) => c.id));
  }, [open, casosIniciales, alertaOrigen]);

  const casosSeleccionados = useMemo(
    () => todosCasosVisibles.filter((c) => selectedIds.includes(c.id)),
    [todosCasosVisibles, selectedIds]
  );

  const institucionesCalculadas = useMemo(() => {
    if (modo === 'INSTITUCIONAL') {
      const inst =
        institucionAutomatica ||
        userInstitucionMacro ||
        casosSeleccionados[0]?.institucionMacro ||
        'MINSAL';
      return [inst.trim().toUpperCase()];
    }

    const setInst = new Set<string>();
    for (const c of casosSeleccionados) {
      const inst = (c.institucionMacro || 'MINSAL').trim().toUpperCase();
      if (inst) setInst.add(inst);
    }
    if (setInst.size === 0 && institucionAutomatica) {
      setInst.add(institucionAutomatica.trim().toUpperCase());
    }
    return Array.from(setInst);
  }, [modo, institucionAutomatica, userInstitucionMacro, casosSeleccionados]);

  const distintivo = useMemo(
    () => construirDistintivoCluster(lote, producto, institucionesCalculadas),
    [lote, producto, institucionesCalculadas]
  );

  const analisisDuplicidad = useMemo(
    () =>
      analizarDuplicidadConglomerado({
        conglomeradosExistentes: conglomerados,
        distintivo,
        casosIds: selectedIds,
      }),
    [conglomerados, distintivo, selectedIds]
  );

  const clustersActivosPorCaso = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const cl of conglomerados) {
      if (cl.estado === 'CERRADO') continue;
      for (const cid of cl.casosIds) {
        const list = map.get(cid) || [];
        list.push(cl.distintivo || cl.idCluster);
        map.set(cid, list);
      }
    }
    return map;
  }, [conglomerados]);

  useEffect(() => {
    setConfirmaClusterDiferente(false);
  }, [distintivo, selectedIds]);

  const casosCandidatos = useMemo(() => {
    if (modo === 'SECRETARIADO') return todosCasosVisibles;
    const instTarget = institucionesCalculadas[0];
    return todosCasosVisibles.filter(
      (c) => (c.institucionMacro || 'MINSAL').trim().toUpperCase() === instTarget || selectedIds.includes(c.id)
    );
  }, [modo, todosCasosVisibles, institucionesCalculadas, selectedIds]);

  const toggleCaso = (idCaso: string) => {
    setSelectedIds((prev) =>
      prev.includes(idCaso) ? prev.filter((id) => id !== idCaso) : [...prev, idCaso]
    );
  };

  const handleGuardar = async () => {
    if (!lote.trim() || !producto.trim()) {
      setErrorMsg('El Lote y el Producto (Vacuna) son obligatorios para identificar el conglomerado.');
      return;
    }
    if (selectedIds.length === 0) {
      setErrorMsg('Debe seleccionar al menos un caso para asociar al conglomerado.');
      return;
    }
    if (analisisDuplicidad.tipo === 'DUPLICADO_EXACTO') {
      setErrorMsg('Ya existe un conglomerado activo con el mismo distintivo y los mismos casos.');
      return;
    }
    if (analisisDuplicidad.tipo === 'CASOS_YA_EN_OTRO_CLUSTER' && !confirmaClusterDiferente) {
      setErrorMsg('Debe confirmar que los casos corresponden a un conglomerado adicional distinto.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    const res =
      analisisDuplicidad.tipo === 'EXISTE_MISMO_DISTINTIVO_CON_NUEVOS' && analisisDuplicidad.clusterExistente
        ? await agregarCasosAConglomeradoStore({
            idCluster: analisisDuplicidad.clusterExistente.idCluster,
            casosNuevosIds: analisisDuplicidad.casosNuevosIds,
          })
        : await registrarConglomeradoStore({
            distintivo,
            lote: lote.trim().toUpperCase(),
            producto: producto.trim(),
            eventoPrincipal: eventoPrincipal.trim(),
            instituciones: institucionesCalculadas,
            casosIds: selectedIds,
            origen: alertaOrigen
              ? 'AUTO_ALERTA'
              : modo === 'SECRETARIADO'
                ? 'MULTI_SECRETARIADO'
                : 'MANUAL_INSTITUCIONAL',
            creadoPor: userEmail || 'Sistema',
            rolCreador: currentRole || 'ESAVI_INSTITUCIONAL',
            estado: 'ACTIVO',
          });
    setSaving(false);

    if (!res.success) {
      setErrorMsg(res.error || 'Ocurrió un error al guardar el conglomerado.');
      return;
    }
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, bgcolor: 'primary.main', color: 'white' }}>
        <BubbleChartIcon />
        {modo === 'SECRETARIADO'
          ? 'Determinar Clúster de Casos (Secretariado SRS)'
          : alertaOrigen
            ? 'Confirmar Alerta de Conglomerado ESAVI'
            : 'Marcar Conglomerado Institucional'}
      </DialogTitle>
      <DialogContent dividers>
        {alertaOrigen && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <strong>Alerta Automática Detectada:</strong> Se identificaron{' '}
            <strong>{alertaOrigen.casos.length} casos</strong> con el mismo lote y evento dentro de una ventana de{' '}
            <strong>{alertaOrigen.rangoDias} días</strong>. Verifique y ajuste lote/producto si es necesario.
          </Alert>
        )}

        {errorMsg && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {errorMsg}
          </Alert>
        )}

        {analisisDuplicidad.tipo === 'DUPLICADO_EXACTO' && analisisDuplicidad.clusterExistente && (
          <Alert severity="error" sx={{ mb: 2 }}>
            <strong>Conglomerado duplicado:</strong> Ya existe el clúster activo{' '}
            <strong>{analisisDuplicidad.clusterExistente.distintivo}</strong> ({analisisDuplicidad.clusterExistente.idCluster}) con estos mismos casos seleccionados. No se permite crear un duplicado.
          </Alert>
        )}

        {analisisDuplicidad.tipo === 'EXISTE_MISMO_DISTINTIVO_CON_NUEVOS' && analisisDuplicidad.clusterExistente && (
          <Alert severity="info" sx={{ mb: 2 }}>
            <strong>Clúster existente encontrado:</strong> El conglomerado{' '}
            <strong>{analisisDuplicidad.clusterExistente.distintivo}</strong> ({analisisDuplicidad.clusterExistente.idCluster}) ya existe. Al confirmar, se agregarán únicamente los{' '}
            <strong>{analisisDuplicidad.casosNuevosIds.length}</strong> caso(s) nuevo(s) al clúster existente sin duplicarlo.
          </Alert>
        )}

        {analisisDuplicidad.tipo === 'CASOS_YA_EN_OTRO_CLUSTER' && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <strong>Casos ya asociados a otro conglomerado:</strong> Parte de los casos seleccionados ya pertenecen a:{' '}
            <strong>{analisisDuplicidad.clustersSolapados.map((c) => c.distintivo).join(', ')}</strong>.
            <Box sx={{ mt: 1 }}>
              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={confirmaClusterDiferente}
                    onChange={(e) => setConfirmaClusterDiferente(e.target.checked)}
                  />
                }
                label="Confirmo que estos casos corresponden adicionalmente a un conglomerado distinto (otro criterio epidemiológico o lote/producto)."
              />
            </Box>
          </Alert>
        )}

        <Paper variant="outlined" sx={{ p: 2, mb: 3, bgcolor: '#f4f6f8' }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', fontWeight: 'bold' }}>
            DISTINTIVO DE TRAZABILIDAD (LOTE/PRODUCTO/{institucionesCalculadas.length > 1 ? 'INSTITUCIONES' : 'INSTITUCIÓN'})
          </Typography>
          <Typography variant="h6" color="primary.main" sx={{ fontWeight: 'bold', mt: 0.5, wordBreak: 'break-word' }}>
            {distintivo}
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mt: 1 }}>
            {institucionesCalculadas.map((inst) => (
              <Chip
                key={inst}
                label={modo === 'INSTITUCIONAL' ? `Institución (Automática): ${inst}` : inst}
                size="small"
                color="secondary"
                variant="outlined"
              />
            ))}
          </Box>
        </Paper>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              size="small"
              label="Lote"
              required
              value={lote}
              onChange={(e) => setLote(e.target.value)}
              helperText="Dato propuesto desde el ESAVI (editable)"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              size="small"
              label="Producto / Vacuna"
              required
              value={producto}
              onChange={(e) => setProducto(e.target.value)}
              helperText="Dato propuesto desde el ESAVI (editable)"
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              fullWidth
              size="small"
              label="Evento ESAVI Principal"
              value={eventoPrincipal}
              onChange={(e) => setEventoPrincipal(e.target.value)}
            />
          </Grid>
        </Grid>

        <Divider sx={{ mb: 2 }} />

        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
          Casos incluidos en el clúster ({selectedIds.length} seleccionados):
        </Typography>
        <Box sx={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e0e0e0', borderRadius: 1, p: 1 }}>
          {casosCandidatos.map((c) => {
            const checked = selectedIds.includes(c.id);
            const clustersPrevios = clustersActivosPorCaso.get(c.id) || [];
            return (
              <Box
                key={c.id}
                sx={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1,
                  px: 1,
                  py: 0.5,
                  borderBottom: '1px solid #f5f5f5',
                }}
              >
                <FormControlLabel
                  control={<Checkbox size="small" checked={checked} onChange={() => toggleCaso(c.id)} />}
                  label={
                    <Typography variant="body2">
                      <strong>{c.id}</strong> — {c.paciente} ({c.vacuna}
                      {extraerLoteCaso(c) ? ` | Lote: ${extraerLoteCaso(c)}` : ''})
                    </Typography>
                  }
                />
                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                  {clustersPrevios.map((distPrev) => (
                    <Chip
                      key={distPrev}
                      label={`Ya en clúster: ${distPrev}`}
                      size="small"
                      color="warning"
                      variant="outlined"
                    />
                  ))}
                  <Chip label={c.institucionMacro || 'MINSAL'} size="small" variant="outlined" />
                </Box>
              </Box>
            );
          })}
          {casosCandidatos.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: 'center' }}>
              No hay casos disponibles para vincular.
            </Typography>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving} color="inherit">
          Cancelar
        </Button>
        <Button
          variant="contained"
          color="primary"
          onClick={handleGuardar}
          disabled={
            saving ||
            !lote.trim() ||
            !producto.trim() ||
            selectedIds.length === 0 ||
            analisisDuplicidad.tipo === 'DUPLICADO_EXACTO' ||
            (analisisDuplicidad.tipo === 'CASOS_YA_EN_OTRO_CLUSTER' && !confirmaClusterDiferente)
          }
        >
          {saving ? (
            <CircularProgress size={22} />
          ) : analisisDuplicidad.tipo === 'EXISTE_MISMO_DISTINTIVO_CON_NUEVOS' ? (
            'Agregar al Clúster Existente'
          ) : (
            'Confirmar y Guardar Clúster'
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
