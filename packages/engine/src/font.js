/**
 * 3x5 bitmap font. Each glyph is 15 bits, row-major, top row first.
 * Lower-case input is drawn as upper case.
 */
const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ!.:-><'?/+%,";
const BITS =
  '111101101101111 010110010010111 111001111100111 111001111001111 101101111001001 ' +
  '111100111001111 111100111101111 111001010010010 111101111101111 111101111001111 ' +
  '010101111101101 110101110101110 011100100100011 110101101101110 111100110100111 ' +
  '111100110100100 011100101101011 101101111101101 111010010010111 001001001101010 ' +
  '101101110101101 100100100100111 101111111101101 110101101101101 010101101101010 ' +
  '110101110100100 010101101110011 110101110101101 011100010001110 111010010010010 ' +
  '101101101101111 101101101101010 101101111111101 101101010101101 101101010010010 ' +
  '111001010100111 010010010000010 000000000000010 000010000010000 000000111000000 ' +
  '100010001010100 001010100010001 010010000000000 111001010000010 001001010100100 ' +
  '000010111010000 101001010100101 000000000010100';

const GLYPHS = {};
BITS.split(' ').forEach((b, i) => (GLYPHS[CHARS[i]] = parseInt(b, 2)));

/** Width in pixels of `text` at `scale`. */
export const textWidth = (text, scale = 1) => Math.max(0, String(text).length * 4 - 1) * scale;

/**
 * Draw text. `align` is 'left' | 'center' | 'right'. Optional `shadow`
 * color draws a 1-unit drop shadow first.
 */
export function drawText(ctx, text, x, y, color = '#fff', scale = 1, align = 'left', shadow) {
  text = String(text).toUpperCase();
  if (align !== 'left') x -= textWidth(text, scale) / (align === 'center' ? 2 : 1);
  x = Math.round(x);
  y = Math.round(y);
  if (shadow) drawText(ctx, text, x + scale, y + scale, shadow, scale);
  ctx.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const g = GLYPHS[text[i]];
    if (!g) continue;
    for (let b = 0; b < 15; b++) {
      if (g & (1 << (14 - b))) {
        ctx.fillRect(x + i * 4 * scale + (b % 3) * scale, y + ((b / 3) | 0) * scale, scale, scale);
      }
    }
  }
}
