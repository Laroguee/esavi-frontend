import { create } from 'zustand';
import { EVENTOS_ESAVI_BASE, type EventoEsaviOption } from '../config/eventosEsaviCatalog';

export interface Establecimiento {
  id: number;
  nombre: string;
  tipo: string;
  sibasi: string;
  institucionMacro: string;
  activo: boolean;
}

interface CatalogState {
  establecimientos: Establecimiento[];
  eventosEsavi: EventoEsaviOption[];
  loading: boolean;
  setEstablecimientos: (data: Establecimiento[]) => void;
  setEventosEsavi: (data: EventoEsaviOption[]) => void;
  setLoading: (status: boolean) => void;
}

export const useCatalogStore = create<CatalogState>()((set) => ({
  establecimientos: [],
  eventosEsavi: EVENTOS_ESAVI_BASE,
  loading: false,
  setEstablecimientos: (data) => set({ establecimientos: data }),
  setEventosEsavi: (data) => set({ eventosEsavi: data }),
  setLoading: (status) => set({ loading: status }),
}));
