/**
 * Subtle floating light motes & spores (CSS compositor-only) blending
 * Sky: Children of the Light warm starlight sparks with Stranger Things drifting embers.
 */
export function AtmosphereParticles() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Distant twilight sky wash + subtle crimson horizon */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(244,201,107,0.09),transparent_52%),radial-gradient(ellipse_at_50%_100%,rgba(220,50,60,0.11),transparent_50%)]" />

      {/* Gentle drifting starlight & ember motes */}
      <span className="vb-mote vb-mote-gold left-[12%] top-[78%]" />
      <span className="vb-mote vb-mote-gold left-[28%] top-[52%] [animation-delay:-3s]" />
      <span className="vb-mote vb-mote-ember left-[44%] top-[86%] [animation-delay:-5s]" />
      <span className="vb-mote vb-mote-gold left-[66%] top-[64%] [animation-delay:-1.5s]" />
      <span className="vb-mote vb-mote-ember left-[82%] top-[74%] [animation-delay:-4s]" />
      <span className="vb-mote vb-mote-gold left-[91%] top-[42%] [animation-delay:-2.2s]" />
      <span className="vb-mote vb-mote-ember left-[18%] top-[34%] [animation-delay:-6s]" />
      <span className="vb-mote vb-mote-gold left-[56%] top-[24%] [animation-delay:-7s]" />
    </div>
  );
}
