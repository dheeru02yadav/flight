import { ui } from '../lib/ui'

// "LINE ONE\nLINE TWO" -> masked lines of single characters (GSAP animates .c)
function Split({ text, className = 'head', as: Tag = 'h2' }) {
  return (
    <Tag className={className} aria-label={text.replace(/\n/g, ' ')}>
      {text.split('\n').map((line, i) => (
        <span className="ln" key={i} aria-hidden="true">
          {[...line].map((ch, j) => (
            <span className="c" key={j}>{ch === ' ' ? ' ' : ch}</span>
          ))}
        </span>
      ))}
    </Tag>
  )
}

function Chapter({ id, num, title, cap, side = 'left' }) {
  return (
    <section className={`t t-${side}`} data-t={id}>
      <span className="num" aria-hidden="true">{num}</span>
      <Split text={title} />
      <p className="cap">{cap}</p>
    </section>
  )
}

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
        <Split text="FLIGHT" className="display" as="h1" />
        <p className="kicker">A JOURNEY THROUGH MOTION.</p>
        <span className="rule" />
        <p className="small">One sheet of paper.<br />One endless journey.</p>
        <p className="hint">Drag to turn it · click to flip it</p>
      </section>
      <div className="mouse" data-t="mouse"><span /></div>

      <section className="t t-center" data-t="fold">
        <Split text={'EVERY JOURNEY\nBEGINS WITH A FOLD.'} />
        <p className="cap" data-t="foldcap">One sheet. Five folds. No glue, no cuts.</p>
      </section>
      <ol className="steps" ref={(el) => (ui.steps = el)}>
        <li>Sheet</li><li>Corners</li><li>Nose</li><li>Crease</li><li>Wings</li>
      </ol>

      <Chapter id="takeoff" num="03" title={'SOMETIMES,\nALL YOU NEED\nIS A LITTLE PUSH.'}
        cap="The push lasts less than a second. Everything after is lift, drag and patience. Move your cursor to steer, click for a gust." />
      <Chapter id="glide" num="04" title={'NOT EVERY JOURNEY\nNEEDS AN ENGINE.'}
        cap="For every metre it sinks, a paper dart travels five forward. Rising air over the peaks pays it back." />
      <Chapter id="sunset" num="05" title={'THE WORLD\nLOOKS DIFFERENT\nFROM ABOVE.'}
        cap="Warm air lifts off the ridges at sunset. The paper rides it without a sound." />
      <Chapter id="night" num="06" title={'EVEN IN THE DARK,\nIT KNOWS\nTHE WAY.'}
        cap="No engine. No map. Only air, and the shape of a fold." />

      <section className="t t-center t-end" data-t="landing">
        <Split text="EVERY JOURNEY FINDS ITS WAY HOME." />
        <p className="kicker" data-t="end1">SOME THINGS ARE BETTER LEFT TO FLY.</p>
        <span className="rule" data-t="end2" />
        <p className="tiny" data-t="end3">FLIGHT — AN EXPERIMENT IN MOTION.</p>
        <p className="credit" data-t="end4">Designed &amp; built by Dheeru Yadav</p>
      </section>

      <div className="progress" aria-hidden="true"><i ref={(el) => (ui.bar = el)} /></div>
      <footer className="foot">
        <span className="chapter"><b ref={(el) => (ui.count = el)}>01 / 07</b><em ref={(el) => (ui.chapter = el)}>Prologue</em></span>
        <span className="stats" ref={(el) => (ui.stats = el)} />
      </footer>
      <div className="cursor" ref={(el) => (ui.cursor = el)} aria-hidden="true">
        <span className="ring" /><span className="dot" /><em ref={(el) => (ui.cursorLabel = el)}>DRAG · CLICK</em>
      </div>
    </div>
  )
}
