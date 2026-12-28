'use client';

import { useSyncExternalStore } from 'react';
import { leerSesionEstable, suscribirSesion } from '@/lib/datos/sesion';
import type { RolUsuario, UsuarioSesion } from '../types/sinot';

const ROLES_PRIORIDAD: RolUsuario[] = [
  'superadmin',
  'gerente',
  'coordinador',
  'consulta',
  'ventas',
  'tecnico',
  'pantalla',
];

function rolPrincipalDe(roles: RolUsuario[]): RolUsuario {
  return ROLES_PRIORIDAD.find((rol) => roles.includes(rol)) ?? roles[0] ?? 'consulta';
}

const suscribirHidratacion = () => () => {};

export function useHidratado(): boolean {
  return useSyncExternalStore(
    suscribirHidratacion,
    () => true,
    () => false,
  );
}

export interface SesionSinot {
  usuario: UsuarioSesion | null;
}

export function useSesion(): SesionSinot {
  const sesion = useSyncExternalStore(suscribirSesion, leerSesionEstable, () => null);
  if (!sesion || !sesion.usuario.activo || sesion.rolesVigentes.length === 0) {
    return { usuario: null };
  }
  return {
    usuario: {
      id: sesion.usuario.id,
      nombre_completo: sesion.usuario.nombre_completo,
      email: sesion.usuario.email,
      rol: rolPrincipalDe(sesion.rolesVigentes),
      empresa_id: sesion.empresa.id || sesion.usuario.empresa_id,
      empresa_nombre: sesion.empresa.nombre || 'RP-TECH',
    },
  };
}
