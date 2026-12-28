import { ConfiguracionPage, GuardAsistencia, ROLES_GERENCIA } from '@/features/sinot';

export const instant = false;

export default function AsistenciaConfiguracionPage() {
  return (
    <GuardAsistencia rolesPermitidos={ROLES_GERENCIA}>
      <ConfiguracionPage />
    </GuardAsistencia>
  );
}
