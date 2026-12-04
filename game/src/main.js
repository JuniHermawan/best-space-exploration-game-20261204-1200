// Veilchart boot: fixed-timestep loop + deterministic screenshot presets.
// ?shot=1..4 freezes the game at a staged moment so a screenshot is a real
// render of the game's own code, taken in a headless browser.

import { Game } from './engine.js';
import { SYSTEMS } from './world.js';

const canvas = document.getElementById('game');
const game = new Game(canvas);

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

// --- screenshot presets: staged, frozen moments of real play ---
function applyShot(n) {
  game.launch();
  game.frozen = true;
  game.renderT = 12.5;
  if (n === 1) {
    // Just launched from Solace, autopilot set for Emberdeep.
    game.ship.x = 760; game.ship.y = 640; game.ship.vx = 120; game.ship.vy = -40;
    game.ship.angle = -0.5; game.ship.thrusting = true;
    game.target = 'ember';
    game.time = 48;
    game.ore = 5;
    game.say('Autopilot set: Emberdeep.');
    game.say('Ore +5 (hold 5).');
  } else if (n === 2) {
    // Threading the first asteroid belt, scooping ore, flare warning up.
    game.ship.x = 2050; game.ship.y = 1450; game.ship.vx = 180; game.ship.vy = 60;
    game.ship.angle = 0.3; game.ship.thrusting = true;
    game.target = 'vitreum';
    game.time = 49.5; // flare warning phase (period 55, warn at 49..55)
    game.fuel = 62; game.hull = 88; game.ore = 15;
    game.scanned.add('solace'); game.scanned.add('tiller'); game.scanned.add('brine');
    game.score = 310;
    game.oreNodes[1].taken = true; game.oreNodes[2].taken = true;
    game.say('Scanned Brine — Ocean world. Chart 30%.');
    game.say('Ore +5 (hold 15).');
    game.say('Warning: solar flare inbound.');
  } else if (n === 3) {
    // Landed on Emberdeep, Magma Heart recovered.
    game.ship.x = 3600; game.ship.y = 1500;
    game.phase = 'landed';
    game.landedAt = 'ember';
    game.time = 214;
    game.fuel = 100; game.hull = 76; game.ore = 20;
    game.relics.push('Magma Heart');
    game.scanned.add('solace'); game.scanned.add('tiller'); game.scanned.add('brine');
    game.scanned.add('gull'); game.scanned.add('ember');
    game.score = 685;
    game.say('Landed on Emberdeep. Rivers of magma.');
    game.say('★ RELIC RECOVERED: Magma Heart (1/5).');
  } else {
    // Victory: all five relics, chart 100%.
    game.ship.x = 700; game.ship.y = 1600;
    game.phase = 'win';
    game.time = 896;
    game.fuel = 41; game.hull = 63; game.ore = 35;
    game.relics.push('Magma Heart', 'The First Lens', 'Choir Key', 'Veil Chart', 'Dawn Ember');
    for (const s of SYSTEMS) game.scanned.add(s.id);
    game.score = 2840;
    game.say('★ RELIC RECOVERED: Dawn Ember (5/5).');
    game.say('★ EXPEDITION COMPLETE — all five relics, chart 100%.');
  }
  game.render();
}

if (shot) {
  applyShot(Number(shot) || 1);
} else {
  // Live play: fixed timestep, 60 Hz accumulator, render every frame.
  let last = performance.now();
  let acc = 0;
  const DT = 1000 / 60;
  function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= DT) { game.step(DT / 1000); acc -= DT; }
    game.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
