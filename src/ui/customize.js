import {
  BALL_POWERS,
  getBallSprites,
  getTargetSprite,
  getBannerSprite,
  addBallSprite,
  setBallSpritePower,
  removeBallSprite,
  setTargetSprite,
  setBannerSprite,
  resetBallSprites,
  resetAllSprites,
  DEFAULT_SPRITES,
  fileToSpriteDataUrl,
  onSpritesChange,
} from "../games/assets.js";

export function initCustomizeUI({ onModalToggle } = {}) {
  const modal = document.getElementById("customize-modal");
  const openBtn = document.getElementById("btn-customize");
  const closeBtn = document.getElementById("btn-close-customize");
  const doneBtn = document.getElementById("btn-done-customize");

  const ballList = document.getElementById("ball-sprite-list");
  const ballFilesInput = document.getElementById("input-ball-files");
  const ballUrlInput = document.getElementById("input-ball-url");
  const addBallUrlBtn = document.getElementById("btn-add-ball-url");
  const resetBallsBtn = document.getElementById("btn-reset-balls");

  const targetPreview = document.getElementById("preview-target");
  const targetFileInput = document.getElementById("input-target-file");
  const targetUrlInput = document.getElementById("input-target-url");
  const setTargetUrlBtn = document.getElementById("btn-set-target-url");
  const resetTargetBtn = document.getElementById("btn-reset-target");

  const bannerPreview = document.getElementById("preview-banner");
  const bannerFileInput = document.getElementById("input-banner-file");
  const bannerUrlInput = document.getElementById("input-banner-url");
  const setBannerUrlBtn = document.getElementById("btn-set-banner-url");
  const resetBannerBtn = document.getElementById("btn-reset-banner");

  const resetAllBtn = document.getElementById("btn-reset-all");

  function render() {
    const balls = getBallSprites();
    ballList.innerHTML = "";
    balls.forEach((b, idx) => {
      const item = document.createElement("div");
      item.className = "sprite-item";

      const img = document.createElement("img");
      img.src = b.src;
      img.alt = b.name;
      img.title = b.name;

      const select = document.createElement("select");
      select.className = "sprite-power-select";
      select.title = "Ball special power";
      for (const p of Object.values(BALL_POWERS)) {
        const opt = document.createElement("option");
        opt.value = p.id;
        opt.textContent = p.label;
        opt.selected = b.power === p.id;
        select.appendChild(opt);
      }
      select.addEventListener("change", (e) => {
        setBallSpritePower(idx, e.target.value);
      });

      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "sprite-remove";
      rm.textContent = "×";
      rm.title = "Remove sprite";
      rm.disabled = balls.length <= 1;
      rm.addEventListener("click", () => removeBallSprite(idx));

      item.append(img, select, rm);
      ballList.appendChild(item);
    });

    targetPreview.src = getTargetSprite().src;
    bannerPreview.src = getBannerSprite().src;
  }

  function setOpen(open) {
    modal.hidden = !open;
    if (open) render();
    if (onModalToggle) onModalToggle(open);
  }

  openBtn.addEventListener("click", () => setOpen(true));
  closeBtn.addEventListener("click", () => setOpen(false));
  doneBtn.addEventListener("click", () => setOpen(false));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) setOpen(false);
  });

  ballFilesInput.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const dataUrl = await fileToSpriteDataUrl(file, 256);
      addBallSprite(dataUrl, file.name);
    }
    ballFilesInput.value = "";
  });

  addBallUrlBtn.addEventListener("click", () => {
    const url = ballUrlInput.value.trim();
    if (!url) return;
    addBallSprite(url, "Custom URL");
    ballUrlInput.value = "";
  });

  resetBallsBtn.addEventListener("click", () => resetBallSprites());

  targetFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToSpriteDataUrl(file, 256);
    setTargetSprite(dataUrl);
    targetFileInput.value = "";
  });

  setTargetUrlBtn.addEventListener("click", () => {
    const url = targetUrlInput.value.trim();
    if (!url) return;
    setTargetSprite(url);
    targetUrlInput.value = "";
  });

  resetTargetBtn.addEventListener("click", () => {
    setTargetSprite(DEFAULT_SPRITES.target);
  });

  bannerFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToSpriteDataUrl(file, 1024);
    setBannerSprite(dataUrl);
    bannerFileInput.value = "";
  });

  setBannerUrlBtn.addEventListener("click", () => {
    const url = bannerUrlInput.value.trim();
    if (!url) return;
    setBannerSprite(url);
    bannerUrlInput.value = "";
  });

  resetBannerBtn.addEventListener("click", () => {
    setBannerSprite(DEFAULT_SPRITES.banner);
  });

  resetAllBtn.addEventListener("click", () => resetAllSprites());

  onSpritesChange(render);
  render();

  return { setOpen };
}
