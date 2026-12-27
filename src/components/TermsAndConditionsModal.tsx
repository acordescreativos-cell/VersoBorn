import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileText, X } from 'lucide-react';
import { ROYALTY_CONFIG } from '../types';

interface TermsAndConditionsModalProps {
  open: boolean;
  onClose: () => void;
  onAccept?: () => void;
}

export function TermsAndConditionsModal({
  open,
  onClose,
  onAccept,
}: TermsAndConditionsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6 bg-[#05060C]/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-[#111526] border border-[#F4C96B]/30 shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden text-[#F9F4E8]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="shrink-0 px-5 sm:px-6 py-4 border-b border-[#F4C96B]/18 bg-[#0C1020] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F4C96B]/12 border border-[#F4C96B]/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#F4C96B]" />
            </div>
            <div className="min-w-0">
              <h2
                id="terms-modal-title"
                className="font-display text-base sm:text-lg font-bold tracking-[0.02em] text-[#F9F4E8] truncate"
              >
                Términos y Condiciones de VersoBorn
              </h2>
              <p className="text-[11px] text-[#B0B7CF]">
                Última actualización: diciembre de 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar términos y condiciones"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#B0B7CF] hover:text-white hover:bg-[#191F36] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Scrollable legal content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 text-sm leading-relaxed text-[#E4E7F5]">
          <p className="text-[#D4DAEE]">
            Al crear una cuenta como lector o autor en <strong className="text-[#F9F4E8]">VersoBorn</strong>,
            confirmas que has leído, comprendido y aceptado estos Términos y Condiciones. Si no estás
            de acuerdo con alguna de sus disposiciones, no debes completar tu registro ni utilizar la
            plataforma.
          </p>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              1. Objeto y funcionamiento de la plataforma
            </h3>
            <p>
              VersoBorn es una plataforma digital independiente orientada a la publicación,
              descubrimiento y lectura de obras literarias de texto (novelas, relatos, poesía y otros
              géneros) y obras visuales en formato CómicArt 9:16 organizadas por capítulos.
            </p>
            <p>
              La plataforma ofrece un catálogo filtrable por género, formato, etiquetas (#),
              búsqueda y colecciones destacadas, así como un lector interactivo con navegación
              horizontal entre páginas y capítulos.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              2. Cuentas de lector y autor
            </h3>
            <ul className="list-disc pl-5 space-y-1.5 text-[#D4DAEE]">
              <li>
                El registro e inicio de sesión se realizan mediante autenticación segura con tu
                cuenta de Google. Eres responsable de mantener la seguridad de tu cuenta y de la
                veracidad de tu nombre artístico, alias (@) y demás datos del perfil.
              </li>
              <li>
                Los lectores pueden personalizar su perfil y avatar, guardar obras en favoritos,
                seguir autores, recibir notificaciones de nuevos capítulos u obras y conservar de
                forma automática su progreso de lectura en cada obra que lean.
              </li>
              <li>
                Los autores cuentan con un estudio de creación para publicar, editar o eliminar sus
                obras y capítulos, configurar formato, género, etiquetas, portada y clasificación de
                edad (+18).
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              3. Propiedad intelectual y derechos de autor
            </h3>
            <p>
              Cada autor conserva los derechos morales y patrimoniales sobre sus textos,
              ilustraciones, personajes y portadas originales publicados en VersoBorn.
            </p>
            <p>
              Al publicar una obra, concedes a VersoBorn una licencia no exclusiva, mundial y libre
              de regalías únicamente para alojar, mostrar, promocionar dentro del catálogo y permitir
              su lectura a los usuarios de la plataforma mientras la obra permanezca publicada.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              4. Normas de contenido, etiqueta +18 y moderación
            </h3>
            <p>Está estrictamente prohibido publicar, subir o compartir contenido que:</p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#D4DAEE]">
              <li>Infrinja leyes vigentes o derechos de autor, marcas o propiedad de terceros.</li>
              <li>
                Promueva acoso, discursos de odio, violencia extrema injustificada o explotación de
                cualquier tipo.
              </li>
              <li>
                Incluya material para adultos (+18) sin activar previamente la clasificación de edad
                correspondiente antes de publicar.
              </li>
            </ul>
            <p>
              El equipo de administración de VersoBorn puede revisar obras (en especial aquellas
              marcadas o reportadas con restricción de edad), emitir avisos o advertencias al autor
              y bloquear o retirar cualquier obra o cuenta que incumpla estas normas o la ley.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              5. Monetización, apoyos y distribución de regalías
            </h3>
            <p>
              VersoBorn permite que los lectores realicen aportes voluntarios para apoyar tanto a
              los autores como al sostenimiento de la plataforma mediante pasarelas externas de
              pago como Wompi:
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-[#D4DAEE]">
              <li>
                <strong className="text-[#F9F4E8]">Apoyo al autor:</strong> actualmente cada apoyo
                voluntario tiene un valor de{' '}
                <strong className="text-[#F9F4E8]">
                  ${ROYALTY_CONFIG.donationAmount.toFixed(2)} {ROYALTY_CONFIG.currency}
                </strong>
                , distribuyéndose un{' '}
                <strong className="text-[#F4C96B]">
                  {ROYALTY_CONFIG.authorSharePercent}% para el autor
                </strong>{' '}
                (${ROYALTY_CONFIG.authorShare.toFixed(2)} {ROYALTY_CONFIG.currency}) y un{' '}
                <strong className="text-[#F9F4E8]">
                  {ROYALTY_CONFIG.platformSharePercent}% para VersoBorn
                </strong>{' '}
                (${ROYALTY_CONFIG.platformShare.toFixed(2)} {ROYALTY_CONFIG.currency}).
              </li>
              <li>
                <strong className="text-[#F9F4E8]">Pagos a autores:</strong> los pagos se
                gestionan cada día <strong className="text-[#F9F4E8]">{ROYALTY_CONFIG.payoutDayOfMonth}</strong>{' '}
                del mes, siempre y cuando el autor haya acumulado un mínimo de{' '}
                <strong className="text-[#F9F4E8]">
                  ${ROYALTY_CONFIG.minPayoutUsd.toFixed(2)} {ROYALTY_CONFIG.currency}
                </strong>{' '}
                en apoyos verificados y haya registrado correctamente sus datos bancarios privados en
                su perfil.
              </li>
              <li>
                <strong className="text-[#F9F4E8]">Verificación y aportes generales:</strong> las
                donaciones se registran para su verificación interna con la pasarela de pago antes de
                su liquidación. Los aportes voluntarios directos a la plataforma ($3, $10 o $25) se
                destinan al mantenimiento, infraestructura y crecimiento de VersoBorn y no generan
                regalías individuales.
              </li>
            </ul>
          </section>

          <section className="space-y-2 rounded-xl bg-[#F4C96B]/8 border border-[#F4C96B]/28 p-4">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              6. Cambios futuros en monetización y en la plataforma
            </h3>
            <p className="text-[#F9F4E8]">
              Al registrarte aceptas expresamente que{' '}
              <strong>
                VersoBorn podrá realizar cambios futuros en el porcentaje de monetización y
                distribución de regalías
              </strong>{' '}
              cuando sea necesario para beneficiar, sostener y asegurar el correcto funcionamiento
              de la plataforma y su ecosistema de creadores (por ejemplo, ante variaciones en
              comisiones de pago, costos operativos o nuevos modelos de beneficio).
            </p>
            <p className="text-[#D4DAEE]">
              Asimismo, aceptas que VersoBorn podrá efectuar{' '}
              <strong className="text-[#F9F4E8]">
                cambios, mejoras, actualizaciones o ajustes futuros en la plataforma en general
              </strong>
              , incluyendo sus funciones, diseño, algoritmo de descubrimiento y conteo de lecturas,
              herramientas de edición, requisitos de pago y estos Términos y Condiciones.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              7. Privacidad, datos y métricas de lectura
            </h3>
            <p>
              Tu correo electrónico y los datos bancarios registrados para el pago de regalías se
              almacenan de forma privada y nunca se muestran al público general en el catálogo.
            </p>
            <p>
              Para impulsar el descubrimiento de obras y ofrecer estadísticas transparentes,
              VersoBorn contabiliza lecturas totales, lectores únicos en ventanas de 24 horas y
              lectores comprometidos (sesiones con 5 minutos o más de lectura), además de guardar
              tu avance de lectura si inicias sesión.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#F4C96B]">
              8. Servicios externos y disponibilidad
            </h3>
            <p>
              Los pagos y apoyos se procesan a través de servicios externos como Wompi, sujetos a
              sus propias políticas de seguridad y términos de uso. VersoBorn trabaja continuamente
              para mantener el servicio disponible, aunque no puede garantizar ausencia total de
              interrupciones temporales por mantenimiento o mejoras técnicas.
            </p>
          </section>
        </div>

        {/* Footer */}
        <footer className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-[#F4C96B]/18 bg-[#0C1020] flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl bg-[#191F36] hover:bg-[#232B49] text-sm font-semibold text-[#E4E7F5] transition-colors cursor-pointer"
          >
            Cerrar
          </button>
          {onAccept && (
            <button
              type="button"
              onClick={() => {
                onAccept();
                onClose();
              }}
              className="min-h-[42px] px-5 rounded-xl bg-[#DC323C] hover:bg-[#EE444F] text-sm font-bold text-white transition-colors cursor-pointer"
            >
              Aceptar términos
            </button>
          )}
        </footer>
      </div>
    </div>,
    document.body,
  );
}
