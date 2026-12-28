'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { CalendarCheck2, FileText, History, MessageSquare, Settings } from 'lucide-react';
import { useHidratado, useSesion } from '../../contexts/useSesion';
import { VistaCargando } from '../ui/EstadoVista';
import { ROLES_ASISTENCIA, ROLES_GERENCIA, tienePermisoRol } from './permisos';

const NAV_ITEMS = [
  {
    href: '/asistencia',
    label: 'Bandeja del día',
    icon: CalendarCheck2,
    roles: ROLES_ASISTENCIA,
  },
  {
    href: '/asistencia/whatsapp',
    label: 'WhatsApp',
    icon: MessageSquare,
    roles: ROLES_ASISTENCIA,
  },
  {
    href: '/asistencia/memorandums',
    label: 'Memorándums',
    icon: FileText,
    roles: ROLES_ASISTENCIA,
  },
  {
    href: '/asistencia/historial',
    label: 'Historial por persona',
    icon: History,
    roles: ROLES_ASISTENCIA,
  },
  {
    href: '/asistencia/configuracion',
    label: 'Configuración',
    icon: Settings,
    roles: ROLES_GERENCIA,
  },
];

function estaActivo(pathname: string, href: string): boolean {
  if (href === '/asistencia') return pathname === href || pathname === `${href}/`;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function LayoutPrincipal({ children }: { children: ReactNode }) {
  const { usuario } = useSesion();
  const hidratado = useHidratado();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (hidratado && !usuario) router.replace('/login');
  }, [hidratado, usuario, router]);

  if (!hidratado || !usuario) {
    return <VistaCargando mensaje="Verificando sesión..." />;
  }
  if (!ROLES_ASISTENCIA.includes(usuario.rol)) {
    return (
      <section
        className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950"
        role="alert"
      >
        <h1 className="text-base font-bold">Acceso no disponible</h1>
        <p className="mt-1 text-sm">Tu rol no tiene acceso al módulo Asistencia.</p>
      </section>
    );
  }

  const items = NAV_ITEMS.filter((item) => tienePermisoRol(usuario.rol, item.roles));

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <nav
        aria-label="Menú Asistencia"
        className="flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card p-1.5"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const activo = estaActivo(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={activo ? 'page' : undefined}
              className={`flex min-h-9 items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                activo
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
