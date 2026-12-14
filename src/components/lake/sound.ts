// The generator is created by a user gesture and never changes system volume.
export function createLakeSound() {
  const ac = new AudioContext();
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  const noise = ac.createBuffer(1, ac.sampleRate * 9, ac.sampleRate),
    data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  for (let i = 0; i < 3; i++) {
    let src = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      amp = ac.createGain(),
      lfo = ac.createOscillator(),
      depth = ac.createGain();
    src.buffer = noise;
    src.loop = true;
    f.type = "bandpass";
    f.frequency.value = [270, 740, 3300][i];
    f.Q.value = 0.72;
    amp.gain.value = [0.29, 0.072, 0.026][i];
    depth.gain.value = amp.gain.value * 0.78;
    lfo.frequency.value = [0.115, 0.183, 0.316][i];
    lfo.connect(depth).connect(amp.gain);
    src.connect(f).connect(amp).connect(master);
    lfo.start();
    src.start(0, i * 1.07);
  }
  return {
    set(volume: number) {
      master.gain.setTargetAtTime(volume, ac.currentTime, 0.12);
    },
    start: () => ac.resume(),
    close: () => ac.close(),
  };
}
