'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { ConfirmarDialog } from '../ui/ConfirmarDialog';
import { VistaCargando, VistaError, VistaVacia } from '../ui/EstadoVista';
import { botonPrimario, botonSecundario } from '../ui/botones';
import {
  ejecutarAccionWhatsApp,
  esTelefonoWhatsAppValido,
  guardarConfiguracionWhatsApp,
  guardarPlantillaWhatsApp,
  listarMensajesWhatsApp,
  listarPlantillasWhatsApp,
  obtenerConfiguracionWhatsApp,
  probarEnvioWhatsApp,
  probarPlantillaWhatsApp,
  reintentarMensajeWhatsApp,
  verificarPlantillasWhatsApp,
  whatsappHabilitado,
} from '../../services/sinotService';
import type {
  AccionMensajeSinot,
  ColaMensajesSinot,
  ConfiguracionCanalWhatsApp,
  EstadoMensajeSinot,
  SinotMensaje,
  SinotPlantilla,
  SinotWhatsappAccionRespuesta,
  TipoMensajeSinot,
} from '../../types/sinot';
import { formatearFechaHoraLima } from '../../utils/fechaLima';

const TIPO_LABEL: Record<TipoMensajeSinot, string> = {
  aviso: 'Aviso',
  advertencia: 'Advertencia',
  memorandum: 'Memorándum',
  correccion: 'Corrección',
};

const ESTADO_LABEL: Record<EstadoMensajeSinot, string> = {
  por_aprobar: 'Por aprobar',
  por_enviar: 'Aprobado · por enviar',
  enviando: 'Enviando',
  enviado: 'Enviado',
  fallido: 'Fallido',
  incierto: 'Incierto · requiere verificación',
  anulado: 'Anulado',
};

const EVENTO_LABEL: Record<string, string> = {
  mensaje_creado: 'Mensaje preparado',
  mensaje_estado_actualizado: 'Estado actualizado',
  whatsapp_aprobado: 'Mensaje aprobado',
  whatsapp_enlace_preparado: 'Enlace de WhatsApp preparado',
  whatsapp_confirmado_manual: 'Envío manual confirmado',
  whatsapp_reintento_habilitado: 'Reintento habilitado',
  whatsapp_enviado_meta: 'Enviado por Meta',
  whatsapp_envio_fallido: 'Envío fallido',
  whatsapp_envio_incierto: 'Envío incierto',
  whatsapp_anulado: 'Mensaje anulado',
};

const ESTADOS: (EstadoMensajeSinot | 'todos')[] = [
  'todos',
  'por_aprobar',
  'por_enviar',
  'enviando',
  'enviado',
  'fallido',
  'incierto',
  'anulado',
];

const TIPOS: (TipoMensajeSinot | 'todos')[] = [
  'todos',
  'aviso',
  'advertencia',
  'memorandum',
  'correccion',
];

const VARIABLES_PLANTILLA: Record<TipoMensajeSinot, string[]> = {
  aviso: ['nombre', 'fecha', 'hora', 'minutos', 'tramo', 'vez', 'periodo'],
  advertencia: ['nombre', 'fecha', 'hora', 'minutos', 'tramo', 'vez', 'periodo'],
  memorandum: ['nombre', 'vez', 'periodo', 'fecha', 'hora', 'numero'],
  correccion: ['nombre', 'fecha', 'motivo', 'conteo', 'periodo'],
};

const ERROR_VERIFICACION_LABEL: Record<string, string> = {
  sin_nombre_meta: 'sin nombre de plantilla Meta',
  no_existe_en_meta: 'no existe en Meta',
  idioma_no_coincide: 'idioma distinto',
  encabezado_ausente: 'sin encabezado',
  encabezado_no_coincide: 'encabezado distinto',
  variables_no_coinciden: 'variables distintas',
};

const campo =
  'min-h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus-visible:outline-blue-700';
const PAGE_SIZE = 25;
const MAX_INTENTOS = 2;

function telefonoValido(mensaje: SinotMensaje): boolean {
  return esTelefonoWhatsAppValido(mensaje.telefono);
}

