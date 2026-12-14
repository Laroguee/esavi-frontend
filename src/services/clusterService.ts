import { collection, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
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
