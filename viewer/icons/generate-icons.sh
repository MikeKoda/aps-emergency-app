#!/bin/bash
# Generate PWA icons from SVG using system tools.
# Requires: sips (macOS built-in) or ImageMagick (convert).
# For now, creates simple placeholder PNGs.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Create a simple red cross SVG
cat > _icon.svg << 'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="64" fill="#b71c1c"/>
  <text x="256" y="280" text-anchor="middle" font-family="Arial,sans-serif" font-size="200" font-weight="bold" fill="white">APS</text>
  <text x="256" y="380" text-anchor="middle" font-family="Arial,sans-serif" font-size="80" fill="rgba(255,255,255,0.7)">FHIR</text>
</svg>
SVG

# Create maskable version (with safe zone padding)
cat > _icon_maskable.svg << 'SVG'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#b71c1c"/>
  <text x="256" y="270" text-anchor="middle" font-family="Arial,sans-serif" font-size="160" font-weight="bold" fill="white">APS</text>
  <text x="256" y="350" text-anchor="middle" font-family="Arial,sans-serif" font-size="64" fill="rgba(255,255,255,0.7)">FHIR</text>
</svg>
SVG

if command -v rsvg-convert &> /dev/null; then
  rsvg-convert -w 192 -h 192 _icon.svg > icon-192.png
  rsvg-convert -w 512 -h 512 _icon.svg > icon-512.png
  rsvg-convert -w 192 -h 192 _icon_maskable.svg > icon-192-maskable.png
  rsvg-convert -w 512 -h 512 _icon_maskable.svg > icon-512-maskable.png
  echo "Icons generated with rsvg-convert."
elif command -v convert &> /dev/null; then
  convert -background none -size 192x192 _icon.svg icon-192.png
  convert -background none -size 512x512 _icon.svg icon-512.png
  convert -background none -size 192x192 _icon_maskable.svg icon-192-maskable.png
  convert -background none -size 512x512 _icon_maskable.svg icon-512-maskable.png
  echo "Icons generated with ImageMagick."
else
  echo "No SVG-to-PNG converter found. Install librsvg or ImageMagick."
  echo "Keeping SVG files. Use an online converter or replace with real PNGs."
  cp _icon.svg icon-192.png.svg
  cp _icon.svg icon-512.png.svg
fi

rm -f _icon.svg _icon_maskable.svg
