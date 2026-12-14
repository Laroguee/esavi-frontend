# Especificación Funcional: 004-fases-7-8-9-seguimiento-cierre

> **Estado:** Aprobado  
> **Fecha:** 2026-12-14  
> **Responsable:** Equipo ESAVI / SRS

---

## 1. Objetivo
Implementar las **Fases 7, 8 y 9** del ciclo regulatorio post-CONAFAV (emisión y firma UVS del oficio de decisiones SRS, ejecución y carga de seguimientos ilimitados por acción de los referentes destinatarios, y validación/devolución o cierre definitivo en SRS), además de la regla transversal de **Cierre Directo con justificación obligatoria**.

## 2. Actores y Permisos (RBAC)
- **Roles con acceso de escritura:**
  - **Fase 7:** `SECRETARIADO_COORDINADOR` y `SECRETARIADO_ANALISTA` (edición de redacción del oficio, subida de escaneado UVS, agenda y acuerdos). Solo `SECRETARIADO_COORDINADOR` aprueba acciones y ejecuta Cierre Directo.
  - **Fase 8:** Referentes de ESAVI destinatarios (`ESAVI_INSTITUCIONAL` asignados en las acciones del oficio).
  - **Fase 9:** `SECRETARIADO_ANALISTA` (evaluación de cierre en Sección 9 de Fase 1B) y `SECRETARIADO_COORDINADOR` (VoBo, cierre definitivo o devolución al referente en Fase 8).
- **Roles con acceso de lectura:** `SECRETARIADO_APOYO`, observadores autorizados (sin acceso a evaluación interna de Fase 1B).
- **Restricciones:** En Fase 8 cada referente solo puede editar y cerrar acciones asignadas a su responsabilidad/institución; el oficio en Fase 7 no permite editar libremente el texto de las acciones fuera de los campos estructurados.

## 3. Reglas de Negocio y Transiciones de Estado
- **Estado previo requerido:** `DICTAMINADO` (con Secciones 7 y 8 de Fase 1B completadas y VoBo del oficio).
- **Estado resultante:** `EN_TOMA_DECISIONES_SRS` (Fase 7) -> `EN_SEGUIMIENTO_ACCIONES` (Fase 8) -> `EN_VALIDACION_CIERRE` (Fase 9) -> `CERRADO` o `CIERRE_OBSERVADO` (retorno a Fase 8). Alternativamente `CERRADO_DIRECTO` desde Fase 5.2, 6 o 7.
- **Validaciones obligatorias:**
  1. **Fase 7 — Congruencia Oficio/Acciones:** El cuerpo narrativo del oficio es editable, pero el bloque de acciones requeridas y sus referentes responsables es de solo lectura dentro del editor del oficio; toda corrección se hace en la tabla estructurada de `ACCIONES_REQUERIDAS` (validada por `SECRETARIADO_COORDINADOR`).
  2. **Fase 7 — Cierre del paso:** Requiere archivo escaneado del oficio firmado por **Jefatura UVS**, registro de reunión con referentes y notas con acuerdos tomados. Al cerrar dispara **Correo #4** a los referentes destinatarios.
  3. **Fase 8 — Seguimientos ilimitados y cierre:** Permite agregar `N` informes por acción (`resumen`, `fecha`, `personalApoyo`, evidencia opcional). El botón de cierre abre formulario/confirmación que exige ingresar `accionFinalCierre` para **cada** requerimiento antes de pasar a `EN_VALIDACION_CIERRE` y enviar **Correo #5** al Analista.
  4. **Fase 9 — Validación y devolución selectiva:** Analista emite dictamen (`FAVORABLE`/`OBSERVADO` + `requerimientosAdicionales`) en Sección 9 de Fase 1B. Coordinador otorga VoBo: si es `FAVORABLE` ejecuta cierre definitivo (`CERRADO`); si es `OBSERVADO`, retorna (`CIERRE_OBSERVADO`) al referente responsable de las acciones observadas y dispara **Correo #6**.
  5. **Cierre Directo (`CERRADO_DIRECTO`):** Exclusivo de `SECRETARIADO_COORDINADOR` cuando no procedan medidas externas; debe abrir un **cuadro de diálogo obligatorio** solicitando el motivo/justificación (`minLength: 10`), guardado en `casos.cierre_directo_json` y `historial_cambios`.

## 4. Criterios de Aceptación
- [ ] Fase 7 bloquea la edición directa de acciones dentro de la redacción del oficio para mantener 100% congruencia con `ACCIONES_REQUERIDAS`.
- [ ] Fase 7 permite imprimir para firma UVS, subir oficio escaneado, agendar reunión y guardar acuerdos antes de avanzar a Fase 8.
- [ ] En Fase 8 los referentes cargan informes ilimitados por acción y al cerrar deben registrar las acciones finales de cierre por cada requerimiento.
- [ ] En Fase 9, tras notificación por correo al Analista y VoBo del Coordinador, `FAVORABLE` cierra el caso y `OBSERVADO` devuelve exactamente al referente que corresponda.
- [ ] El Cierre Directo exige obligatoriamente un cuadro de diálogo con la justificación antes de cambiar el estado a `CERRADO_DIRECTO`.
- [ ] Auditoría: Toda acción queda registrada en `historial_cambios` sin exponer PII/PHI en logs de sistema.
