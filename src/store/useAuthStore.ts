import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { limpiarCacheSeguraEnLogout } from '../services/offline/offlineDB';

export type Role = 
  | 'ESAVI_LOCAL' | 'INMUNO_LOCAL' | 'EPIDEMIO_LOCAL' 
  | 'INMUNO_INSTITUCIONAL' | 'EPIDEMIO_INSTITUCIONAL' | 'ESAVI_INSTITUCIONAL' 
  | 'SECRETARIADO' | 'COMITE_EXTERNO' | 'ERR'
  | 'OBSERVADOR_EPIDEMIO' | 'OBSERVADOR_INMUNO';

export type SubRoleSRS = 'COORDINADOR' | 'ANALISTA' | 'APOYO';

export interface MockUser {
  id?: number;
  dui?: string;
  email: string;
  password?: string;
  role: Role;
  subRoleSRS?: SubRoleSRS;
  name: string;
  institucionMacro: string;
  establecimiento: string;
  id_establecimiento?: number;
  activo?: boolean;
}

interface AuthState {
  isAuthenticated: boolean;
  currentRole: Role | null;
  userSubRoleSRS: SubRoleSRS | null;
  userEmail: string | null;
  userName: string | null;
  userEstablecimiento: string | null;
  userIdEstablecimiento: number | null;
  userInstitucionMacro: string | null;
  logisticaCompletada: boolean;
  
  setSession: (user: MockUser) => void;
  setRole: (role: Role) => void;
  logout: (broadcast?: boolean) => void;
  setLogisticaCompletada: (estado: boolean) => void;
}

const authChannel = new BroadcastChannel('auth_sync_channel');

authChannel.onmessage = (event) => {
  if (event.data === 'logout') {
    // Si recibimos un mensaje de logout de otra pestaña, cerramos sesión sin emitir de nuevo
    useAuthStore.getState().logout(false);
  }
};

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      currentRole: null,
      userSubRoleSRS: null,
      userEmail: null,
      userName: null,
      userEstablecimiento: null,
      userIdEstablecimiento: null,
      userInstitucionMacro: null,
      logisticaCompletada: false,

      setSession: (user: MockUser) => set({
        isAuthenticated: true,
        currentRole: user.role,
        userSubRoleSRS: user.role === 'SECRETARIADO' ? (user.subRoleSRS || null) : null,
        userEmail: user.email,
        userName: user.name,
        userEstablecimiento: user.establecimiento,
        userIdEstablecimiento: user.id_establecimiento || null,
        userInstitucionMacro: user.institucionMacro
      }),

      setRole: (role: Role) => set({ currentRole: role }),

      logout: (broadcast = true) => {
        if (broadcast) {
          authChannel.postMessage('logout');
        }

        // Limpiar caché de consulta clínica en IndexedDB respetando borradores/cola offline
        limpiarCacheSeguraEnLogout().catch((err) =>
          console.warn('[Seguridad] No se pudo purgar caché local al cerrar sesión:', err)
        );

        // Si hay conexión, limpiar la caché de estados en localStorage y memoria
        if (typeof window !== 'undefined' && navigator.onLine) {
          localStorage.removeItem('esavi-cases-storage');
        }
        import('./useCasesStore')
          .then(({ useCasesStore }) => {
            useCasesStore.getState().limpiarMemoriaCasos();
          })
          .catch(() => {});

        set({ 
          isAuthenticated: false, 
          currentRole: null, 
          userSubRoleSRS: null,
          userEmail: null, 
          userName: null,
          userEstablecimiento: null,
          userIdEstablecimiento: null,
          userInstitucionMacro: null,
          logisticaCompletada: false
        });
      },
      
      setLogisticaCompletada: (estado: boolean) => set({ logisticaCompletada: estado }),

    }),
    {
      name: 'esavi-auth-storage',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
);