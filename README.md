# Flowers for Tara

<img src="https://alanunderwood.com/images/flowers-thumbnail.jpg" alt="Flowers Thumbnail Preview">

Overload your senses with an abundance of flowers. This app cycles through a set of images randomly. The default image set is flowers, but the app supports any set of images, of any size and image quality.

## Features

### Core Features
  * **Dynamic image loading** - Smart buffering reduces or eliminates load times, even on slower connections
  * **Unlimited images** - Supports any number of images in your collection
  * **Full navigation history** - Forward and reverse image navigation with complete session history
  * **Image actions** - Download images, copy to clipboard, or open in new tab
  * **Fully public domain** - All code and default images are free to use

### Automatic Modes
  * **Variable speed automatic mode** - 11 speed settings from 1 minute per image to "Ludicrous Speed"
  * **Music Sync mode** - Reactive visual display that changes images in response to music energy via microphone input
  * **Smart buffering** - Automatically adjusts buffer size based on playback speed

### User Interface
  * **Keyboard shortcuts** - Full keyboard control for all features
  * **Right-click context menu** - Quick access to actions (desktop)
  * **Hamburger menu** - Slide-out menu with all features accessible from one place
  * **Mobile-optimized** - Two-finger tap to access menu, responsive design
  * **Fullscreen mode** - Immersive viewing experience

### Technical Features
  * **WebP optimization** - Support for modern image formats with 70% file size reduction
  * **Directory listing cache** - 1-minute cache for faster API responses
  * **Toast notifications** - Non-intrusive user feedback
  * **Recovery logic** - Automatically pauses if images can't keep up with playback speed

## Benefits

  * Calming effect
  * Sensory overload
  * Stress reduction
  * Visual accompaniment for music
  * Dynamic backgrounds for video production

## Uses

  * Live video production and recording
  * Presentations and talks
  * Social media content creation
  * Dynamic backgrounds
  * Stage or set projections
  * Music visualization
  * Meditation and relaxation

# Installation Guide

### Requirements

  * Apache2 or equivalent
  * NodeJS (v18+)
  * PHP (v8)

### To install

Clone the repository into your web root directory (usually /var/www/html).

<code>git clone git@github.com:adunderwood/flowers.git</code>

### Install NodeJS API
<code>cd flowers/api
mv example.env .env
npm install</code>

### Test the API

<code>node flowers_API.js</code>

Navigate to http://localhost:9999 to make sure the API is working. You will need to have image in the ./images folder for the API to output.

### Install PM2 to run unattended
<code>sudo npm install pm2 --global
pm2 start flowers_API.js
pm2 save</code>

### Setup PM2 to start on reboot

Copy the output of this command into your terminal and run it.

<code>pm2 startup</code>

### Changing the name of the images or API directory

By default the name of the images directory is simply ./images. To change it, you'll need to modify two files: first update the .env file in ./api making sure that the directory name ends in a forward slash (/). Second update the ./scripts/main.js file variables IMAGES_URL with the images folder or the API_URL with the path to the API.

### Navigate to the directory

Open the directory URL with its trailing slash, such as <http://localhost/flowers/>.
For a dedicated subdomain, set the web server's document root to the Flowers
checkout and open the subdomain root. The web server must serve `api/index.php`
for requests to `api/`. PHP uses cURL to reach the Node API configured in
`api/.env`.

## Download Flower Images*

Download this .zip file, and extract it into ./images. You may need to move the file manually

<a href="https://alanunderwood.com/download/flower-images.zip">Bulk Download</a>

* all flower images are in the public domain.

## Image Optimization

For optimal performance, especially over the web, convert images to WebP format using the included Python script:

```bash
# Install Pillow if you don't have it
pip install Pillow

# Convert images (outputs to ./webp_output/ by default)
python convert_to_webp.py /path/to/images

# Replace original images
mv images images_backup
mv webp_output images
```

The WebP conversion typically reduces file sizes by ~70% while maintaining excellent visual quality.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| **N** / **→** / **Space** / **Enter** | Next image |
| **B** / **←** | Previous image (from history) |
| **A** | Open Automatic Mode menu |
| **H** | Open Help menu |
| **C** | Copy image to clipboard |
| **U** | Copy image URL to clipboard |
| **D** | Download current image |
| **T** | Open image in new tab |
| **F** | Toggle fullscreen |
| **Escape** | Stop automatic mode / Close menus |

## Mobile Controls

- **Two-finger tap** - Open hamburger menu
- **Long press** - Save image (browser default)
- **Swipe** - Navigate images (if enabled)

## Music Sync Feature

The Music Sync feature uses your device's microphone to detect musical energy and automatically advance images in response. It works best with:

- Music playing through speakers (not headphones)
- Mid-range frequencies (works well with most genres)
- Moderate volume levels

**Note:** This is a "music energy reactor" rather than a precise beat detector. It responds to overall musical dynamics and energy rather than individual beats.

## Configuration

### API Configuration (.env)
```
IMAGES_DIR="../images/"
API_PROTOCOL="http"
API_URL="localhost"
API_PORT="9999"
```

### Frontend Configuration (scripts/main.js)
```javascript
const API_URL = "./api/";
const IMAGES_URL = "./images/";
```

Both paths resolve relative to the page so they work at the site root or in a
subdirectory.

## Performance Notes

- **Local deployment**: All speeds including "Ludicrous Speed" work well
- **Web deployment**: Very high speeds may be limited by network bandwidth
- **Buffer sizes**: Automatically adjust from 15-80 images based on playback speed
- **Cache duration**: Directory listing cached for 60 seconds for optimal performance

## Contributing

This is an open source project. Contributions, bug reports, and feature requests are welcome!

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

All default flower images are in the public domain. 
