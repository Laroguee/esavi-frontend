import { BrowserRouter, HashRouter, Routes, Route } from 'react-router-dom';
import MainLayout from './components/layout/MainLayout';
import Dashboard from './features/cases/Dashboard';
import FormularioApertura from './features/forms/Fase1_Apertura/FormularioApertura';
import CaseDetail from './features/cases/CaseDetail';
import MatrizRiesgo from './features/forms/Fase2_Riesgo/MatrizRiesgo';
import AnexoVII_Clinico from './features/forms/Fase4_Investigacion/AnexoVII_Clinico';
import AnexoV_PuestoVacuna from './features/forms/Fase4_Investigacion/AnexoV_PuestoVacuna';
import AnexoVI_Domicilio from './features/forms/Fase4_Investigacion/AnexoVI_Domicilio';
import DictamenCausalidad from './features/comittee/DictamenCausalidad';
import NotificacionInicial from './features/forms/Fase1_Notificacion/NotificacionInicial';
import AsignacionERR from './features/forms/Fase3_Asignacion/AsignacionERR';
import AnexoIII_Logistica from './features/forms/Fase4_Investigacion/AnexoIII_Logistica';
import InformeTecnico from './features/cases/InformeTecnico';
import Login from './features/auth/Login';
import ProtectedRoute from './components/layout/ProtectedRoute';
import RoleProtectedRoute from './components/layout/RoleProtectedRoute';
import TrabajoCampo from './features/cases/TrabajoCampo';
import BandejaComite from './features/comittee/BandejaComite';
import ModuloAdministracion from './features/administration/ModuloAdministracion';
import ExpedienteDigital from './features/cases/ExpedienteDigital';
import ReunionCierreFase5 from './features/forms/Fase5_ControlCalidad/ReunionCierreFase5';
import TomaDecisionesSRS from './features/srs/TomaDecisionesSRS';
import SeguimientoAcciones from './features/cases/SeguimientoAcciones';
import ValidacionCierreSRS from './features/srs/ValidacionCierreSRS';
import AnexoII_Presentacion from './features/cases/AnexoII_Presentacion';
import ReporteSituacion from './features/cases/ReporteSituacion';
import BandejaNotificaciones from './features/notifications/BandejaNotificaciones';

const RouterComponent = import.meta.env.VITE_ROUTER_MODE === 'browser' ? BrowserRouter : HashRouter;

export default function App() {
  return (
    // Router dual: BrowserRouter en Nginx/GCP y HashRouter en GitHub Pages
    <RouterComponent>
      <Routes>
        {/* RUTA PÚBLICA */}
        <Route path="/login" element={<Login />} />

        {/* RUTAS PROTEGIDAS */}
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<MainLayout />}>
            <Route index element={<Dashboard />} />
            <Route path="nuevo-caso" element={<FormularioApertura />} />
            <Route path="caso/:id" element={<CaseDetail />} />
            <Route path="matriz-riesgo/:id" element={<MatrizRiesgo />} />
            <Route path="anexo-clinico/:id" element={<AnexoVII_Clinico />} />
            <Route path="anexo-puesto/:id" element={<AnexoV_PuestoVacuna />} />
            <Route path="anexo-domicilio/:id" element={<AnexoVI_Domicilio />} />
            <Route path="comite-causalidad" element={<DictamenCausalidad />} />
            <Route path="comittee-causalidad" element={<DictamenCausalidad />} />
            <Route path="comitée-causalidad" element={<DictamenCausalidad />} />
            <Route path="notificacion-inicial" element={<NotificacionInicial />} />
            <Route path="asignar-equipo/:id" element={<AsignacionERR />} />
            <Route path="anexo-logistica/:id" element={<AnexoIII_Logistica />} />
            <Route path="dictamen/:id" element={<DictamenCausalidad />} />
            <Route path="trabajo-campo" element={<TrabajoCampo />} />
            <Route element={<RoleProtectedRoute allowedRoles={['COMITE_EXTERNO', 'SECRETARIADO']} />}>
              <Route path="bandeja-comite" element={<BandejaComite />} />
              <Route path="bandeja-comittee" element={<BandejaComite />} />
              <Route path="bandeja-comitée" element={<BandejaComite />} />
            </Route>
            {/* RUTA DE ADMINISTRACIÓN BLINDADA POR ROL */}
            <Route element={<RoleProtectedRoute allowedRoles={['SECRETARIADO']} />}>
              <Route path="administracion" element={<ModuloAdministracion />} />
            </Route>
            <Route path="caso/:id/expediente" element={<ExpedienteDigital />} />
            <Route path="reunion-cierre/:id" element={<ReunionCierreFase5 />} />
            <Route path="informe-tecnico/:id" element={<InformeTecnico />} />
            <Route path="toma-decisiones/:id" element={<TomaDecisionesSRS />} />
            <Route path="seguimiento-acciones/:id" element={<SeguimientoAcciones />} />
            <Route path="validacion-cierre/:id" element={<ValidacionCierreSRS />} />
            <Route path="anexo-ii/:id" element={<AnexoII_Presentacion />} />
            <Route path="sitrep/:id" element={<ReporteSituacion />} />
            <Route path="notificaciones" element={<BandejaNotificaciones />} />
          </Route>
        </Route>
      </Routes>
    </RouterComponent>
  );
}
