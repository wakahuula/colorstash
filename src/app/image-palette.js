// Color Stash: palette from an image, read on the device through a canvas.
// Images arrive by file picker, drop, paste or the phone's share sheet.

import { downsampleSize, dominantColors } from "./quantize.js";
import { addColors, importFile } from "./stash.js";
import { notify, renderStrip } from "./ui.js";

const COLOR_COUNT = 6;

const pickButton = document.getElementById("imagePickButton");
const fileInput = document.getElementById("imageFileInput");
const resultEl = document.getElementById("imageResult");
const thumbnail = document.getElementById("imageThumbnail");
const strip = document.getElementById("imageStrip");

let colors = [];
let onUse = () => {};

export function initImagePalette(handlers) {
  ({ onUse } = handlers);

  pickButton.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", () => {
    const [file] = fileInput.files;
    fileInput.value = ""; // so the same file can be picked again
    if (file) extractFrom(file);
  });
  document.getElementById("imageSaveButton").addEventListener("click", () => {
    addColors(colors.map((hex) => ({ hex, name: "" })));
  });
  document.getElementById("imageClearButton").addEventListener("click", () => {
    resultEl.hidden = true;
    pickButton.focus();
  });

  setupDrop();
  setupPaste();
  consumeSharedImage();
}

// The whole window takes files. Anywhere else, a near miss would make the browser
// leave the app and open the file.
function setupDrop() {
  const hasFiles = (event) => event.dataTransfer && event.dataTransfer.types.includes("Files");
  const root = document.documentElement;

  window.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    root.classList.add("is-dropping");
  });
  window.addEventListener("dragleave", (event) => {
    if (!event.relatedTarget) root.classList.remove("is-dropping");
  });
  window.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    root.classList.remove("is-dropping");
    const files = [...event.dataTransfer.files];
    const image = files.find((file) => file.type.startsWith("image/"));
    const json = files.find((file) => /json$/i.test(file.type) || /\.json$/i.test(file.name));
    if (image) extractFrom(image);
    else if (json) importFile(json);
    else notify("Only images and JSON files work", "error");
  });
}

function setupPaste() {
  document.addEventListener("paste", (event) => {
    if (event.target.closest?.("input")) return;
    const image = [...event.clipboardData.files].find((file) => file.type.startsWith("image/"));
    if (image) extractFrom(image);
  });
}

async function extractFrom(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    const { w, h } = downsampleSize(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(img, 0, 0, w, h);
    const found = dominantColors(context.getImageData(0, 0, w, h).data, COLOR_COUNT);
    if (!found.length) throw new Error("no opaque pixels");

    colors = found;
    URL.revokeObjectURL(thumbnail.src);
    thumbnail.src = url;
    renderStrip(strip, colors.map((hex) => ({ hex })), onUse);
    resultEl.hidden = false;
    resultEl.scrollIntoView({ block: "nearest" });
    notify(`Found ${colors.length} color${colors.length === 1 ? "" : "s"} in the image`, "success");
  } catch {
    URL.revokeObjectURL(url);
    notify("Couldn't read colors from that image", "error");
  }
}

// A shared image arrives as a POST that the service worker parks in a cache. It is
// deleted before use, so a reload does not extract it again.
async function consumeSharedImage() {
  if (!("caches" in window)) return;
  try {
    if (!(await caches.has("colorstash-share"))) return;
    const cache = await caches.open("colorstash-share");
    const parked = await cache.match("/__shared-image");
    if (!parked) return;
    await cache.delete("/__shared-image");
    extractFrom(await parked.blob());
  } catch {
    // Storage refused, so there is nothing to pick up.
  }
}
