export function startLoop(callback) {
  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); 
    last = now;
    callback(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}