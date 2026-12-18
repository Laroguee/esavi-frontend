import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  where,
} from 'firebase/firestore';
import type { E2EConfig } from './e2eEnv';

export const ESTADO_ORDER: Record<string, number> = {
  NUEVO: 1,
  NORMAL: 1,
  NOTIFICADO: 2,
  PENDIENTE_OFICIALIZAR: 3,
  EN_EVALUACION: 4,
  EN_ASIGNACION: 5,
  ASIGNADO_A_ERR: 6,
  EN_INVESTIGACION: 7,
  DEVUELTO_A_ERR: 7,
  CORREGIDO_POR_ERR: 8,
  CONSOLIDADO_ERR: 9,
  EN_REVISION_INSTITUCIONAL: 10,
  EN_REUNION_CIERRE_F5: 11,
  PENDIENTE_ELEGIBILIDAD_SRS: 12,
  DEVUELTO_A_INSTITUCIONAL: 12,
  EN_REVISION_SECRETARIADO: 13,
  APROBADO_PARA_COMITE: 14,
  EN_EVALUACION_COMITE: 15,
  DICTAMINADO: 16,
  EN_TOMA_DECISIONES_SRS: 17,
  EN_SEGUIMIENTO_ACCIONES: 18,
  EN_VALIDACION_CIERRE: 19,
  CIERRE_OBSERVADO: 19,
  CERRADO_DICTAMINADO: 20,
  CERRADO_DIRECTO: 20,
  CERRADO: 21,
};

export interface CaseProgress {
  exists: boolean;
  estadoFlujo: string;
  ordenFlujo: number;
  fase1bActiva: boolean;
  brightonAprobado: boolean;
  secc2a5Confirmadas: boolean;
  secc7ConafavVoBo: boolean;
  secc8DecisionesVoBo: boolean;
  elegibilidadAprobada: boolean;
  tieneNotasPreFase4: boolean;
  anexoIII: boolean;
  anexoV: boolean;
  anexoVI: boolean;
  anexoVII: boolean;
  anexoVIII: boolean;
  reunionCierreF5: boolean;
  evidenciasCount: number;
  auditoriaParcial: {
    anexoV: boolean;
    anexoVI: boolean;
    anexoVII: boolean;
  };
  consolidadoERR: boolean;
}

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function isTrue(v: unknown): boolean {
  return v === true || String(v).toLowerCase() === 'true';
}

