import { ui } from '../lib/ui'

// All type is static DOM; GSAP scrubs it, the render loop sets the ink colour.
export default function Overlay({ onReplay }) {
  return (
    <div className="overlay" ref={(el) => (ui.root = el)}>
      <header className="bar">
        <a className="mark" href="#top" onClick={(e) => { e.preventDefault(); onReplay() }}>FLIGHT</a>
        <div className="bar-right">
          <span className="cue" ref={(el) => (ui.cue = el)}>SCROLL <i /></span>
          <button className="replay" ref={(el) => (ui.replay = el)} onClick={onReplay} aria-label="Replay">
            REPLAY
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              <path d="M18.2 3.6v3.6h-3.6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </header>

      <section className="t t-hero" data-t="hero">
        <h1 className="display">FLIGHT</h1>
        <p className="kicker">A JOURNEY THROUGH MOTION.</p>
        <span className="rule" />
        <p className="small">One sheet of paper.<br />One endless journey.</p>
      </section>
      <div className="mouse" data-t="mouse"><span /></div>

      <section className="t t-center" data-t="fold">
        <h2 className="head">EVERY JOURNEY<br />BEGINS WITH A FOLD.</h2>
      </section>
      <ol className="steps" ref={(el) => (ui.steps = el)}>
        <li>Sheet</li><li>Corners</li><li>Nose</li><li>Crease</li><li>Wings</li>
      </ol>

      <section className="t t-left" data-t="takeoff">
        <h2 className="head">SOMETIMES,<br />ALL YOU NEED<br />IS A LITTLE PUSH.</h2>
      </section>
      <section className="t t-left" data-t="glide">
        <h2 className="head">NOT EVERY JOURNEY<br />NEEDS AN ENGINE.</h2>
      </section>
      <section className="t t-left" data-t="sunset">
        <h2 className="head">THE WORLD<br />LOOKS DIFFERENT<br />FROM ABOVE.</h2>
      </section>
      <section className="t t-center t-end" data-t="landing">
        <h2 className="head">EVERY JOURNEY FINDS ITS WAY HOME.</h2>
        <p className="kicker" data-t="end1">SOME THINGS ARE BETTER LEFT TO FLY.</p>
        <span className="rule" data-t="end2" />
        <p className="tiny" data-t="end3">FLIGHT — AN EXPERIMENT IN MOTION.</p>
        <p className="credit" data-t="end4">Designed &amp; built by Dheeru Yadav</p>
      </section>

      <footer className="foot">
        <span className="chapter"><b ref={(el) => (ui.count = el)}>01 / 06</b><em ref={(el) => (ui.chapter = el)}>Prologue</em></span>
        <span className="stats" ref={(el) => (ui.stats = el)} />
      </footer>
    </div>
  )
}
