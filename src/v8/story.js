// v8 story layer: what happened on Mount Elgo, told through the radio (squelch + text), notes, trail-cam photos and
// cutscenes. Progression: glovebox (headlamp, scanner, station key from night 2) -> Elgo Ranger Station (thermal, trail
// cams, flare gun, mine gate key) -> Calder Mine adit (bolt cutters, motion sensors) -> fire-road gate -> Kettle Ridge
// repeater (the voice on the radio). Saved in localStorage 'elgo.v8'.
import * as THREE from 'three';
import { buildGadgetMesh } from './gadgets.js';
import { swPath, ease, lerpV } from './cine.js';
import { groundY } from '../terrain.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const KEY = 'elgo.v8';
export const NOTES = {
  logbook: { title: 'Elgo Ranger Station - Daily Log', author: 'Ranger E. Hale, Elgo District, Oct. 1986', text:
    'Oct 3. Third calf this week found opened up below Hale Spur. No tracks in the mud but ours. Hide taken off clean, like a coat.\n\nOct 9. Pete Ortiz says something called him from the timber by his wife\'s name. His wife is in Prineville.\n\nOct 14. Set the trail cameras on the spur. Got eleven frames of nothing and one frame I burned in the stove.\n\nOct 19. Marsh up in the tower swears dispatch keeps calling him after midnight. Kettle Base closes at ten. I checked the repeater log on the ridge myself: keyed at 02:14, every night, no operator.\n\nOct 22. Taking the mine gate key out to the Calder adit tomorrow. The old company men sealed No. 2 in 1931 and would not say why. If the gate is open when you read this, I went in.' },
  journal: { title: 'Calder Mining Co. - Shift Book, Adit No. 2', author: 'Foreman W. Calder, Nov. 1931', text:
    'Nov 2. Holed through into a natural cavern at 410 ft. Cold air coming up out of it. Men will not work the face after dark.\n\nNov 6. Haskell and Dunn heard their mothers calling from the cavern. Both mothers are dead. Dunn went down to look.\n\nNov 7. Found Dunn\'s clothes folded at the cavern lip. Haskell says Dunn came back up at midnight and asked for his own name.\n\nNov 9. Ordered the timbers pulled at 60 ft. Brought down the roof on whatever lives in there. God forgive me, Haskell was still inside, or something wearing him was.\n\nWhatever you do, do not answer anything that calls your name from below.' },
  repeater: { title: 'Kettle Ridge Repeater - Maintenance Card', author: 'USFS Radio Shop, card left in the cabinet', text:
    'KTL RIDGE RPTR  151.400 / 159.390\n\n09-12-86  Battery bank replaced.\n10-20-86  Logged keying 02:14 nightly, no CTCSS, audio is a man\'s voice reading old dispatch traffic. Voice ID by district: "sounds like Marsh."\n10-25-86  Lookout D. Marsh reported missing. Tower log ends mid-sentence.\n10-26-86  Repeater still keying 02:14. Audio: "Elgo, Kettle Base. You awake up there?"\n\nUnit decommissioned 11-01-86. DO NOT RE-ENERGIZE.\n\n(The breaker is on. Someone switched it back on.)' }
};
export class Story {
  constructor(o) { Object.assign(this, o); this.s = { seen: {}, items: {}, read: {}, night: 0, end: false }; try { Object.assign(this.s, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {} this.lastZone = null; this.scanLine = null; this.gloveIt = null; }
  save() { try { this.s.gadgets = this.gd.state(); if (this.areas && this.areas.state) this.s.areas = this.areas.state(); localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (e) {} }
  has(k) { return !!this.s.items[k]; }
  radio(text, who = 'base', dur) { this.G.radioSay(text, who === 'you' ? { speaker: 'YOU', player: true } : who === 'thought' ? { speaker: 'YOU', player: true, thought: true } : who === 'unknown' ? { speaker: '151.400 \u2014 UNKNOWN' } : who === 'real' ? { speaker: 'KETTLE BASE \u2014 NIGHT DESK' } : {}); }
  // ---- pickups placed by Areas (frame F, floor height fy above F.y) ----
  addPickups(A, F, fy, area, extra = {}) {
    const take = (k, msg, after) => () => { this.s.items[k] = true; this.audio.play('pickup', { vol: 0.7 }); this.G.toast(msg, 3.2); after && after(); this.save(); this.event('take_' + k); };
    const I = (id, lx, y, lz, label, msg, kind, after, avail) => { const it = A.item(id, F, lx, y, lz, label, take(id, msg, after), avail, buildGadgetMesh(kind)); if (this.s.items[id]) { A.items[id] = true; it.mesh.visible = false; } return it; };
    if (area === 'station') {
      I('thermal', 1.75, fy + 0.795, -2.2, 'Take the thermal monocular', 'Thermal monocular. Q / GEAR to select, X / ACT to look. Anything warm shows white.', 'thermal', () => this.gd.give('thermal'));
      I('trailcam', 2.95, fy + 0.795, -2.45, 'Take the trail cameras (3)', 'Three trail cameras. Set them facing the timber; they photograph anything warm.', 'trailcam', () => this.gd.give('trailcam', 3));
      I('flaregun', -3.75, fy + 0.36, 2.2, 'Take the flare gun + 4 shells', 'Flare gun, 4 parachute shells. Red light it will not walk into.', 'flaregun', () => this.gd.give('flaregun', 4));
      I('mineKey', -3.35, fy + 0.36, 2.25, 'Take the key tagged "CALDER GATE"', 'Mine gate key. The Calder adit is down the mine road, past the gate.', 'key');
      const n = I('logbook', 2.35, fy + 0.795, -2.3, 'Read the station log', '', 'note', () => this.G.showNote(NOTES.logbook));
      n.press = () => { this.s.read.logbook = true; this.G.showNote(NOTES.logbook); this.save(); this.event('read_logbook'); }; n.use = () => 'READ'; n.avail = () => true;
    }
    if (area === 'mine') { const P = extra.portal;
      I('cutters', 1.3, 0.44, P - 8.05, 'Take the bolt cutters', 'Bolt cutters. They will take the chain off the fire-road gate on the ridge road.', 'cutters');
      I('sensor', -1.0, 0.05, P - 9.5, 'Take the motion sensors (2)', 'Two motion sensors. They chirp when something moves within 25 m.', 'sensor', () => this.gd.give('sensor', 2));
      const n = I('journal', 0.95, 0.44, P - 7.9, 'Read the shift book', '', 'note'); n.press = () => { this.s.read.journal = true; this.G.showNote(NOTES.journal); this.save(); this.event('read_journal'); }; n.use = () => 'READ'; n.avail = () => true; }
    if (area === 'outpost') {
      const n = I('repeaterCard', 1.0, fy + 0.795, -1.3, 'Read the maintenance card', '', 'note'); n.press = () => { this.s.read.repeater = true; this.G.showNote(NOTES.repeater); this.save(); this.event('read_repeater'); }; n.use = () => 'READ'; n.avail = () => true;
      const [x, z] = A.W2(F, -1.6, -1.05); A.interact.push({ id: 'breaker', pos: V(x, F.y + fy + 1.2, z), r: 1.8, avail: () => !this.s.end, use: () => 'SWITCH', label: () => this.s.read.repeater ? 'Kill the repeater breaker' : 'Repeater cabinet (a breaker, switched ON)',
        press: () => this.finale() });
      if (this.s.end) A.repeaterOff = true; }
  }
  // the truck's glovebox (passenger door)
  glovebox(veh) { const self = this; return { id: 'glove', r: 1.6, get pos() { const [x, z] = veh.toWorldXZ(1.7, -0.6); return V(x, veh.y + 1.0, z); }, avail: () => !(self.has('headlamp') && self.has('scanner') && (self.has('stationKey') || self.G.night < 2)), use: () => 'OPEN',
    label: () => 'Glovebox', press: () => { const got = []; if (!self.has('headlamp')) { self.s.items.headlamp = true; self.gd.give('headlamp'); got.push('headlamp'); } if (!self.has('scanner')) { self.s.items.scanner = true; self.gd.give('scanner'); got.push('radio scanner'); }
      if (self.G.night >= 2 && !self.has('stationKey')) { self.s.items.stationKey = true; got.push('ranger station key'); } self.audio.play('drawer', { vol: 0.7 }); self.G.toast(got.length ? 'Glovebox: ' + got.join(', ') + '.' : 'Glovebox: registration, a tyre gauge, cold coffee receipts.', 3.2); self.save(); if (got.includes('ranger station key')) self.event('take_stationKey'); } }; }
  nightStart(n) { this.s.night = n; this.save(); const R = (t, txt, w) => setTimeout(() => { if (this.G.night === n && this.G.state === 'play') this.radio(txt, w); }, t * 1000);
    if (n === 1) R(40, 'Elgo, Base. Forgot to say: there is a headlamp and a scanner in the truck glovebox. Passenger side.');
    if (n === 2 && !this.has('stationKey')) { R(30, 'Elgo, Base. The district wants the old Elgo Ranger Station opened up again. Key is in your glovebox. It is down the main road, take the station drive off the second switchback.'); R(52, 'There is a thermal monocular in the station cache. Use it. Hale\'s trail cams caught something warm on the spur last week.'); }
    if (n === 3 && !this.has('cutters')) R(36, this.has('mineKey') ? 'Elgo, Base. You have the Calder gate key. The old adit is down the mine road. Do not go past the timbers.' : 'Elgo, Base. Hale left a key at the station tagged for the Calder mine gate. I want to know what he went out there for.');
    if (n >= 4 && !this.s.end) { R(40, this.has('cutters') ? 'Elgo, Base... the ridge repeater is keying up on its own again. The fire-road gate is chained. Cut it and get up there.' : 'Elgo... Base... repeater... ridge... (static)'); R(75, 'Elgo, Kettle Base. You awake up there?', 'unknown'); }
  }
  event(e) { const R = (t, txt, w) => setTimeout(() => this.radio(txt, w), t * 1000);
    if (e === 'take_stationKey') R(2, 'Station key. The old ranger station, then.', 'thought');
    if (e === 'unlock_ranger station') { R(1.5, 'Base, Elgo. I am in the ranger station.', 'you'); R(6, 'Copy. Grab the thermal and the cameras. And Elgo... the log on the desk. Read it.'); }
    if (e === 'read_logbook' && !this.s.seen.rl) { this.s.seen.rl = 1; R(1, 'Hale. Marsh. Both 1986. Who has been on the radio with me?', 'thought'); }
    if (e === 'thermal_on' && !this.s.seen.th) { this.s.seen.th = 1; this.G.toast('THERMAL: white is warm. The trees are cold. Watch the tree line.', 3.5); }
    if (e === 'take_mineKey') R(2, 'Base, Elgo. Found a key marked Calder gate.', 'you');
    if (e === 'gate_mine gate') R(1.5, 'The mine road. The chain is newer than the gate.', 'thought');
    if (e === 'read_journal' && !this.s.seen.rj) { this.s.seen.rj = 1; R(1.5, 'Elgo... Base... why are you in the mine?', 'unknown'); R(6, '...I never told Base I was in the mine.', 'thought'); }
    if (e === 'take_cutters') R(2, 'Bolt cutters. The fire-road gate on the ridge road.', 'thought');
    if (e === 'gate_fire-road gate') { R(1.5, 'Base, Elgo. Fire road is open. Heading up to the repeater.', 'you'); R(7, 'Copy, Elgo. ...Take your time. I will be waiting.', 'unknown'); }
    if (e === 'read_repeater' && !this.s.seen.rr) { this.s.seen.rr = 1; R(1, 'The breaker is on. Kill it.', 'thought'); }
    if (e === 'trailcam_photo' && !this.s.seen.tc) { this.s.seen.tc = 1; R(3, 'That is not an elk.', 'thought'); }
    this.save();
  }
  // first visits: cutscenes (always with the thing in them)
  update(dt, ctx) {
    const z = this.areas && this.areas.zoneAt(ctx.pos.x, ctx.pos.z); const id = z && z.id;
    if (id && id !== this.lastZone) { this.G.toast(z.name, 2.5); if (!this.s.seen['cut_' + id] && ctx.canCine()) { this.s.seen['cut_' + id] = 1; this.save(); this.cutFor(id, ctx); } }
    this.lastZone = id;
    this.scanLine = this.s.end ? 'dead air' : (this.G.clockHour >= 2 && this.G.clockHour < 3 ? '"Elgo, Kettle Base. You awake up there?"' : this.G.night >= 3 ? 'faint carrier, KTL RIDGE' : null);
    // the road crossing: driving at night after night 2, once per night
    if (ctx.driving && this.G.night >= 2 && this.s.crossed !== this.G.night && ctx.speed > 7 && ctx.onMain && ctx.night && ctx.canCine() && Math.random() < dt / 40) { this.s.crossed = this.G.night; this.save(); this.cutRoad(ctx); }
  }
  cutFor(id, ctx) { const A = this.areas, C = this.cine;
    if (id === 'station') { const F = A.station; const w = (lx, lz, dy = null) => { const [x, z] = A.W2(F, lx, lz); return V(x, dy === null ? groundY(x, z) : F.y + dy, z); };
      // it stands at the far corner of the station, half lit by the porch, then breaks for the timber
      const r0 = w(6.3, 2.6), E0 = w(-6, 16).add(V(0, 1.7, 0)), E1 = w(-1, 9).add(V(0, 1.6, 0)), back = w(12, -16);
      C.play({ dur: 8, cam: (t) => ({ p: lerpV(E0, E1, ease(t / 8)), look: lerpV(w(1, 0).add(V(0, 2, 0)), r0.clone().add(V(0, 1.4, 0)), ease(Math.min(1, t / 2.5))), fov: 50 - 16 * ease(Math.min(1, (t - 2) / 3)) }),
        sw: (t, dt, sw) => { if (t < 5.6) { sw.place(r0, Math.atan2(E1.x - r0.x, E1.z - r0.z)); sw.show(true); sw.speed = 0; sw.animate(dt, 'idle', { lit: 0.8 }); } else swPath(sw, r0, back, Math.min(1, (t - 5.6) / 1.6), 'gallop', 10, dt); },
        cues: [[0.1, () => this.audio.play('radioClick', { vol: 0.4 })], [2.6, () => this.G.sound && this.G.sound('stinger-1', null, 0.6)], [5.7, () => this.audio.play('scratch', { vol: 0.9 })], [6.8, () => this.radio('It was watching the door. Waiting for me to open it.', 'thought')]] }); }
    if (id === 'mine' && A.minePortal) { const P0 = A.minePortal.clone(), In = A.mineInner.clone(), F = A.mineF; const w = (lx, lz, dy) => { const [x, z] = A.W2(F, lx, lz); return V(x, groundY(x, z) + dy, z); };
      const out = P0.clone().sub(In).setY(0).normalize(), side = V(out.z, 0, -out.x); const at = (k, sd, dy) => { const q = P0.clone().addScaledVector(out, k).addScaledVector(side, sd); q.y = groundY(q.x, q.z, P0.y + 2) + dy; return q; };
      const E0 = at(6.5, 1.2, 1.75), E1 = at(4.2, 0.5, 1.6), look = P0.clone().add(V(0, 1.2, 0)), lip = P0.clone().addScaledVector(out, 1.2);
      C.play({ dur: 9, cam: (t) => ({ p: lerpV(E0, E1, ease(t / 9)), look, fov: 46 - 8 * ease(Math.min(1, (t - 3) / 3)) }),
        sw: (t, dt, sw) => { if (t < 2) { sw.hide(); return; } if (t < 5.5) swPath(sw, In, lip, (t - 2) / 3.5, 'crawl', 1.4, dt, P0.y); else if (t < 7) { sw.speed = 0; sw.animate(dt, 'idle', { lit: 1 }); } else swPath(sw, lip, In, (t - 7) / 2, 'crawl', 4, dt, P0.y); },
        cues: [[1.5, () => this.audio.play('scratch', { vol: 0.8 })], [3, () => this.G.sound && this.G.sound('stinger-2', null, 0.6)], [5.6, () => this.radio('Elgo... Base... come on down.', 'unknown')], [8.5, () => this.radio('Calder pulled the timbers in 1931. It dug back out.', 'thought')]] }); }
    if (id === 'outpost' && A.mastTop) { const F = A.outpost; const w = (lx, lz, dy = 0) => { const [x, z] = A.W2(F, lx, lz); return V(x, groundY(x, z) + dy, z); };
      const E = w(6, 10, 1.5), base = w(-4.6, 1.6), top = A.mastTop.clone();
      C.play({ dur: 7.5, cam: (t) => ({ p: E, look: lerpV(top, base.clone().add(V(0, 1, 0)), ease(Math.min(1, t / 2.2))), fov: 42 }),
        sw: (t, dt, sw) => { if (t < 2.2 || t > 5.9) { sw.hide(); return; } sw.place(base, Math.atan2(E.x - base.x, E.z - base.z)); sw.show(true); sw.speed = 0; sw.animate(dt, 'crawl', { lit: 1 }); },
        cues: [[2.3, (c) => c.strike(7)], [2.4, () => this.G.sound && this.G.sound('stinger-3', null, 0.7)], [4.8, (c) => c.strike(5)], [6.05, (c) => c.strike(6)], [6.6, () => this.radio('Elgo, Kettle Base. You awake up there?', 'unknown')]] }); }
  }
  cutRoad(ctx) { const v = ctx.veh; const C = this.cine; const f = V(-Math.sin(v.yaw), 0, -Math.cos(v.yaw)), r = V(Math.cos(v.yaw), 0, -Math.sin(v.yaw)); const ahead = V(v.x, v.y, v.z).addScaledVector(f, 22);
    const a = ahead.clone().addScaledVector(r, -9), b = ahead.clone().addScaledVector(r, 10); a.y = groundY(a.x, a.z); b.y = groundY(b.x, b.z); v.cineBrake = true; v.lights = true;
    C.play({ dur: 5.5, inCab: true, cam: (t) => ({ yaw: 0.12 * ease(Math.min(1, (t - 1) / 1.5)) - 0.2 * ease(Math.max(0, (t - 2.6) / 1.4)), pitch: -0.05, fov: 52 }),
      sw: (t, dt, sw) => { if (t < 1.0 || t > 3.4) { if (t > 3.4) sw.hide(); return; } swPath(sw, a, b, (t - 1) / 2.2, 'gallop', 13, dt); },
      cues: [[0.2, () => this.audio.play('slideRelease', { vol: 0.2 })], [1.1, () => this.G.sound && this.G.sound('stinger-1', null, 0.7)], [3.8, () => this.radio('Keep driving. Keep driving.', 'thought')]] }, () => { v.cineBrake = false; }); }
  finale() { if (this.s.end) return; if (!this.s.read.repeater) { this.G.toast('Read the maintenance card first.', 2); return; } this.s.end = true; this.save(); const A = this.areas; A.repeaterOff = true; this.audio.play('floodOff', { vol: 1 });
    const F = A.outpost; const ex = A.W2(F, 3, 9); const E = V(ex[0], groundY(ex[0], ex[1]) + 1.6, ex[1]); const top = A.mastTop.clone(); const rx = A.W2(F, -14, -16); const ridge = V(rx[0], groundY(rx[0], rx[1]), rx[1]);
    this.cine.play({ dur: 14, cam: (t) => ({ p: E, look: t < 4 ? lerpV(top, top.clone().add(V(0, -14, 0)), ease(t / 4)) : lerpV(top.clone().add(V(0, -14, 0)), ridge.clone().add(V(0, 1.4, 0)), ease((t - 4) / 2.5)), fov: t < 6 ? 45 : 45 - 15 * ease((t - 6) / 4) }),
      sw: (t, dt, sw) => { if (t < 5.5) { sw.hide(); return; } if (t < 11) { sw.place(ridge, Math.atan2(E.x - ridge.x, E.z - ridge.z)); sw.show(true); sw.speed = 0; sw.lookGoal = 0; sw.animate(dt, 'idle', { lit: 0.9 }); } else swPath(sw, ridge, ridge.clone().add(V(-8, 0, -8)), (t - 11) / 2.5, 'gallop', 10, dt); },
      cues: [[0.5, () => this.radio('Elgo, Kettle Base. You awake up th\u2014', 'unknown')], [1.6, () => this.audio.play('radioClick', { vol: 1 })], [5.6, (c) => c.strike(6)], [8.5, () => this.radio('Elgo Tower, Kettle Base night desk. Radio check. We have had no traffic from you in four days. Who have you been talking to?', 'real')],
        [12.5, () => this.radio('...Marsh? Marsh retired in 1986. He was never found.', 'real')]] }, () => { this.G.toast('The repeater is dead. Whatever used Marsh\'s voice has to come find you now.', 5); this.G.event && this.G.event('finale_done'); });
  }
}
