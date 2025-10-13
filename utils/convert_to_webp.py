#!/usr/bin/env python3
"""
Convert all images in a directory to WebP format.
Usage: python convert_to_webp.py [input_dir] [output_dir]
"""

import os
import sys
from pathlib import Path
from PIL import Image

# Quality setting (80 is a good balance of quality and file size)
WEBP_QUALITY = 80

# Supported input formats
SUPPORTED_FORMATS = {'.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.tif'}

def convert_to_webp(input_path, output_path, quality=WEBP_QUALITY):
    """Convert an image to WebP format."""
    try:
        with Image.open(input_path) as img:
            # Convert RGBA to RGB if necessary (WebP handles transparency)
            if img.mode in ('RGBA', 'LA'):
                # Keep transparency
                img.save(output_path, 'WEBP', quality=quality, method=6)
            else:
                # Convert to RGB for other modes
                if img.mode != 'RGB':
                    img = img.convert('RGB')
                img.save(output_path, 'WEBP', quality=quality, method=6)

        # Print file size comparison
        original_size = os.path.getsize(input_path)
        new_size = os.path.getsize(output_path)
        savings = ((original_size - new_size) / original_size) * 100

        print(f"✓ {input_path.name} -> {output_path.name}")
        print(f"  {original_size:,} bytes -> {new_size:,} bytes ({savings:.1f}% savings)")

        return True
    except Exception as e:
        print(f"✗ Error converting {input_path.name}: {e}")
        return False

def main():
    # Get input and output directories
    if len(sys.argv) > 1:
        input_dir = Path(sys.argv[1])
    else:
        input_dir = Path('.')

    if len(sys.argv) > 2:
        output_dir = Path(sys.argv[2])
    else:
        output_dir = input_dir / 'webp_output'

    # Create output directory if it doesn't exist
    output_dir.mkdir(parents=True, exist_ok=True)

    print(f"Converting images from: {input_dir}")
    print(f"Output directory: {output_dir}")
    print(f"WebP quality: {WEBP_QUALITY}")
    print("-" * 60)

    # Find all images
    image_files = []
    for ext in SUPPORTED_FORMATS:
        image_files.extend(input_dir.glob(f'*{ext}'))
        image_files.extend(input_dir.glob(f'*{ext.upper()}'))

    if not image_files:
        print(f"No images found in {input_dir}")
        return

    print(f"Found {len(image_files)} images to convert\n")

    # Convert each image
    success_count = 0
    for img_path in sorted(image_files):
        output_path = output_dir / f"{img_path.stem}.webp"
        if convert_to_webp(img_path, output_path):
            success_count += 1
        print()

    print("-" * 60)
    print(f"Conversion complete: {success_count}/{len(image_files)} images converted successfully")

if __name__ == '__main__':
    main()
