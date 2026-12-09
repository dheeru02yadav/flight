# FLIGHT — A Journey Through Motion

One sheet of paper, one endless journey. A scroll-driven, real-time 3D film about a paper airplane.

**Live:** https://dheeru02yadav.github.io/flight/

- **Real folding:** the sheet is cut into panels along every crease of a classic dart. Each fold turns its panels about a hinge that rides on the paper (`src/three/foldEngine.js`). Scroll back and it unfolds.
- **Flight physics:** a lightweight glider model with lift, drag, gravity, a hand push, wind zones (calm, side wind, rising air, sunset thermals) and a gentle pilot. It is simulated once and then scrubbed by scroll, so going backwards replays it exactly (`src/three/flightSim.js`). Live turbulence keeps it moving while you pause.
- **Paper deformation:** wings flex under load, the trailing edge flutters and the flat sheet breathes (`src/three/director.js`).
- Six environments in one connected world: studio, blue sky, peaks above a cloud sea, sunset ridges, a starry night, and a calm landing at dawn.
- **Stunts:** a barrel roll after the push and a full loop in the glide, both part of the recorded flight.
- **Lines of air:** wind-tunnel streamlines over the wings with tip vortices, wingtip trails drawn from the flight path, and long air currents that part around your cursor.
- **Play with it:** drag the plane to spin it, click to flip it, steer it with the cursor in flight, click for a gust.
- Letter-by-letter titles, chapter numerals, birds in V formation.
- React · Vite · Three.js · React Three Fiber · GSAP ScrollTrigger. Simpler rendering on phones.

```bash
npm install
npm run dev   # http://localhost:5187  (?p=0.6 locks the journey at a point)
```

Designed & built by Dheeru Yadav.
