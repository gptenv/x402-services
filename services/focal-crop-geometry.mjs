import { z } from 'zod';

const pixels = z.number().int().min(1).max(100000);
const coordinate = z.number().min(0).max(100000);

export default {
  slug: "focal-crop-geometry",
  name: "Focal Crop Geometry",
  category: "Creative production",
  description: "Calculate the largest exact-aspect pixel crop while keeping a focal point as close to the crop center as image bounds allow.",
  schema: z.object({
    image_width: pixels, image_height: pixels, ratio_width: pixels, ratio_height: pixels,
    focal_x: coordinate, focal_y: coordinate,
  }).strict(),
  example: {"image_width":1200,"image_height":800,"ratio_width":1,"ratio_height":1,"focal_x":1000,"focal_y":300},
  expected: {"crop":{"x":400,"y":0,"width":800,"height":800},"focal_in_crop":{"x":600,"y":300}},
  run({ image_width, image_height, ratio_width, ratio_height, focal_x, focal_y }) {
    if (focal_x > image_width || focal_y > image_height) throw new Error('The focal point must be within the image.');
    let a = ratio_width;
    let b = ratio_height;
    while (b) [a, b] = [b, a % b];
    const unitWidth = ratio_width / a;
    const unitHeight = ratio_height / a;
    const scale = Math.min(Math.floor(image_width / unitWidth), Math.floor(image_height / unitHeight));
    if (!scale) return { crop: null, focal_in_crop: null };
    const width = unitWidth * scale;
    const height = unitHeight * scale;
    const x = Math.max(0, Math.min(image_width - width, Math.round(focal_x - width / 2)));
    const y = Math.max(0, Math.min(image_height - height, Math.round(focal_y - height / 2)));
    return { crop: { x, y, width, height }, focal_in_crop: { x: focal_x - x, y: focal_y - y } };
  },
};
