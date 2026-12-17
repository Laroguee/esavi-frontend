import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { registrarLog } from './firebaseService';
import type { Conglomerado } from '../utils/clusterDetector';

export async function listarConglomerados(): Promise<{
  success: boolean;
  data?: Conglomerado[];
  error?: string;
}> {
  try {
    const snap = await getDocs(collection(db, 'CONGLOMERADOS'));
    const data: Conglomerado[] = snap.docs.map((d) => {
      const raw = d.data() as Partial<Conglomerado>;
      return {
        idCluster: raw.idCluster || d.id,
        distintivo: raw.distintivo || '',
        lote: raw.lote || '',
        producto: raw.producto || '',
        eventoPrincipal: raw.eventoPrincipal || '',
        instituciones: Array.isArray(raw.instituciones) ? raw.instituciones : [],
        casosIds: Array.isArray(raw.casosIds) ? raw.casosIds : [],
        origen: raw.origen || 'MANUAL_INSTITUCIONAL',
        creadoPor: raw.creadoPor || '',
        rolCreador: raw.rolCreador || '',
        fechaCreacion: raw.fechaCreacion || new Date().toISOString(),
        estado: raw.estado || 'ACTIVO',
      };
    });
    return { success: true, data };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error listando conglomerados';
    return { success: false, error: message };
  }
}

export async function crearConglomerado(
  payload: Omit<Conglomerado, 'idCluster' | 'fechaCreacion'>
): Promise<{
  success: boolean;
  data?: Conglomerado;
  error?: string;
}> {
  try {
    const idCluster = `CLU-${Date.now()}`;
    const fechaCreacion = new Date().toISOString();
    const nuevoCluster: Conglomerado = {
      ...payload,
      idCluster,
      fechaCreacion,
    };

    await setDoc(doc(db, 'CONGLOMERADOS', idCluster), nuevoCluster);

    // Vincular cluster_ids en cada caso involucrado y auditar en historial_cambios
    for (const idCaso of payload.casosIds) {
      const casoRef = doc(db, 'casos', idCaso);
      const casoSnap = await getDoc(casoRef);
      const actuales: string[] = casoSnap.exists() && Array.isArray(casoSnap.data().cluster_ids)
        ? casoSnap.data().cluster_ids
        : [];

      if (!actuales.includes(idCluster)) {
        await setDoc(
          casoRef,
          { cluster_ids: [...actuales, idCluster] },
          { merge: true }
        );
      }

      await registrarLog(
        idCaso,
        payload.creadoPor || 'Sistema',
        `Caso vinculado al conglomerado ${nuevoCluster.distintivo} (${idCluster}).`
      );
    }

    return { success: true, data: nuevoCluster };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error creando conglomerado';
    return { success: false, error: message };
  }
}

export async function agregarCasosAConglomerado(params: {
  idCluster: string;
  clusterActual: Conglomerado;
  casosNuevosIds: string[];
  usuario: string;
}): Promise<{
  success: boolean;
  data?: Conglomerado;
  error?: string;
}> {
  const { idCluster, clusterActual, casosNuevosIds, usuario } = params;
  try {
    const casosUnicos = Array.from(new Set([...clusterActual.casosIds, ...casosNuevosIds]));
    const clusterActualizado: Conglomerado = {
      ...clusterActual,
      casosIds: casosUnicos,
    };

    await setDoc(
      doc(db, 'CONGLOMERADOS', idCluster),
      { casosIds: casosUnicos },
      { merge: true }
    );

    for (const idCaso of casosNuevosIds) {
      const casoRef = doc(db, 'casos', idCaso);
      const casoSnap = await getDoc(casoRef);
      const actuales: string[] =
        casoSnap.exists() && Array.isArray(casoSnap.data().cluster_ids)
          ? casoSnap.data().cluster_ids
          : [];

      if (!actuales.includes(idCluster)) {
        await setDoc(
          casoRef,
          { cluster_ids: [...actuales, idCluster] },
          { merge: true }
        );
      }

      await registrarLog(
        idCaso,
        usuario || 'Sistema',
        `Caso agregado al conglomerado existente ${clusterActual.distintivo} (${idCluster}).`
      );
    }

    return { success: true, data: clusterActualizado };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error agregando casos al conglomerado';
    return { success: false, error: message };
  }
}

export async function quitarCasoDeConglomerado(params: {
  idCluster: string;
  clusterActual: Conglomerado;
  idCaso: string;
  usuario: string;
}): Promise<{
  success: boolean;
  clusterEliminado?: boolean;
  data?: Conglomerado;
  error?: string;
}> {
  const { idCluster, clusterActual, idCaso, usuario } = params;
  try {
    const casosRestantes = (clusterActual.casosIds || []).filter((id) => id !== idCaso);

    const casoRef = doc(db, 'casos', idCaso);
    const casoSnap = await getDoc(casoRef);
    const actuales: string[] =
      casoSnap.exists() && Array.isArray(casoSnap.data().cluster_ids)
        ? casoSnap.data().cluster_ids
        : [];
    const nuevosIdsCaso = actuales.filter((cid) => cid !== idCluster);

    await setDoc(casoRef, { cluster_ids: nuevosIdsCaso }, { merge: true });
    await registrarLog(
      idCaso,
      usuario || 'Sistema',
      `Caso desvinculado del conglomerado ${clusterActual.distintivo} (${idCluster}).`
    );

    if (casosRestantes.length === 0) {
      try {
        await deleteDoc(doc(db, 'CONGLOMERADOS', idCluster));
      } catch {
        await setDoc(
          doc(db, 'CONGLOMERADOS', idCluster),
          { casosIds: [], estado: 'CERRADO' },
          { merge: true }
        );
      }
      return { success: true, clusterEliminado: true };
    }

    const clusterActualizado: Conglomerado = {
      ...clusterActual,
      casosIds: casosRestantes,
    };
    await setDoc(
      doc(db, 'CONGLOMERADOS', idCluster),
      { casosIds: casosRestantes },
      { merge: true }
    );
    return { success: true, clusterEliminado: false, data: clusterActualizado };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error desvinculando caso del conglomerado';
    return { success: false, error: message };
  }
}

export async function eliminarConglomeradoCompleto(params: {
  idCluster: string;
  clusterActual: Conglomerado;
  usuario: string;
}): Promise<{
  success: boolean;
  error?: string;
}> {
  const { idCluster, clusterActual, usuario } = params;
  try {
    for (const idCaso of clusterActual.casosIds || []) {
      const casoRef = doc(db, 'casos', idCaso);
      const casoSnap = await getDoc(casoRef);
      const actuales: string[] =
        casoSnap.exists() && Array.isArray(casoSnap.data().cluster_ids)
          ? casoSnap.data().cluster_ids
          : [];
      const nuevosIdsCaso = actuales.filter((cid) => cid !== idCluster);
      await setDoc(casoRef, { cluster_ids: nuevosIdsCaso }, { merge: true });
      await registrarLog(
        idCaso,
        usuario || 'Sistema',
        `Se desvinculó el caso al eliminar el conglomerado ${clusterActual.distintivo} (${idCluster}).`
      );
    }

    try {
      await deleteDoc(doc(db, 'CONGLOMERADOS', idCluster));
    } catch {
      await setDoc(
        doc(db, 'CONGLOMERADOS', idCluster),
        { casosIds: [], estado: 'CERRADO' },
        { merge: true }
      );
    }

    return { success: true };
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Error eliminando conglomerado';
    return { success: false, error: message };
  }
}
