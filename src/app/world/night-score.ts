// One gesture-gated instrument per play session. Each note owns its envelope,
// never starts a timer, and stops even if the player closes a dialogue mid-bar.
export function score() {
  let ctx: AudioContext | undefined;
  const notes = [196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.26, 783.99];
  function note(midi: number, after: number, tail = 1, weight = 0.052) {
    if (!ctx) return;
    const o = ctx.createOscillator(),
      a = ctx.createGain(),
      at = ctx.currentTime + after;
    o.frequency.value = notes[midi];
    o.type = "sine";
    a.gain.setValueAtTime(0.0001, at);
    a.gain.exponentialRampToValueAtTime(weight, at + 0.025);
    a.gain.exponentialRampToValueAtTime(0.0001, at + tail);
    o.connect(a).connect(ctx.destination);
    o.start(at);
    o.stop(at + tail + 0.05);
  }
  function cue(id: string) {
    if (!ctx) return;
    if (id === "will") {
      for (let i = 0; i < 3; i++) note(0, i * 0.18, 0.135, 0.09);
      return;
    }
    if (id.startsWith("tone.")) {
      note([9, 6, 3, 2][Number(id.slice(5)) % 4], 0);
      return;
    }
    const i = id.startsWith("call.") ? Number(id.slice(-1)) : -1;
    const tunes = [
      [5, 8, 8],
      [5, 6, 8, 5],
      [4, 5, 6, 8],
      [3, 6, 5, 8, 9],
      [5, 8, 9, 10, 9],
      [10, 9, 8, 6, 5, 3, 5],
    ];
    const tune =
      id === "home"
        ? [3, 5, 8, 9, 8, 6, 5, 3, 4, 5, 6, 8, 5, 3, 0]
        : i >= 0
          ? tunes[i]
          : id === "launch"
            ? [0, 3, 5, 8, 6, 5]
            : [5, 8];
    const step = id === "home" ? 0.46 : 0.27;
    tune.forEach((n, j) => {
      note(n, step * j, 1.9);
      if (!(j % 3)) note(Math.max(0, n - 5), step * j, 2.6, 0.036);
    });
  }
  return {
    cue,
    enable() {
      if (typeof AudioContext !== "function") return false;
      try {
        ctx ??= new AudioContext();
        void ctx.resume().catch(() => {});
        return true;
      } catch {
        return false;
      }
    },
    pause() {
      if (ctx) void ctx.suspend().catch(() => {});
    },
    close() {
      if (ctx) void ctx.close().catch(() => {});
      ctx = undefined;
    },
  };
}
