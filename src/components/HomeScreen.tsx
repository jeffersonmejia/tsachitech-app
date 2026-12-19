import { ArrowDown, ArrowRight, ArrowUpRight, CloudRain, Compass, ShieldCheck, Waves } from 'lucide-react';

export function HomeScreen({
  onMonitor,
  onSimulator,
}: {
  onMonitor: () => void;
  onSimulator: () => void;
}) {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7f8f5] text-[#17251f]">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-9 lg:px-14">
        <header className="flex items-center justify-between border-b border-[#17251f]/10 py-5">
          <a href="#inicio" className="flex items-center gap-3" aria-label="Zaracay Resiliente, inicio">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#163d36] text-[#d8efad]"><Waves className="h-6 w-6" /></span>
            <span><span className="block font-display text-sm font-extrabold tracking-[.13em]">ZARACAY</span><span className="block text-[10px] font-semibold tracking-[.19em] text-[#708078]">RESILIENTE</span></span>
          </a>
          <button onClick={onMonitor} className="rounded-full bg-[#163d36] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#24584d]">Explorar plataforma <ArrowUpRight className="ml-1 inline h-4 w-4" /></button>
        </header>

        <section id="inicio" className="grid items-center gap-10 py-11 sm:py-14 lg:grid-cols-[.92fr_1.08fr] lg:gap-14 lg:py-16">
          <div className="relative z-10">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#d9e4d2] bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#41654d]"><span className="h-2 w-2 rounded-full bg-[#89ad53]" /> Tecnología para comunidades más preparadas</p>
            <h1 className="max-w-[620px] font-display text-[clamp(2.75rem,5.5vw,4.75rem)] font-extrabold leading-[.99] tracking-[-.065em]">Ver lo que viene.<br /><span className="text-[#6d9050]">Prepararse a tiempo.</span></h1>
            <p className="mt-6 max-w-[520px] text-base leading-7 text-[#68766f] sm:text-[17px] sm:leading-7">Una nueva forma de entender el riesgo de inundación en el barrio Zaracay. Pronóstico, señales preventivas y escenarios 3D en un solo lugar.</p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <button onClick={onMonitor} className="group inline-flex items-center justify-center gap-3 rounded-full bg-[#163d36] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#163d36]/15 transition hover:-translate-y-0.5 hover:bg-[#24584d]">Ver monitoreo preventivo <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></button>
              <button onClick={onSimulator} className="inline-flex items-center justify-center gap-2 rounded-full border border-[#cad5ca] bg-transparent px-6 py-3.5 text-sm font-bold text-[#28443b] transition hover:bg-white"><Compass className="h-4 w-4" /> Explorar simulador 3D</button>
            </div>
            <div className="mt-11 flex flex-wrap gap-x-7 gap-y-3 border-t border-[#17251f]/10 pt-6 text-xs font-semibold text-[#68766f]">
              <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#6d9050]" /> Información clara y accionable</span>
              <span className="inline-flex items-center gap-2"><Waves className="h-4 w-4 text-[#6d9050]" /> Diseñado para Santo Domingo</span>
            </div>
          </div>

          <div className="relative min-h-[400px] w-full overflow-hidden rounded-[1.75rem] bg-[#14372f] shadow-2xl shadow-[#17362c]/15 sm:min-h-[470px] lg:min-h-[520px]">
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_30%,rgba(167,197,128,.22),transparent_45%),linear-gradient(145deg,#24493d_0%,#122e29_55%,#102522_100%)]" />
            <div className="absolute -right-16 top-14 h-80 w-80 rounded-full border border-white/10" />
            <div className="absolute -right-2 top-28 h-64 w-64 rounded-full border border-white/10" />
            <div className="absolute right-12 top-44 h-48 w-48 rounded-full border border-white/10" />
            <svg className="absolute inset-0 h-full w-full opacity-90" viewBox="0 0 760 610" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
              <path d="M-40 443C90 393 127 510 249 465C356 426 360 325 474 356C570 383 637 497 795 421" stroke="#7cae92" strokeWidth="72" strokeLinecap="round" opacity=".3" />
              <path d="M-40 443C90 393 127 510 249 465C356 426 360 325 474 356C570 383 637 497 795 421" stroke="#a6d6b2" strokeWidth="2" strokeDasharray="4 9" opacity=".7" />
              <path d="M85 105L176 180L144 263L245 313L208 399M385 78L335 171L410 234L352 321L408 406M630 102L560 184L596 261L523 328L572 409M60 310L144 263L245 313L335 271L410 234L515 266L596 261L694 315" stroke="#d5dfb6" strokeWidth="2" opacity=".35" />
              <path d="M85 105L176 180L144 263L245 313L208 399M385 78L335 171L410 234L352 321L408 406M630 102L560 184L596 261L523 328L572 409" stroke="#d5dfb6" strokeWidth="9" opacity=".06" />
              <circle cx="410" cy="234" r="7" fill="#d9eeae" /><circle cx="410" cy="234" r="17" stroke="#d9eeae" strokeOpacity=".55" />
              <circle cx="208" cy="399" r="6" fill="#efc987" /><circle cx="572" cy="409" r="6" fill="#efc987" />
            </svg>
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full border border-white/15 bg-[#102722]/65 px-3 py-2 text-[10px] font-bold uppercase tracking-[.13em] text-white/80 backdrop-blur sm:left-7 sm:top-7"><span className="h-2 w-2 rounded-full bg-[#b9d48c]" /> VISTA DE LA CUENCA</div>
            <div className="absolute right-5 top-5 rounded-full border border-white/15 bg-[#102722]/65 px-3 py-2 text-[10px] font-semibold text-white/75 backdrop-blur sm:right-7 sm:top-7">RÍO POVE · SANTO DOMINGO</div>
            <div className="absolute bottom-4 left-4 right-4 rounded-2xl border border-white/15 bg-[#102722]/80 p-4 text-white backdrop-blur-md sm:bottom-5 sm:left-5 sm:right-5 sm:p-5">
              <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#c4d9a5]">Un territorio, nuevas perspectivas</p><h2 className="mt-2 font-display text-xl font-bold sm:text-2xl">Del pronóstico a la preparación</h2></div><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/10"><CloudRain className="h-5 w-5 text-[#c4d9a5]" /></span></div>
              <p className="mt-3 max-w-lg text-sm leading-6 text-white/65">Visualiza el entorno, explora escenarios y encuentra información útil para conversar y prepararte en comunidad.</p>
              <button onClick={onSimulator} className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-[#d8efad] hover:text-white">Ver el territorio en 3D <ArrowRight className="h-3.5 w-3.5" /></button>
            </div>
            <span className="absolute bottom-[250px] left-[48%] hidden rounded-lg border border-white/15 bg-[#102722]/80 px-3 py-2 text-[10px] font-semibold text-white/90 backdrop-blur sm:block">Río Pove <ArrowDown className="ml-2 inline h-3 w-3" /></span>
          </div>
        </section>

        <section id="solucion" className="border-t border-[#17251f]/10 py-12 sm:py-16">
          <div className="grid gap-6 md:grid-cols-[.8fr_1.2fr] md:items-end">
            <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#6d9050]">Una mejor manera de prepararse</p><h2 className="mt-3 max-w-md font-display text-3xl font-bold leading-tight tracking-[-.04em] sm:text-4xl">La información local puede cambiar cómo actuamos.</h2></div>
            <p className="max-w-2xl text-sm leading-7 text-[#68766f] sm:text-base">Zaracay Resiliente reúne herramientas para leer las condiciones, visualizar el territorio y planificar con más contexto. Una plataforma demostrativa pensada para fortalecer la conversación entre vecinos, instituciones y equipos de respuesta.</p>
          </div>
        </section>

        <section id="herramientas" className="grid gap-4 pb-14 sm:grid-cols-2 sm:pb-20">
          <button onClick={onMonitor} className="group rounded-3xl border border-[#dce3da] bg-white p-6 text-left transition hover:-translate-y-1 hover:border-[#9caf8b] hover:shadow-xl hover:shadow-[#1c3829]/[.06] sm:p-8">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf3e6] text-[#547746]"><CloudRain className="h-6 w-6" /></span><span className="mt-7 block font-display text-xl font-bold">Monitoreo preventivo</span><span className="mt-2 block max-w-md text-sm leading-6 text-[#68766f]">Consulta pronósticos, revisa señales de atención y encuentra pasos sencillos para estar mejor preparado.</span><span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#41654d]">Abrir monitoreo <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </button>
          <button onClick={onSimulator} className="group rounded-3xl border border-[#dce3da] bg-white p-6 text-left transition hover:-translate-y-1 hover:border-[#9caf8b] hover:shadow-xl hover:shadow-[#1c3829]/[.06] sm:p-8">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf0ec] text-[#365e52]"><Compass className="h-6 w-6" /></span><span className="mt-7 block font-display text-xl font-bold">Simulador del territorio</span><span className="mt-2 block max-w-md text-sm leading-6 text-[#68766f]">Explora una representación 3D del terreno y descubre cómo distintos escenarios pueden afectar el entorno.</span><span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#41654d]">Explorar simulador <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
          </button>
        </section>

        <footer id="confianza" className="flex flex-col gap-3 border-t border-[#17251f]/10 py-6 text-xs leading-5 text-[#718078] sm:flex-row sm:items-center sm:justify-between">
          <span className="font-semibold text-[#42564c]">Zaracay Resiliente · Río Pove, Santo Domingo, Ecuador</span>
          <span>Herramienta demostrativa. No reemplaza alertas oficiales ni decisiones de las autoridades.</span>
        </footer>
      </div>
    </main>
  );
}
