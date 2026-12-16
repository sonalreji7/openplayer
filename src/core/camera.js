export async function startCamera(video) {
  const isCompactDevice =
    Math.min(window.innerWidth, window.innerHeight) <= 768 ||
    window.matchMedia?.("(pointer: coarse)")?.matches;

  const constraints = isCompactDevice
    ? {
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
        },
      }
    : {
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  video.srcObject = stream;
  await video.play();
}