function etiquetaTelefono(mensaje: SinotMensaje): { texto: string; valido: boolean } {
  if (!mensaje.telefono) return { texto: 'Sin teléfono', valido: false };
  if (!telefonoValido(mensaje)) return { texto: 'Teléfono inválido', valido: false };
  return { texto: 'Teléfono registrado', valido: true };
}

function EstadoMensaje({ mensaje }: { mensaje: SinotMensaje }) {
  const estado = mensaje.estado;
  const clase = (() => {
    if (estado === 'enviado') return 'border-emerald-300 bg-emerald-50 text-emerald-900';
    if (estado === 'fallido') return 'border-rose-300 bg-rose-50 text-rose-900';
    if (estado === 'anulado') return 'border-slate-300 bg-slate-100 text-slate-700';
    if (estado === 'por_aprobar') return 'border-amber-300 bg-amber-50 text-amber-900';
    if (estado === 'incierto') return 'border-orange-300 bg-orange-50 text-orange-900';
    return 'border-blue-300 bg-blue-50 text-blue-900';
  })();
  const tel = etiquetaTelefono(mensaje);
  return (
    <div className="flex flex-wrap items-center gap-1.5" aria-label={`Estado: ${ESTADO_LABEL[estado]}`}>
      <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-semibold ${clase}`}>
        {ESTADO_LABEL[estado]}
      </span>
      {mensaje.estado_meta && (
        <span className="inline-flex rounded-full border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700">
          {mensaje.estado_meta === 'delivered'
            ? 'Entregado'
            : mensaje.estado_meta === 'read'
              ? 'Leído'
              : mensaje.estado_meta}
        </span>
      )}
      {!tel.valido && (
        <span className="inline-flex rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-900">
          {tel.texto}
        </span>
      )}
    </div>
  );
}

export function SeccionMensajesWhatsApp({ refreshKey = 0 }: { refreshKey?: number } = {}) {
  const habilitado = whatsappHabilitado();
  const [cola, setCola] = useState<ColaMensajesSinot | null>(null);
  const [pagina, setPagina] = useState(0);
  const [estado, setEstado] = useState<EstadoMensajeSinot | 'todos'>('todos');
  const [tipo, setTipo] = useState<TipoMensajeSinot | 'todos'>('todos');
  const [cargando, setCargando] = useState(true);
  const [procesando, setProcesando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [confirmarEnviado, setConfirmarEnviado] = useState<SinotMensaje | null>(null);
  const [idExternoManual, setIdExternoManual] = useState('');
  const [enlaces, setEnlaces] = useState<Record<string, string>>({});

  const cargar = useCallback(async () => {
    if (!habilitado) return;
    setCargando(true);
    setError(null);
    try {
      setCola(await listarMensajesWhatsApp({ pagina, estado, tipo }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la cola de mensajes.');
    } finally {
      setCargando(false);
    }
  }, [estado, habilitado, pagina, tipo]);

  useEffect(() => {
    if (!habilitado) return;
    let vigente = true;
    void Promise.resolve().then(() => {
      if (vigente) return cargar();
    });
    return () => {
      vigente = false;
    };
  }, [cargar, habilitado, refreshKey]);

  const modoRevision = cola?.modo_envio === 'revision';
  const proveedorManual = cola?.proveedor_whatsapp === 'manual';
  const proveedorApiMeta = cola?.proveedor_whatsapp === 'api_meta';
  const totalPaginas = cola ? Math.max(1, Math.ceil(cola.total / PAGE_SIZE)) : 1;

  const ejecutar = async (
    item: SinotMensaje,
    accion: AccionMensajeSinot,
    opciones?: { idExterno?: string; mock?: boolean },
  ) => {
    if (procesando) return;
    setProcesando(true);
    setError(null);
    setMensaje(null);
    try {
      const respuesta = await ejecutarAccionWhatsApp({
        mensajeId: item.id,
        accion,
        idExterno: opciones?.idExterno,
        mock: opciones?.mock,
      });
      if (respuesta.duplicado) {
        setMensaje('El mensaje ya tenía un envío registrado; no se reenvió.');
      } else if (accion === 'aprobar') {
        setMensaje('Mensaje aprobado; ahora puedes preparar o enviar el mensaje.');
      } else if (accion === 'preparar_manual') {
        setMensaje('Enlace de WhatsApp preparado; el envío aún no se marca como realizado.');
        const enlace = respuesta.mensaje?.wa_link;
        if (enlace) setEnlaces((actual) => ({ ...actual, [item.id]: enlace }));
      } else if (accion === 'confirmar_manual') {
        setMensaje('Se registró el envío manual.');
        setEnlaces((actual) => {
          const siguiente = { ...actual };
          delete siguiente[item.id];
          return siguiente;
        });
      } else {
        setMensaje(respuesta.mock ? 'Envío simulado (mock) completado.' : 'Envío por API de Meta completado.');
      }
      setConfirmarEnviado(null);
      setIdExternoManual('');
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo ejecutar la acción de WhatsApp.');
    } finally {
      setProcesando(false);
    }
  };

  const reintentar = async (item: SinotMensaje) => {
    if (procesando) return;
    setProcesando(true);
    setError(null);
    setMensaje(null);
    try {
      const respuesta = await reintentarMensajeWhatsApp(item.id);
      if (respuesta.mensaje?.estado === 'por_enviar') {
        setMensaje('Reintento habilitado; el mensaje quedó listo para enviar.');
      }
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo habilitar el reintento.');
    } finally {
      setProcesando(false);
    }
  };

  if (!habilitado) return null;
  if (cargando && !cola) return <VistaCargando mensaje="Cargando cola de WhatsApp..." />;
  if (error && !cola) return <VistaError mensaje={error} onReintentar={() => void cargar()} />;

  return (
    <section className="space-y-3" aria-labelledby="mensajes-whatsapp-titulo">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="mensajes-whatsapp-titulo" className="text-sm font-bold">
            Cola e historial de WhatsApp
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            {!modoRevision
              ? 'Modo automático: seguimiento de estados; esta pantalla no aprueba ni envía.'
              : proveedorManual
                ? 'Modo revisión: coordinación aprueba, prepara el enlace wa.me y registra el resultado.'
                : 'Modo revisión: coordinación aprueba y envía con la API de Meta (mock disponible).'}
          </p>
        </div>
        <button
          type="button"
          className={botonSecundario}
          onClick={() => void cargar()}
          disabled={cargando}
        >
          <RefreshCw className="size-4" aria-hidden="true" />
          Actualizar
        </button>
      </header>

      {error && <VistaError mensaje={error} onReintentar={() => void cargar()} />}
      {mensaje && (
        <p
          className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
          role="status"
        >
          {mensaje}
        </p>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="filtro-mensaje-estado" className="mb-1 block text-xs font-semibold">
            Estado
          </label>
          <select
            id="filtro-mensaje-estado"
            className={campo}
            value={estado}
            onChange={(event) => {
              setPagina(0);
              setEstado(event.target.value as EstadoMensajeSinot | 'todos');
            }}
          >
            {ESTADOS.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion === 'todos' ? 'Todos los estados' : ESTADO_LABEL[opcion]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filtro-mensaje-tipo" className="mb-1 block text-xs font-semibold">
            Tipo de mensaje
          </label>
          <select
            id="filtro-mensaje-tipo"
            className={campo}
            value={tipo}
            onChange={(event) => {
              setPagina(0);
              setTipo(event.target.value as TipoMensajeSinot | 'todos');
            }}
          >
            {TIPOS.map((opcion) => (
              <option key={opcion} value={opcion}>
                {opcion === 'todos' ? 'Todos los tipos' : TIPO_LABEL[opcion]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!cola?.mensajes.length ? (
        <VistaVacia titulo="No hay mensajes para estos filtros." />
      ) : (
        <div className="space-y-2">
          {cola.mensajes.map((item) => {
            const eventos = cola.eventos
              .filter((evento) => evento.registro_id === item.id)
              .sort((a, b) => a.creado_en.localeCompare(b.creado_en));
            const tel = etiquetaTelefono(item);
            const digitos = (item.telefono ?? '').replace(/\D/g, '');
            const reintentoUnico =
              item.estado === 'fallido' && !item.id_externo && item.intentos < MAX_INTENTOS;
            return (
              <article
                key={item.id}
                className={`space-y-2 rounded-xl border p-3 ${
                  !tel.valido ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{item.persona_nombre}</p>
                    <p className="text-xs text-slate-600">
                      {TIPO_LABEL[item.tipo]} · Preparado {formatearFechaHoraLima(item.creado_en)}
                    </p>
                  </div>
                  <EstadoMensaje mensaje={item} />
                </div>

                <p className="text-xs text-slate-600">
                  Teléfono: {tel.texto}
                  {item.estado !== 'por_aprobar' && digitos.length > 4
                    ? ` · ${'+' + '*'.repeat(Math.max(digitos.length - 4, 2)) + digitos.slice(-4)}`
                    : ''}
                </p>

                <p className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2.5 text-sm text-slate-800">
                  {item.texto}
                </p>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                  {item.aprobado_en && <span>Aprobado {formatearFechaHoraLima(item.aprobado_en)}</span>}
                  {item.enviado_en && <span>Enviado {formatearFechaHoraLima(item.enviado_en)}</span>}
                  {item.entregado_en && <span>Entregado {formatearFechaHoraLima(item.entregado_en)}</span>}
                  {item.leido_en && <span>Leído {formatearFechaHoraLima(item.leido_en)}</span>}
                  {item.id_externo && <span>ID externo: {item.id_externo}</span>}
                  <span>Intentos: {item.intentos}</span>
                </div>

                {(item.error || item.error_meta) && (
                  <p className="rounded-lg bg-rose-50 px-2.5 py-2 text-xs text-rose-900">
                    Motivo del fallo: {item.error_meta || item.error}
                  </p>
                )}
                {item.estado === 'incierto' && (
                  <p className="rounded-lg bg-orange-50 px-2.5 py-2 text-xs text-orange-900">
                    No se puede confirmar el envío. Requiere verificación antes de reintentar.
                  </p>
                )}
                {enlaces[item.id] && (
                  <a
                    href={enlaces[item.id]}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-blue-900"
                  >
                    Abrir WhatsApp · envío aún no marcado
                  </a>
                )}

                {modoRevision && (
                  <div className="flex flex-wrap gap-2">
                    {item.estado === 'por_aprobar' && (
                      <button
                        type="button"
                        className={botonPrimario}
                        disabled={procesando || !tel.valido}
                        onClick={() => void ejecutar(item, 'aprobar')}
                      >
                        Aprobar
                      </button>
                    )}
                    {reintentoUnico && (
                      <button
                        type="button"
                        className={botonPrimario}
                        disabled={procesando}
                        onClick={() => void reintentar(item)}
                      >
                        Reintento único
                      </button>
                    )}
                    {item.estado === 'por_enviar' && proveedorManual && (
                      <>
                        <button
                          type="button"
                          className={botonSecundario}
                          disabled={procesando || !tel.valido}
                          onClick={() => void ejecutar(item, 'preparar_manual')}
                        >
                          Preparar wa.me
                        </button>
                        <button
                          type="button"
                          className={botonPrimario}
                          disabled={procesando}
                          onClick={() => {
                            setConfirmarEnviado(item);
                            setIdExternoManual('');
                          }}
                        >
                          Registrar como enviado
                        </button>
                      </>
                    )}
                    {item.estado === 'por_enviar' && proveedorApiMeta && (
                      <>
                        <button
                          type="button"
                          className={botonPrimario}
                          disabled={procesando || !tel.valido}
                          onClick={() => void ejecutar(item, 'enviar', { mock: true })}
                        >
                          Enviar (mock)
                        </button>
                        <button
                          type="button"
                          className={botonSecundario}
                          disabled={procesando || !tel.valido}
                          onClick={() => void ejecutar(item, 'enviar')}
                        >
                          Enviar por Meta
                        </button>
                      </>
                    )}
                  </div>
                )}

                <details className="border-t border-slate-100 pt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-blue-800">
                    Historial del mensaje ({eventos.length})
                  </summary>
                  {eventos.length ? (
                    <ol className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3">
                      {eventos.map((evento) => {
                        const estadoNuevo = evento.despues?.estado;
                        const estadoAnterior = evento.antes?.estado;
                        return (
                          <li key={evento.id} className="text-xs">
                            <p className="font-semibold">
                              {EVENTO_LABEL[evento.accion] ?? evento.accion.replaceAll('_', ' ')}
                              {typeof estadoAnterior === 'string' &&
                                typeof estadoNuevo === 'string' &&
                                `: ${ESTADO_LABEL[estadoAnterior as EstadoMensajeSinot] ?? estadoAnterior} → ${ESTADO_LABEL[estadoNuevo as EstadoMensajeSinot] ?? estadoNuevo}`}
                            </p>
                            <p className="text-slate-600">
                              {evento.usuario_nombre} · {formatearFechaHoraLima(evento.creado_en)}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  ) : (
                    <p className="mt-2 text-xs text-slate-600">
                      No hay eventos auditados para este mensaje todavía.
                    </p>
                  )}
                </details>
              </article>
            );
          })}
        </div>
      )}

      {cola && cola.total > PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>
            Página {pagina + 1} de {totalPaginas} · {cola.total} mensajes
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              className={botonSecundario}
              disabled={pagina === 0 || cargando}
              onClick={() => setPagina((actual) => Math.max(0, actual - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className={botonSecundario}
              disabled={pagina + 1 >= totalPaginas || cargando}
              onClick={() => setPagina((actual) => actual + 1)}
            >
              Siguiente
            </button>
          </div>
        </div>
      )}

      <ConfirmarDialog
        abierto={Boolean(confirmarEnviado)}
        titulo="Registrar mensaje enviado"
        descripcion="Confirma solo si ya enviaste el mensaje desde WhatsApp. La pantalla no puede verificar el envío externo."
        textoConfirmar="Sí, ya fue enviado"
        procesando={procesando}
        onCancelar={() => setConfirmarEnviado(null)}
        detalle={
          <label htmlFor="id-externo-manual" className="mb-1 block text-sm font-semibold">
            ID externo (opcional)
            <input
              id="id-externo-manual"
              className={campo}
              value={idExternoManual}
              onChange={(event) => setIdExternoManual(event.target.value)}
              placeholder="wamid...."
            />
          </label>
        }
        onConfirmar={() => {
          if (confirmarEnviado) {
            void ejecutar(confirmarEnviado, 'confirmar_manual', { idExterno: idExternoManual });
          }
        }}
      />
    </section>
  );
}

export function ConfiguracionWhatsApp() {
  const habilitado = whatsappHabilitado();
  const [plantillas, setPlantillas] = useState<SinotPlantilla[]>([]);
  const [borradores, setBorradores] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<ConfiguracionCanalWhatsApp | null>(null);
  const [proveedor, setProveedor] = useState<'manual' | 'api_meta'>('manual');
  const [destinosTexto, setDestinosTexto] = useState('');
  const [telefonoPrueba, setTelefonoPrueba] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState<string | null>(null);
  const [guardandoConfig, setGuardandoConfig] = useState(false);
  const [verificando, setVerificando] = useState(false);
  const [enviandoPrueba, setEnviandoPrueba] = useState(false);
  const [tipoPrueba, setTipoPrueba] = useState<TipoMensajeSinot>('aviso');
  const [enviandoPlantilla, setEnviandoPlantilla] = useState(false);
  const [verificacion, setVerificacion] = useState<SinotWhatsappAccionRespuesta | null>(null);
  const [mensajePrueba, setMensajePrueba] = useState<string | null>(null);
  const [mensajePlantilla, setMensajePlantilla] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!habilitado) return;
    setCargando(true);
    setError(null);
    try {
      const [resultado, configuracion] = await Promise.all([
        listarPlantillasWhatsApp(),
        obtenerConfiguracionWhatsApp(),
      ]);
      setPlantillas(resultado);
      setBorradores(
        Object.fromEntries(resultado.map((plantilla) => [plantilla.id, plantilla.texto_plantilla])),
      );
      setConfig(configuracion);
      setProveedor(configuracion.proveedor_whatsapp);
      setDestinosTexto(configuracion.whatsapp_destinos_prueba.join('\n'));
      setTelefonoPrueba(
        (actual) => actual || configuracion.whatsapp_destinos_prueba[0] || '',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la configuración de WhatsApp.');
    } finally {
      setCargando(false);
    }
  }, [habilitado]);

  useEffect(() => {
    if (!habilitado) return;
    let vigente = true;
    void Promise.resolve().then(() => {
      if (vigente) return cargar();
    });
    return () => {
      vigente = false;
    };
  }, [cargar, habilitado]);

  const guardarPlantilla = async (plantilla: SinotPlantilla) => {
    const texto = borradores[plantilla.id] ?? '';
    const variablesPermitidas = VARIABLES_PLANTILLA[plantilla.tipo];
    const variables = Array.from(texto.matchAll(/\{\{?([^{}\s]+)\}?\}/g)).map(
      (coincidencia) => coincidencia[1],
    );
    const desconocidas = [
      ...new Set(variables.filter((variable) => !variablesPermitidas.includes(variable))),
    ];
    if (!texto.trim()) {
      setError('El texto de la plantilla no puede estar vacío.');
      return;
    }
    if (desconocidas.length) {
      setError(
        `Variables no admitidas para ${TIPO_LABEL[plantilla.tipo]}: ${desconocidas.join(', ')}.`,
      );
      return;
    }

    setGuardando(plantilla.id);
    setError(null);
    setMensaje(null);
    try {
      await guardarPlantillaWhatsApp({ plantillaId: plantilla.id, texto });
      setMensaje(`Plantilla de ${TIPO_LABEL[plantilla.tipo]} guardada.`);
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la plantilla.');
    } finally {
      setGuardando(null);
    }
  };

  const guardarConfiguracion = async () => {
    const destinos = destinosTexto
      .split(/[\n,;]+/)
      .map((destino) => destino.trim())
      .filter(Boolean);
    setGuardandoConfig(true);
    setError(null);
    setMensaje(null);
    try {
      await guardarConfiguracionWhatsApp({
        proveedor_whatsapp: proveedor,
        whatsapp_destinos_prueba: destinos,
      });
      setMensaje('Proveedor y destinos de prueba guardados.');
      await cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar la configuración de WhatsApp.');
    } finally {
      setGuardandoConfig(false);
    }
  };

  const verificarPlantillas = async () => {
    setVerificando(true);
    setError(null);
    try {
      setVerificacion(await verificarPlantillasWhatsApp());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron verificar las plantillas.');
    } finally {
      setVerificando(false);
    }
  };

  const enviarPrueba = async () => {
    setEnviandoPrueba(true);
    setError(null);
    setMensajePrueba(null);
    try {
      const resultado = await probarEnvioWhatsApp(telefonoPrueba);
      setMensajePrueba(
        `Plantilla hello_world enviada${resultado.mock ? ' (simulado)' : ''}: id ${resultado.id_externo ?? '—'} a ${resultado.telefono_enmascarado ?? 'destino'}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la prueba.');
    } finally {
      setEnviandoPrueba(false);
    }
  };

  const enviarPlantillaPrueba = async () => {
    setEnviandoPlantilla(true);
    setError(null);
    setMensajePlantilla(null);
    try {
      const resultado = await probarPlantillaWhatsApp(tipoPrueba, telefonoPrueba);
      setMensajePlantilla(
        `Plantilla ${resultado.plantilla ?? tipoPrueba} (${TIPO_LABEL[tipoPrueba]}) enviada${resultado.mock ? ' (simulado)' : ''}: id ${resultado.id_externo ?? '—'} a ${resultado.telefono_enmascarado ?? 'destino'}.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo enviar la plantilla de prueba.');
    } finally {
      setEnviandoPlantilla(false);
    }
  };

  const plantillasOrdenadas = useMemo(
    () => [...plantillas].sort((a, b) => TIPOS.indexOf(a.tipo) - TIPOS.indexOf(b.tipo)),
    [plantillas],
  );

  if (!habilitado) return null;
  if (cargando && !plantillas.length) {
    return <VistaCargando mensaje="Cargando configuración de WhatsApp..." />;
  }
  if (error && !plantillas.length) {
    return <VistaError mensaje={error} onReintentar={() => void cargar()} />;
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3" aria-labelledby="canal-whatsapp-titulo">
        <header>
          <h2 id="canal-whatsapp-titulo" className="text-sm font-bold">
            Proveedor y destinos de prueba
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Manual genera enlaces wa.me; API Meta envía por WhatsApp Cloud API. Mientras el modo
            prueba esté activo, solo se envían mensajes a los destinos de esta lista (máximo 5).
          </p>
        </header>
        {error && <VistaError mensaje={error} onReintentar={() => void cargar()} />}
        {mensaje && (
          <p
            className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
            role="status"
          >
            {mensaje}
          </p>
        )}
        <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
          <div>
            <label htmlFor="proveedor-whatsapp" className="mb-1 block text-xs font-semibold">
              Proveedor de WhatsApp
            </label>
            <select
              id="proveedor-whatsapp"
              value={proveedor}
              onChange={(event) => setProveedor(event.target.value as 'manual' | 'api_meta')}
              className={campo}
            >
              <option value="manual">Manual (enlaces wa.me)</option>
              <option value="api_meta">API Meta (WhatsApp Cloud API)</option>
            </select>
            <p className="mt-1 text-xs text-slate-600">
              {config?.whatsapp_modo_prueba
                ? 'Modo prueba activo: solo destinos autorizados.'
                : 'Modo prueba desactivado en la configuración.'}
            </p>
          </div>
          <div>
            <label htmlFor="destinos-prueba" className="mb-1 block text-xs font-semibold">
              Destinos de prueba autorizados (uno por línea)
            </label>
            <textarea
              id="destinos-prueba"
              value={destinosTexto}
              onChange={(event) => setDestinosTexto(event.target.value)}
              className={campo}
              rows={3}
              placeholder="51944941179"
            />
          </div>
          <div className="flex justify-end sm:col-span-2">
            <button
              type="button"
              className={botonPrimario}
              disabled={guardandoConfig || cargando}
              onClick={() => void guardarConfiguracion()}
            >
              {guardandoConfig ? 'Guardando...' : 'Guardar proveedor y destinos'}
            </button>
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
          <h3 className="text-sm font-semibold">Verificación y prueba con Meta</h3>
          <p className="text-xs text-slate-600">
            Los envíos de prueba son voluntarios: no crean mensajes en la cola ni afectan los
            contadores. Solo se permiten destinos de la lista autorizada.
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-52 flex-1">
              <label htmlFor="telefono-prueba" className="mb-1 block text-xs font-semibold">
                Teléfono de destino de pruebas
              </label>
              <input
                id="telefono-prueba"
                value={telefonoPrueba}
                onChange={(event) => setTelefonoPrueba(event.target.value)}
                className={campo}
                placeholder="51944941179"
                inputMode="numeric"
              />
            </div>
            <button
              type="button"
              className={botonSecundario}
              disabled={enviandoPrueba || cargando || !telefonoPrueba.trim()}
              onClick={() => void enviarPrueba()}
            >
              {enviandoPrueba ? 'Enviando...' : 'Enviar hello_world'}
            </button>
            <button
              type="button"
              className={botonSecundario}
              disabled={verificando || cargando}
              onClick={() => void verificarPlantillas()}
            >
              {verificando ? 'Verificando...' : 'Verificar plantillas en Meta'}
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-2">
            <div className="min-w-52 flex-1">
              <label htmlFor="tipo-prueba" className="mb-1 block text-xs font-semibold">
                Plantilla real a probar (se envían datos de ejemplo)
              </label>
              <select
                id="tipo-prueba"
                value={tipoPrueba}
                onChange={(event) => setTipoPrueba(event.target.value as TipoMensajeSinot)}
                className={campo}
              >
                {plantillasOrdenadas.map((plantilla) => (
                  <option key={plantilla.tipo} value={plantilla.tipo}>
                    {TIPO_LABEL[plantilla.tipo]}
                    {plantilla.plantilla_meta_nombre
                      ? ` · ${plantilla.plantilla_meta_nombre}`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              className={botonPrimario}
              disabled={enviandoPlantilla || cargando || !telefonoPrueba.trim()}
              onClick={() => void enviarPlantillaPrueba()}
            >
              {enviandoPlantilla ? 'Enviando...' : 'Enviar mensaje de prueba'}
            </button>
          </div>
          {mensajePlantilla && (
            <p
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
              role="status"
            >
              {mensajePlantilla}
            </p>
          )}
          {mensajePrueba && (
            <p
              className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
              role="status"
            >
              {mensajePrueba}
            </p>
          )}
          {verificacion && (
            <div className="space-y-2" aria-live="polite">
              <p
                className={`text-sm font-semibold ${
                  verificacion.todas_ok ? 'text-emerald-800' : 'text-amber-800'
                }`}
              >
                {verificacion.todas_ok
                  ? 'Las 4 plantillas coinciden con Meta.'
                  : `Verificación con observaciones${
                      verificacion.faltantes?.length
                        ? ` · faltan: ${verificacion.faltantes.join(', ')}`
                        : ''
                    }.`}
              </p>
              <ul className="space-y-1.5">
                {(verificacion.plantillas ?? []).map((plantilla) => (
                  <li
                    key={plantilla.tipo}
                    className="rounded-lg bg-slate-50 px-2.5 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">
                        {TIPO_LABEL[plantilla.tipo as TipoMensajeSinot] ?? plantilla.tipo}
                      </span>
                      <span className="text-slate-600">
                        {plantilla.nombre_configurado ?? 'sin nombre'}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-semibold ${
                          plantilla.ok
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                            : 'border-rose-300 bg-rose-50 text-rose-900'
                        }`}
                      >
                        {plantilla.ok ? 'OK' : 'Revisar'}
                      </span>
                      {plantilla.estado_meta && (
                        <span className="rounded-full border border-slate-300 bg-white px-2 py-0.5 font-semibold text-slate-700">
                          Meta: {plantilla.estado_meta}
                        </span>
                      )}
                      {plantilla.categoria_meta && (
                        <span className="text-slate-600">{plantilla.categoria_meta}</span>
                      )}
                    </div>
                    <p className="mt-1 text-slate-600">
                      Encabezado: {plantilla.encabezado_ok ? 'coincide' : 'no coincide'} ·
                      Variables: {plantilla.variables_meta}/
                      {plantilla.variables_configuradas.length}
                      {plantilla.idioma_meta ? ` · Idioma Meta: ${plantilla.idioma_meta}` : ''}
                      {plantilla.errores.length
                        ? ` · ${plantilla.errores
                            .map((codigo) => ERROR_VERIFICACION_LABEL[codigo] ?? codigo)
                            .join(', ')}`
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="plantillas-whatsapp-titulo">
        <header>
          <h2 id="plantillas-whatsapp-titulo" className="text-sm font-bold">
            Plantillas de WhatsApp
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Edita los textos base. Los cambios se aplican a mensajes nuevos; no reescriben los que ya
            están en la cola.
          </p>
        </header>
        {plantillasOrdenadas.map((plantilla) => {
          const texto = borradores[plantilla.id] ?? '';
          const modificado = texto !== plantilla.texto_plantilla;
          return (
            <article
              key={plantilla.id}
              className="space-y-2 rounded-lg border border-slate-200 bg-white p-3"
            >
              <label htmlFor={`plantilla-${plantilla.tipo}`} className="block text-sm font-semibold">
                {TIPO_LABEL[plantilla.tipo]}
              </label>
              {plantilla.plantilla_meta_nombre && (
                <p className="text-xs text-slate-500">
                  Plantilla Meta:{' '}
                  <span className="font-semibold">{plantilla.plantilla_meta_nombre}</span> · idioma{' '}
                  {plantilla.plantilla_meta_idioma ?? '—'} · orden de variables:{' '}
                  {plantilla.plantilla_meta_variables.join(', ') || '—'}
                </p>
              )}
              <p className="text-xs text-slate-500">
                Variables disponibles:{' '}
                {VARIABLES_PLANTILLA[plantilla.tipo].map((variable) => `{${variable}}`).join(', ')}
              </p>
              <textarea
                id={`plantilla-${plantilla.tipo}`}
                required
                value={texto}
                onChange={(event) =>
                  setBorradores((actual) => ({ ...actual, [plantilla.id]: event.target.value }))
                }
                className={campo}
                rows={4}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  className={botonPrimario}
                  disabled={!modificado || guardando !== null || cargando}
                  onClick={() => void guardarPlantilla(plantilla)}
                >
                  {guardando === plantilla.id ? 'Guardando...' : 'Guardar plantilla'}
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
