# Especificación Funcional: 002-fase-1b-informe-srs

> **Estado:** Aprobado  
> **Fecha:** 2026-12-14  
> **Responsable:** Equipo ESAVI / SRS

---

## 1. Objetivo
Dividir la Fase 1 en **Fase 1A (`Información General del Caso`)** y **Fase 1B (`Investigación Regulatoria y Seguimiento — Interno SRS`)** con activación manual explícita, consulta del analista sugerido por NCA en la Bitácora Google Sheets, 9 secciones independientes, confidencialidad SRS (excepto Brighton), flujo de VoBo con correos y compuerta estricta hacia Fase 5.2.

## 2. Actores y Permisos (RBAC)
- **Roles con acceso de escritura:**
  - Activación manual `1A -> 1B`: `ESAVI_INSTITUCIONAL` (al oficializar/remitir a SRS) o `SECRETARIADO_COORDINADOR` (al recepcionar en SRS).
  - Edición de las 9 secciones de Fase 1B: `SECRETARIADO_ANALISTA` asignado al caso.
  - VoBo / Observación de secciones y confirmación/reasignación de analista/referentes: `SECRETARIADO_COORDINADOR` (perfil unificado con Coordinador Nacional de Farmacovigilancia).
- **Roles con acceso de lectura:**
  - Informe completo de Fase 1B: exclusivo de `SECRETARIADO` (`COORDINADOR`, `ANALISTA`, `APOYO` en solo lectura).
  - Sección 1 (**Brighton Collaboration**): espejo `brighton_publicado_json` visible en solo lectura para `ESAVI_INSTITUCIONAL`, Equipo Coordinador y ERR local.
- **Restricciones:** Ningún rol externo a `SECRETARIADO` puede consultar o visualizar el informe interno `INFORME_SRS_1B` ni sus borradores o discusiones.

## 3. Reglas de Negocio y Transiciones de Estado
- **Estado previo requerido:** Caso completado en Fase 1A (`NOTIFICADO` / `PENDIENTE_OFICIALIZAR` / `EN_EVALUACION` o superior).
- **Estado resultante:** Activa `casos.fase1b_activa = true` y crea `INFORME_SRS_1B/{id_caso}` en paralelo al flujo principal; en Fase 5 controla la transición `PENDIENTE_ELEGIBILIDAD_SRS -> EN_REVISION_SECRETARIADO`.
- **Validaciones obligatorias:**
  1. **Activación manual y consulta Google Sheets:** Al pulsar "Activar Fase 1B", consulta `GET /srs/bitacora-nca/{nca}` (adaptador Google Sheets). Si encuentra analista, lo preselecciona; si devuelve `404` o falla, habilita selector manual del catálogo `SECRETARIADO_ANALISTA`. Al confirmar envía **Correo #1**.
  2. **Guardado independiente y VoBo por sección:** Cada una de las 9 secciones se guarda independientemente (`BORRADOR` | `LISTO_PARA_VOBO`). Al pasar a `LISTO_PARA_VOBO` envía **Correo #2** a `SECRETARIADO_COORDINADOR`. Si el Coordinador observa, envía **Correo #3** al Analista.
  3. **Detalle de secciones críticas:**
     - *Sección 1 (Brighton):* Se replica en `casos.brighton_publicado_json` al guardarse/aprobarse.
     - *Sección 3 (Evidencia científica):* Array ilimitado (`fuente, resumen, recomendaciones, link`) + botón/toggle **Análisis GRADE** (`Sí/No`, `resumenGRADE`, `resultadoGRADE`).
     - *Sección 4 (Investigación regulatoria):* Array ilimitado de agencias (`agencia, resumen, recomendaciones, link`) + array ilimitado de alertas de seguridad/calidad.
     - *Sección 5 (Seguimiento):* Array ilimitado de reportes/minutas (`fecha, fase, resumen, equipoInterinstitucional, decisiones`).
     - *Sección 6 (Elegibilidad):* Habilitada tras completar **Fase 5.1**. Requiere `resumen`, dictamen (`ELEGIBLE`/`OBSERVADO`) y **VoBo obligatorio de `SECRETARIADO_COORDINADOR`** para desbloquear **Fase 5.2**.
     - *Sección 7 (Resumen CONAFAV):* Habilitada tras dictamen de Fase 6; incluye resultados, recomendaciones y carga de archivo de presentación.
     - *Sección 8 (Toma de decisiones SRS):* Acciones internas SRS; resumen externo; array de `medidasReferente[]` agregadas una a una con referente-institución responsable (editables/validables individualmente por el Coordinador); generación de **Anexo al Oficio con IA (Vertex AI)** (tabla de recomendaciones por agencia + consolidado científico); selección manual de referentes destinatarios y borrador de oficio + VoBo.
     - *Sección 9 (Evaluación de informe de cierre):* Habilitada en **Fase 9** (`FAVORABLE`/`OBSERVADO` + requerimientos adicionales + VoBo).

## 4. Criterios de Aceptación
- [ ] Fase 1A pasa a llamarse `Fase 1A: Información General del Caso` y cuenta con botón manual explícito para activar `Fase 1B`.
- [ ] Al activar Fase 1B se consulta la Bitácora Google Sheets por NCA (con selector manual de respaldo) y se encola correo al Analista.
- [ ] El informe de Fase 1B es invisible fuera de `SECRETARIADO`, pero su Sección 1 (Brighton) se muestra al equipo institucional y ERR.
- [ ] Cada sección se guarda por separado y dispara correo de solicitud de VoBo al Coordinador al marcarse completa.
- [ ] Fase 5.2 permanece bloqueada hasta contar con dictamen de Elegibilidad + VoBo aprobado en Fase 1B.
- [ ] Auditoría: Toda activación, guardado de sección y VoBo queda registrada en `historial_cambios` sin exponer PII/PHI en logs de sistema.
