// The two short cues, synthesized in code. Off until the owner switches sound
// on: the audio context is only created from a user gesture, and this module
// never starts one by itself.

export function createAudio(isOn, Ctx) {
  let context = null;

  function ensure() {
    if (!isOn()) return null;
    if (!context) {
      const Impl = Ctx || (typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null);
      if (!Impl) return null;
      context = new Impl();
    }
    if (context.state === "suspended") context.resume();
    return context;
  }

  function tone(ctx, freq, length, gain, type, at) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    vol.gain.setValueAtTime(gain, at);
    vol.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(vol).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  function cue(kind) {
    const ctx = ensure();
    if (!ctx) return null;
    const at = ctx.currentTime;
    if (kind === "key") tone(ctx, 660, 0.07, 0.05, "square", at);
    if (kind === "print") {
      tone(ctx, 1180, 0.05, 0.035, "square", at);
      setTimeout(() => {
        const later = ensure();
        if (later) tone(later, 880, 0.06, 0.03, "square", later.currentTime);
      }, 70);
    }
    return undefined;
  }

  function close() {
    if (context) {
      try {
        context.close();
      } catch {
        // A closed context is already what this function leaves behind.
      }
      context = null;
    }
  }

  return { cue, close, get context() { return context; } };
}
