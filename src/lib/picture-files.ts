// Pictures made for a site are stored in several widths, so a phone never downloads the 4K file.
export const PICTURE_WIDTHS = [3840, 1920, 960] as const;
export const picturePath = (siteId: string, id: string, width: number) => `${siteId}/ai-${id}-${width}.webp`;

/** Every width of a made picture, from the address or path of its largest file. Anything else is returned alone. */
export function pictureFiles(file: string): string[] {
  const largest = `-${PICTURE_WIDTHS[0]}.webp`;
  return file.includes("/ai-") && file.endsWith(largest) ? PICTURE_WIDTHS.map((w) => `${file.slice(0, -largest.length)}-${w}.webp`) : [file];
}

/** A picture that failed is replaced by one that worked, so no page ships with a hole in it. */
export function swapFailedPictures(html: string, failed: string[], good: string[]) {
  if (!good.length) return html;
  return failed.reduce((out, id, i) => out.replaceAll(id, good[i % good.length]), html);
}