export async function leerProgresoCaso(cfg: E2EConfig, caseId: string): Promise<CaseProgress> {
  const envApp = parseEnvFile(path.resolve(process.cwd(), '.env'));
  const appName = 'e2e-progress-reader';
  const existingApp = getApps().find((a) => a.name === appName);
  const app =
    existingApp ||
    initializeApp(
      {
        apiKey: envApp.VITE_FIREBASE_API_KEY,
        authDomain: envApp.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: envApp.VITE_FIREBASE_PROJECT_ID,
        storageBucket: envApp.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: envApp.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: envApp.VITE_FIREBASE_APP_ID,
      },
      appName
    );

  const auth = getAuth(app);
  const db = getFirestore(app);
  await signInWithEmailAndPassword(auth, cfg.srsCoordinador.email, cfg.srsCoordinador.password);

  const casoSnap = await getDoc(doc(db, 'casos', caseId));
  if (!casoSnap.exists()) {
    return {
      exists: false,
      estadoFlujo: '',
      ordenFlujo: 0,
      fase1bActiva: false,
      brightonAprobado: false,
      secc2a5Confirmadas: false,
      secc7ConafavVoBo: false,
      secc8DecisionesVoBo: false,
      elegibilidadAprobada: false,
      tieneNotasPreFase4: false,
      anexoIII: false,
      anexoV: false,
      anexoVI: false,
      anexoVII: false,
      anexoVIII: false,
      reunionCierreF5: false,
      evidenciasCount: 0,
      auditoriaParcial: { anexoV: false, anexoVI: false, anexoVII: false },
      consolidadoERR: false,
    };
  }

  const data = casoSnap.data();
  const estadoFlujo = String(data.estado_flujo || '');
  const ordenFlujo = ESTADO_ORDER[estadoFlujo] || 0;
  const fase1bActiva = isTrue(data.fase1b_activa);

  let brightonAprobado = false;
  let secc2a5Confirmadas = false;
  let secc7ConafavVoBo = false;
  let secc8DecisionesVoBo = false;
  let elegibilidadAprobada = isTrue(data.fase1b_elegibilidad_aprobada);

  if (fase1bActiva) {
    const infSnap = await getDoc(doc(db, 'INFORME_SRS_1B', caseId));
    if (infSnap.exists()) {
      const inf = infSnap.data();
      brightonAprobado = inf?.secciones?.brighton?.voboEstado === 'APROBADO_VOBO';
      secc2a5Confirmadas =
        inf?.secciones?.conglomerados?.estadoSeccion !== 'SIN_INICIAR' &&
        inf?.secciones?.evidencia_cientifica?.estadoSeccion !== 'SIN_INICIAR' &&
        inf?.secciones?.investigacion_regulatoria?.estadoSeccion !== 'SIN_INICIAR' &&
        inf?.secciones?.seguimiento_proceso?.estadoSeccion !== 'SIN_INICIAR';
      secc7ConafavVoBo = inf?.secciones?.resumen_conafav?.voboEstado === 'APROBADO_VOBO';
      secc8DecisionesVoBo = inf?.secciones?.toma_decisiones_srs?.voboEstado === 'APROBADO_VOBO';
      elegibilidadAprobada =
        elegibilidadAprobada || inf?.secciones?.elegibilidad?.voboEstado === 'APROBADO_VOBO';
    }
  }

  const auditoriaParcial = { anexoV: false, anexoVI: false, anexoVII: false };
  const audSnap = await getDocs(
    query(collection(db, 'AUDITORIAS_CALIDAD'), where('id_caso', '==', caseId))
  );
  for (const ad of audSnap.docs) {
    const raw = ad.data();
    let evals = raw.evaluaciones_json;
    if (typeof evals === 'string') {
      try {
        evals = JSON.parse(evals);
      } catch {
        evals = null;
      }
    }
    if (evals && typeof evals === 'object') {
      for (const [key, val] of Object.entries(evals as Record<string, { estado?: string }>)) {
        if (val?.estado === 'aprobado') {
          if (key.includes('Anexo V ')) auditoriaParcial.anexoV = true;
          if (key.includes('Anexo VI ')) auditoriaParcial.anexoVI = true;
          if (key.includes('Anexo VII ')) auditoriaParcial.anexoVII = true;
        }
      }
    }
  }

  const evidenciasCount = Array.isArray(data.archivosAdjuntos) ? data.archivosAdjuntos.length : 0;

  return {
    exists: true,
    estadoFlujo,
    ordenFlujo,
    fase1bActiva,
    brightonAprobado,
    secc2a5Confirmadas,
    secc7ConafavVoBo,
    secc8DecisionesVoBo,
    elegibilidadAprobada,
    tieneNotasPreFase4: Boolean(data.notas_pre_fase4 || data.notasPreFase4),
    anexoIII: isTrue(data.anexoIII),
    anexoV: isTrue(data.anexoV),
    anexoVI: isTrue(data.anexoVI),
    anexoVII: isTrue(data.anexoVII),
    anexoVIII: isTrue(data.anexoVIII),
    reunionCierreF5: isTrue(data.reunion_cierre_f5_completada),
    evidenciasCount,
    auditoriaParcial,
    consolidadoERR: ordenFlujo >= ESTADO_ORDER.CONSOLIDADO_ERR || Boolean(data.fecha_consolidacion_err),
  };
}
