import { doc, setDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { crearNotificacion } from './firebaseService';

export type TipoDisparadorCorreo =
  | 'FASE1B_ASIGNACION_ANALISTA'
  | 'FASE1B_SECCION_LISTA_VOBO'
  | 'FASE1B_SECCION_OBSERVADA'
  | 'FASE7_OFICIO_REMITIDO'
  | 'FASE8_CIERRE_CARGADO'
  | 'FASE9_CIERRE_OBSERVADO';

export interface EncolarCorreoParams {
  tipoDisparador: TipoDisparadorCorreo;
  idCaso: string;
  nca?: string;
  destinatariosRoles: string[];
  destinatariosEmails: string[];
  asunto: string;
  mensajeInApp: string;
  enlaceAccion?: string;
  metadata?: Record<string, unknown>;
}

export async function encolarCorreoNormativo(params: EncolarCorreoParams): Promise<void> {
  const emailsLimpios = Array.from(
    new Set(
      (params.destinatariosEmails || [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter(Boolean)
    )
  );

  const idEventoMail = `MAIL-${Date.now()}`;
  const payload = {
    id_evento_mail: idEventoMail,
    tipo_disparador: params.tipoDisparador,
    id_caso: params.idCaso,
    nca: params.nca || params.idCaso,
    destinatarios_roles: params.destinatariosRoles,
    destinatarios_emails: emailsLimpios,
    asunto: params.asunto,
    enlace_accion: params.enlaceAccion || `/caso/${params.idCaso}`,
    metadata: params.metadata || {},
    estado: 'PENDIENTE',
    timestamp: new Date().toISOString(),
  };

  if (import.meta.env.VITE_USE_API === 'true') {
    try {
      await setDoc(doc(db, 'COLA_NOTIFICACIONES_EMAIL', idEventoMail), payload);
    } catch {
      // No interrumpir flujo si falla cola remota en piloto
    }

    // Notificación in-app dirigida por rol y correo
    const rolPrincipal = params.destinatariosRoles[0] || 'SECRETARIADO';
    if (emailsLimpios.length > 0) {
      for (const emailDest of emailsLimpios) {
        await crearNotificacion({
          id_caso: params.idCaso,
          rol_destino: rolPrincipal,
          email_destino: emailDest,
          texto: params.mensajeInApp,
        });
      }
    } else {
      await crearNotificacion({
        id_caso: params.idCaso,
        rol_destino: rolPrincipal,
        texto: params.mensajeInApp,
      });
    }
  }

  const webhookUrl = String(import.meta.env.VITE_MAIL_WEBHOOK_URL || '').trim();
  if (webhookUrl && navigator.onLine) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      // Degradación silenciosa si el relay SMTP aún no está activo
    }
  }
}
