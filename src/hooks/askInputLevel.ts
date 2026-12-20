// Keep the iOS input open only during a repeat attempt. No recorder,
// destination, storage, network or transcript access. Keep only a peak flag.
export function watchInputLevel() {
  let closed = false;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let interval: number | undefined;
  let measured = false;
  let signal = false;
  const stop = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(interval);
    stream?.getTracks().forEach(track => track.stop());
    if (context) void context.close().catch(() => {});
  };
  try {
    const request = navigator.mediaDevices.getUserMedia({ audio: true });
    void request.then(input => {
      if (closed) {
        input.getTracks().forEach(track => track.stop());
        return;
      }
      stream = input;
      if (!context) return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(input).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      interval = window.setInterval(() => {
        if (closed || context?.state !== "running" || !input.active) return;
        analyser.getFloatTimeDomainData(samples);
        measured = true;
        if (samples.some(value => Math.abs(value) > 0.01)) signal = true;
        samples.fill(0);
      }, 80);
    }).catch(stop);
    context = new window.AudioContext();
    void context.resume().catch(() => {});
  } catch { stop(); }
  return {
    stop,
    message: () => signal ? "وصل صوت إلى الميكروفون، لكن المتصفح لم يحوّله إلى نص."
      : measured ? "لم تُرصد إشارة صوتية واضحة من الميكروفون." : "",
  };
}
