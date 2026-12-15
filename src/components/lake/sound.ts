type Mix = {
  time: number;
  season: number;
  weather: number;
  volume: number;
  melody: boolean;
};
export type LakeCue =
  "cast" | "splash" | "catch" | "tap" | "thunder" | "voyage";
const melody = [0, 7, 14, 12, 9, 7, 4, 2, 0, 4, 9, 7, 2, 4, 0, -5];

// Created only inside the sound button gesture. The three buses keep short
// interaction sounds independent of the slow weather and music fades.
export function createLakeSound(initial: Mix) {
  const ac = new AudioContext();
  function gain(value: number) {
    const node = ac.createGain();
    node.gain.value = value;
    return node;
  }
  const master = gain(0),
    shore = gain(1),
    score = gain(0),
    effects = gain(1);
  master.connect(ac.destination);
  for (const bus of [shore, score, effects]) bus.connect(master);
  const noise = ac.createBuffer(2, ac.sampleRate * 3, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = noise.getChannelData(ch);
    for (let j = 0; j < data.length; j++) data[j] = Math.random() * 2 - 1;
  }
  function water(hz: number, rate: number, offset: number) {
    const src = ac.createBufferSource(),
      filter = ac.createBiquadFilter();
    const wave = ac.createOscillator(),
      depth = gain(0.52),
      pulse = gain(1),
      level = gain(0);
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = 1 + offset * 0.018;
    filter.type = "bandpass";
    filter.frequency.value = hz;
    filter.Q.value = 0.85;
    wave.frequency.value = rate;
    wave.connect(depth).connect(pulse.gain);
    src.connect(filter).connect(pulse).connect(level).connect(shore);
    src.start(0, offset);
    wave.start();
    return level;
  }
  const swell = water(265, 0.115, 0),
    foam = water(810, 0.19, 0.83),
    rain = water(3650, 0.057, 1.62),
    wind = water(140, 0.08, 2.14);
  let mix = initial,
    enabled = false,
    visible = true,
    disposed = false;
  let timer: number | undefined, pause: number | undefined;
  let beat = 0,
    nextNote = 0,
    nextNature = 0,
    nextDrop = 0;
  const fade = (node: GainNode, value: number, rate = 0.22) => {
    node.gain.cancelScheduledValues(ac.currentTime);
    node.gain.setTargetAtTime(value, ac.currentTime, rate);
  };
  function update(next: Mix) {
    if (next.melody && !mix.melody) nextNote = ac.currentTime;
    mix = next;
    const snow = next.weather === 2,
      storm = next.weather === 3;
    const wet = next.weather === 1 || storm;
    fade(swell, snow ? 0.115 : wet ? 0.165 : 0.235);
    fade(foam, snow ? 0.01 : wet ? 0.055 : next.season === 3 ? 0.028 : 0.046);
    fade(rain, storm ? 0.064 : wet ? 0.043 : snow ? 0.001 : 0.005);
    fade(wind, storm ? 0.18 : snow ? 0.146 : next.season === 2 ? 0.058 : 0.032);
    fade(score, next.melody ? (visible ? 1 : 0.56) : 0, 0.1);
    fade(master, enabled ? next.volume : 0, 0.045);
  }

  function tone(
    bus: GainNode,
    hz: number,
    level: number,
    length: number,
    pan: number,
    delay = 0,
    end = hz,
  ) {
    const start = ac.currentTime + delay,
      a = gain(0),
      osc = ac.createOscillator(),
      position = ac.createStereoPanner();
    position.pan.value = pan;
    osc.frequency.setValueAtTime(hz, start);
    if (end !== hz)
      osc.frequency.exponentialRampToValueAtTime(end, start + length * 0.75);
    a.gain.setValueAtTime(0, start);
    a.gain.linearRampToValueAtTime(
      level,
      start + Math.min(0.018, length * 0.12),
    );
    a.gain.exponentialRampToValueAtTime(0.00001, start + length);
    osc.connect(a).connect(position).connect(bus);
    osc.start(start);
    osc.stop(start + length + 0.02);
  }
  function burst(hz: number, level: number, length: number, delay = 0) {
    const at = ac.currentTime + delay,
      src = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      a = gain(0);
    src.buffer = noise;
    f.type = "bandpass";
    f.frequency.value = hz;
    f.Q.value = 0.8;
    a.gain.setValueAtTime(0, at);
    a.gain.linearRampToValueAtTime(level, at + length * 0.12);
    a.gain.exponentialRampToValueAtTime(0.00001, at + length);
    src.connect(f).connect(a).connect(effects);
    src.start(at);
    src.stop(at + length);
  }
  function cue(event: LakeCue, pan = 0) {
    if (
      !enabled ||
      disposed ||
      document.hidden ||
      ac.state !== "running" ||
      !mix.volume
    )
      return;
    if (event === "thunder") {
      if (mix.weather === 3) burst(86, 0.32, 2.7, 0.52);
    } else if (event === "tap") {
      tone(effects, 425, 0.072, 0.29, pan, 0, 790);
      tone(effects, 840, 0.024, 0.16, pan, 0.07, 1020);
    } else if (event === "cast") {
      burst(980, 0.07, 0.26);
    } else if (event === "splash") {
      burst(1900, 0.125, 0.44);
      tone(effects, 310, 0.066, 0.22, -0.22, 0.04, 620);
    } else if (event === "catch") {
      tone(effects, 660, 0.047, 0.52, -0.08);
      tone(effects, 988, 0.038, 0.81, 0.08, 0.11);
    } else if (event === "voyage") {
      tone(effects, 330, 0.068, 0.55, 0);
      tone(effects, 493.88, 0.05, 0.52, 0.1, 0.07);
    }
  }
  function tick() {
    if (!enabled || ac.state !== "running" || document.hidden || !mix.volume)
      return;
    const t = ac.currentTime;
    if (mix.melody && t >= nextNote) {
      const key = mix.time === 3 ? 196 : 220;
      const hz = key * 2 ** (melody[beat % melody.length] / 12);
      const pan = Math.sin(beat * 2.1) * 0.28;
      tone(score, hz, 0.067, 2, pan, 0.06);
      tone(score, hz * 2, 0.016, 1.1, pan, 0.06);
      tone(score, hz, 0.012, 1.6, -pan, 0.39);
      if (beat % 4 === 0) tone(score, key / 2, 0.053, 3.5, 0, 0.06);
      nextNote = t + [1.1, 0.82, 1.36, 2.26][beat++ % 4];
    }
    if (!visible) return;
    if ((mix.weather === 1 || mix.weather === 3) && t >= nextDrop) {
      const pitch = 530 + Math.random() * 640;
      tone(
        shore,
        pitch,
        0.008,
        0.13,
        Math.random() * 1.5 - 0.75,
        0,
        pitch * 1.28,
      );
      nextDrop = t + 0.15 + Math.random() * 0.48;
    }
    if (!mix.weather && mix.season !== 3 && t >= nextNature) {
      const night = mix.time >= 2,
        pan = Math.random() * 1.2 - 0.6;
      const hz = (night ? 3200 : 1640) + Math.random() * 280;
      for (let i = 0; i < (night ? 4 : 2); i++)
        tone(
          shore,
          hz,
          night ? 0.006 : 0.011,
          night ? 0.07 : 0.24,
          pan,
          i * (night ? 0.15 : 0.28),
          hz * (night ? 1.035 : i ? 0.94 : 1.34),
        );
      nextNature = t + 6 + Math.random() * 11;
    }
  }
  function quiet(reading: boolean) {
    visible = !reading;
    fade(shore, reading ? 0.5 : 1);
    fade(score, mix.melody ? (reading ? 0.56 : 1) : 0);
  }
  async function start() {
    clearTimeout(pause);
    enabled = true;
    await ac.resume();
    if (!enabled || disposed) return;
    fade(master, mix.volume, 0.08);
    if (timer === undefined) {
      nextNature = ac.currentTime + 2;
      tick();
      timer = window.setInterval(tick, 150);
    }
  }
  function stop(close = false) {
    enabled = false;
    clearInterval(timer);
    timer = undefined;
    clearTimeout(pause);
    fade(master, 0, 0.025);
    disposed = close;
    // Give the release envelope time to settle before stopping the clock.
    const finish = () =>
      void (close ? ac.close() : ac.suspend()).catch(() => {});
    if (document.hidden || ac.state !== "running") finish();
    else pause = window.setTimeout(finish, 190);
  }
  update(initial);
  return { update, cue, start, quiet, stop };
}
