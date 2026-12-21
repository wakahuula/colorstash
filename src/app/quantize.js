// Color Stash: the pure half of image extraction. Pixels in, representative colors out.

import { relativeLuminance } from "./color.js";

// Downsample by total pixel count, not by longest edge. Scaling to a fixed
// longest edge collapsed anything wide and short. A 4000×300 banner became
// 120×9, i.e. 1080 pixels to pick six colors out of.
const TARGET_PIXELS = 16000;
const MIN_EDGE = 48;

export function downsampleSize(width, height) {
  const scale = Math.min(1, Math.sqrt(TARGET_PIXELS / (width * height)));
  return {
    w: Math.max(MIN_EDGE, Math.round(width * scale)),
    h: Math.max(MIN_EDGE, Math.round(height * scale)),
  };
}

// Median-cut quantization: repeatedly split the most-varied color box until we have `count` boxes.
export function medianCut(pixels, count) {
  let boxes = [pixels];

  while (boxes.length < count) {
    boxes.sort((a, b) => boxWeight(b) - boxWeight(a));
    const largest = boxes.shift();
    if (!largest || largest.length < 2) {
      if (largest) boxes.unshift(largest);
      break;
    }
    const channel = dominantChannel(largest);
    largest.sort((a, b) => a[channel] - b[channel]);
    const mid = Math.floor(largest.length / 2);
    boxes.push(largest.slice(0, mid), largest.slice(mid));
  }

  return boxes.map(averageColor);
}

function channelRange(box, channel) {
  let lo = 255;
  let hi = 0;
  for (const pixel of box) {
    if (pixel[channel] < lo) lo = pixel[channel];
    if (pixel[channel] > hi) hi = pixel[channel];
  }
  return hi - lo;
}

// Weight by population so large, flat regions get their own swatch.
function boxWeight(box) {
  return Math.max(channelRange(box, 0), channelRange(box, 1), channelRange(box, 2)) * box.length;
}

function dominantChannel(box) {
  let best = 0;
  let bestRange = -1;
  for (let channel = 0; channel < 3; channel++) {
    const range = channelRange(box, channel);
    if (range > bestRange) {
      bestRange = range;
      best = channel;
    }
  }
  return best;
}

function averageColor(box) {
  const sum = [0, 0, 0];
  for (const pixel of box) {
    sum[0] += pixel[0];
    sum[1] += pixel[1];
    sum[2] += pixel[2];
  }
  return sum.map((total) => Math.round(total / box.length));
}

// RGBA bytes from a canvas to at most `count` distinct hex colors, light to dark.
export function dominantColors(data, count) {
  const pixels = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 125) continue; // skip mostly-transparent pixels
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  if (!pixels.length) return [];

  const hexes = medianCut(pixels, count).map((rgb) =>
    rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase());
  return [...new Set(hexes)].sort((a, b) => relativeLuminance(b) - relativeLuminance(a));
}
