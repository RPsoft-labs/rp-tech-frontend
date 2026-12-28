'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldAlert } from 'lucide-react';
import type { RolUsuario } from '../../types/sinot';
import { useHidratado, useSesion } from '../../contexts/useSesion';
import { VistaCargando } from '../ui/EstadoVista';
import { ROLES_ASISTENCIA, tienePermisoRol } from './permisos';

export function GuardAsistencia({
  rolesPermitidos = ROLES_ASISTENCIA,
  children,
}: {
  rolesPermitidos?: RolUsuario[];
  children: ReactNode;
}) {
  const { usuario } = useSesion();
  const hidratado = useHidratado();
  const router = useRouter();

  useEffect(() => {
    if (hidratado && !usuario) router.replace('/login');
  }, [hidratado, usuario, router]);

  if (!hidratado || !usuario) {
    return <VistaCargando mensaje="Verificando permisos de Asistencia..." />;
  }
  if (!ROLES_ASISTENCIA.includes(usuario.rol)) {
    return (
      <div
        className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">Acceso no disponible</h2>
            <p className="mt-1 text-sm">Tu rol no tiene acceso al módulo Asistencia.</p>
          </div>
        </div>
      </div>
    );
  }
  if (!tienePermisoRol(usuario.rol, rolesPermitidos)) {
    return (
      <div
        className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold">Sección restringida a Gerencia</h2>
            <p className="mt-1 text-sm">
              Tu rol actual ({usuario.rol}) no tiene permiso para acceder a esta vista de
              Asistencia.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
