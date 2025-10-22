// config
const BASE_URL = "https://alanunderwood.com";
const API_URL = "http://localhost:9999/";
const IMAGES_URL = "/flowers/images/";
// IMAGES_DIR="/home/user/example/images"  # Absolute path

// resize image quickly
var initial_buffer = 15;
var buffer = 3;
var delay = 5000;

// track current buffer level for dynamic loading
var currentBufferSize = 0;

// track the number of flowers the user has seen
var flowerCount = 1;
var historyCount = -1;
var totalCount = 1;

var firstUse = true;
var historySetting = true;

var automaticTimer;
var consecutiveFailedLoads = 0;
var maxConsecutiveFailures = 5;

// Screen aspect ratio detection
function getScreenOrientation() {
  var width = window.innerWidth;
  var height = window.innerHeight;

  if (width > height) {
    return "landscape";
  } else if (height > width) {
    return "portrait";
  } else {
    return "square";
  }
}

async function copyImageToClipboard(imageElement) {
  var page = document.getElementById("page");
  var flower = page.firstElementChild;

  var url = flower.style.backgroundImage.match(/url\(["']?([^"']*)["']?\)/)[1];

  var imageElement = document.createElement("img");
  imageElement.src = url;

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  // Set canvas dimensions to match the image
  canvas.width = imageElement.width;
  canvas.height = imageElement.height;

  // Draw the image onto the canvas
  ctx.drawImage(imageElement, 0, 0);

  // Get the canvas as a PNG blob
  const blob = await new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve(blob);
    }, "image/png");
  });

  // Create a ClipboardItem with the PNG blob
  const clipboardItem = new ClipboardItem({
    "image/png": blob,
  });

  // Write the ClipboardItem to the clipboard
  try {
    await navigator.clipboard.write([clipboardItem]);
    console.log("Image copied to clipboard!");
  } catch (error) {
    console.error("Failed to copy image to clipboard:", error);
  }
}

async function copyURLToClipboard() {
  var page = document.getElementById("page");
  var flower = page.firstElementChild;

  var url = flower.style.backgroundImage.match(/url\(["']?([^"']*)["']?\)/)[1];

  // Prepend base URL if it's a relative path
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    url = BASE_URL + url;
  }

  try {
    await navigator.clipboard.writeText(url);
    console.log("URL copied to clipboard!");
  } catch (error) {
    console.error("Failed to copy URL to clipboard:", error);
  }
}

function clearSpeedSelected() {
  // Clear all selected speed buttons (handles both old modal and new menu)
  var allSpeedButtons = document.querySelectorAll(
    'input[type="button"][id^="speed_"]'
  );
  allSpeedButtons.forEach(function (btn) {
    btn.classList.remove("selected");
  });
}

function startAutomaticTimer(speed, el) {
  // Check if this button is already selected (toggle off)
  if (el.classList.contains("selected")) {
    clearSpeedSelected();
    clearTimer();
    return;
  }

  // select button
  clearSpeedSelected();
  el.classList.add("selected");

  // Calculate needed buffer based on speed
  var neededBuffer = 0;
  if (speed >= 15000) {
    // Slow speeds (1-3): 15 images
    neededBuffer = 15;
  } else if (speed >= 5000) {
    // Medium-slow speeds (4-5): 25 images
    neededBuffer = 25;
  } else if (speed >= 1000) {
    // Medium-fast speeds (6-7): 40 images
    neededBuffer = 40;
  } else if (speed >= 250) {
    // Fast speeds (8-9): 60 images
    neededBuffer = 60;
  } else {
    // Ludicrous speeds (10-11): 80 images
    neededBuffer = 80;
  }

  // Get current page buffer size (count only loaded images)
  var page = document.getElementById("page");
  var allDivs = page.getElementsByTagName("div");
  var currentPageBuffer = 0;
  for (var i = 0; i < allDivs.length; i++) {
    if (allDivs[i].getAttribute("data-loaded") === "true") {
      currentPageBuffer++;
    }
  }

  // Only load MORE images if we need them (never reduce buffer)
  if (neededBuffer > currentPageBuffer) {
    var additionalNeeded = neededBuffer - currentPageBuffer;
    console.log(
      "Loading " + additionalNeeded + " additional images for automatic mode"
    );
    for (var i = 0; i < additionalNeeded; i++) {
      getNewImage();
    }

    // Wait for buffer to load before starting timer
    console.log("Waiting for buffer to load...");
    var bufferCheckInterval = setInterval(function () {
      var page = document.getElementById("page");
      var allDivs = page.getElementsByTagName("div");
      var loadedImages = 0;

      // Count only loaded images
      for (var i = 0; i < allDivs.length; i++) {
        if (allDivs[i].getAttribute("data-loaded") === "true") {
          loadedImages++;
        }
      }

      if (loadedImages >= neededBuffer) {
        console.log("Buffer ready! Starting automatic mode.");
        clearInterval(bufferCheckInterval);

        clearTimer();
        automaticTimer = setInterval(function () {
          nextFlower(true); // increment flower
        }, speed);
      }
    }, 250);
  } else {
    // Buffer already sufficient, start immediately
    clearTimer();
    automaticTimer = setInterval(function () {
      nextFlower(true); // increment flower
    }, speed);
  }

  // save user value for comparison
  userSpeed = speed;
}

function clearTimer() {
  clearInterval(automaticTimer);
}

// ============================================================================
// MUSIC SYNC FEATURE - Beat detection via microphone
// This entire section can be removed if the feature doesn't work out
// ============================================================================

var audioContext = null;
var analyser = null;
var microphone = null;
var beatDetectionInterval = null;
var lastBeatTime = 0;
var beatThreshold = 1.3; // Beat must be 25% louder than average
var beatCooldown = 333; // Minimum ms between beats (matches ludicrous speed)
var bassHistory = []; // Track recent bass levels for adaptive threshold
var historySize = 10; // Number of samples to track

function toggleMusicSync() {
  // Check if music sync is already running
  if (audioContext !== null) {
    // Stop music sync
    stopMusicSync();

    // Update button appearance
    var btn = document.getElementById("music_sync_start");
    if (btn) {
      btn.classList.remove("selected");
      btn.value = "Start Music Sync";
    }
  } else {
    // Start music sync
    startMusicSync();
  }
}

async function startMusicSync() {
  try {
    // Stop automatic mode if running
    stopAutomaticTimer();

    // Request microphone access
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

    // Set up Web Audio API
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    analyser = audioContext.createAnalyser();
    microphone = audioContext.createMediaStreamSource(stream);

    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.3;
    microphone.connect(analyser);

    console.log("Music sync started - listening for beats");

    // Update button appearance
    var btn = document.getElementById("music_sync_start");
    if (btn) {
      btn.classList.add("selected");
      btn.value = "Stop Music Sync";
    }

    // Start beat detection loop
    detectBeats();
  } catch (error) {
    console.error("Failed to access microphone:", error);
    alert(
      "Could not access microphone. Please grant permission to use music sync."
    );
  }
}

function detectBeats() {
  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  beatDetectionInterval = setInterval(() => {
    analyser.getByteFrequencyData(dataArray);

    // Check different frequency ranges
    // On laptop speakers, the "punch" is in the mids, not deep bass
    const lowStart = Math.floor(bufferLength * 0.05); // Skip very low (5%)
    const lowEnd = Math.floor(bufferLength * 0.35); // Mid-low range (35%)
    const midEnd = Math.floor(bufferLength * 0.6); // Mid range (60%)
    const highStart = Math.floor(bufferLength * 0.75); // High freq (75%+)

    let lowMid = 0;
    let mid = 0;
    let high = 0;

    // Low-mid frequencies (5-35% - where kick "punch" lives on laptop speakers)
    for (let i = lowStart; i < lowEnd; i++) {
      lowMid += dataArray[i];
    }
    lowMid = lowMid / (lowEnd - lowStart);

    // Mid frequencies (35-60%)
    for (let i = lowEnd; i < midEnd; i++) {
      mid += dataArray[i];
    }
    mid = mid / (midEnd - lowEnd);

    // High frequencies (75%+)
    for (let i = highStart; i < bufferLength; i++) {
      high += dataArray[i];
    }
    high = high / (bufferLength - highStart);

    // Use low-mid for detection (where the kick punch is on laptop speakers)
    const currentBass = lowMid;

    // Debug: log all ranges periodically
    if (Math.random() < 0.1) {
      // 10% of the time
      /* console.log(
        `LowMid: ${lowMid.toFixed(1)}, Mid: ${mid.toFixed(
          1
        )}, High: ${high.toFixed(1)}`
      ); */
    }

    // Track bass history for adaptive threshold
    bassHistory.push(currentBass);
    if (bassHistory.length > historySize) {
      bassHistory.shift();
    }

    // Calculate average bass level from history, but cap it
    // This prevents the threshold from rising too high during loud music
    let historicalAverage =
      bassHistory.reduce((a, b) => a + b, 0) / bassHistory.length;
    historicalAverage = Math.min(historicalAverage, 100); // Cap at 100

    const now = Date.now();

    // Detect beat: current bass must be significantly higher than recent average
    // AND enough time must have passed since last beat
    if (
      currentBass > historicalAverage * beatThreshold &&
      now - lastBeatTime > beatCooldown &&
      currentBass > 20
    ) {
      // Lowered threshold for deep bass
      const timeSinceLastBeat = lastBeatTime > 0 ? now - lastBeatTime : 0;
      lastBeatTime = now;
      /* console.log(
        `[${new Date().toLocaleTimeString()}.${
          now % 1000
        }] Beat! Current: ${currentBass.toFixed(
          1
        )}, Avg: ${historicalAverage.toFixed(1)}, Gap: ${timeSinceLastBeat}ms`
      ); */
      onBeatDetected();
    }
  }, 50); // Check every 50ms
}

function onBeatDetected() {
  //console.log("Beat detected!");
  nextFlower(true);
}

function stopMusicSync() {
  console.log("Music sync stopped");

  // Clean up audio resources
  if (beatDetectionInterval) {
    clearInterval(beatDetectionInterval);
    beatDetectionInterval = null;
  }

  if (microphone) {
    microphone.disconnect();
    microphone = null;
  }

  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  analyser = null;
  lastBeatTime = 0;
  bassHistory = []; // Clear history for next session

  // Update button appearance
  var btn = document.getElementById("music_sync_start");
  if (btn) {
    btn.classList.remove("selected");
    btn.value = "Start Music Sync";
  }
}

// ============================================================================
// END MUSIC SYNC FEATURE
// ============================================================================

function stopAutomaticTimer(userInitiated = false) {
  clearSpeedSelected();
  clearInterval(automaticTimer);
  consecutiveFailedLoads = 0; // Reset failure counter
}

var poll = setInterval(function () {
  var tmp = document.getElementById("page");
  var tmpLinks = tmp.getElementsByTagName("div");

  if (tmpLinks.length > buffer) {
    var wait_a_second = setTimeout(function () {
      console.log("GO!");

      var loading = document.getElementById("loading");
      if (loading) {
        loading.style.display = "none";
      }

      // if you waited for the initial load, update the count normally
      firstUse = false;

      clearInterval(poll);
    }, delay);
  }

  //console.log(tmpLinks.length)
}, 250);

function setHistory() {
  var e = window.event;

  historySetting = !historySetting;

  // Sync both checkboxes
  var historyCheckbox = document.getElementById("historySetting");
  var historyCheckboxMenu = document.getElementById("historySettingMenu");

  if (historyCheckbox) historyCheckbox.checked = historySetting;
  if (historyCheckboxMenu) historyCheckboxMenu.checked = historySetting;

  e.stopPropagation();
}

function fadeIn(el, time) {
  el.style.opacity = 0;

  var last = +new Date();
  var tick = function () {
    el.style.opacity = +el.style.opacity + (new Date() - last) / time;
    last = +new Date();

    if (+el.style.opacity < 1) {
      (window.requestAnimationFrame && requestAnimationFrame(tick)) ||
        setTimeout(tick, 16);
    }
  };

  tick();
}

function fadeOut(element, toValue = 0, duration = 200, z = 1) {
  // Store our element's current opacity (or default to 1 if null)
  const fromValue = parseFloat(element.style.opacity) || 1;

  // Mark the start time (in ms). We use this to calculate a ratio
  // over time that applied to our supplied duration argument
  const startTime = Date.now();

  // Determines time (ms) between each frame. Sometimes you may not
  // want a full 60 fps for performance reasons or aesthetic
  const framerate = 1000 / 60; // 60fps

  // Store reference to interval (number) so we can clear it later
  let interval = setInterval(
    () => {
      const currentTime = Date.now();

      // This creates a normalized number between now vs when we
      // started and how far into our desired duration it goes
      const timeDiff = (currentTime - startTime) / duration;

      // Interpolate our values using the ratio from above
      const value = fromValue - (fromValue - toValue) * timeDiff;

      // If our ratio is >= 1, then we're done.. so stop processing
      if (timeDiff >= 1) {
        clearInterval(interval);
        interval = 0;
      }

      // Apply visual. Style attributes are strings.
      element.style.opacity = value.toString();
    },
    framerate,
    adjustZ(element, duration, z)
  );
}

function adjustZ(element, duration, z = 1) {
  t = setTimeout(() => {
    element.style.zIndex = z;
  }, duration);
}

function loaded() {
  console.log("READY!");

  for (var i = 0; i < initial_buffer; i++) {
    getNewImage();
  }
  getNewImage();

  console.log("SET!");

  var tmp = document.getElementById("page");
  var tmpLinks = tmp.getElementsByTagName("div");

  page.style.visibility = "visible";

  // alert(tmpLinks.length)
  nextFlower();
}

function showHelp() {
  // Open hamburger menu and show help submenu
  var hamburgerMenu = document.getElementById("hamburgerMenu");
  if (!hamburgerMenu.classList.contains("active")) {
    hamburgerMenu.classList.add("active");
  }

  // close context menu
  var ctxMenu = document.getElementById("contextMenu");
  ctxMenu.style.display = "none";

  showHelpSubmenu();
}

function showAuto() {
  // Open hamburger menu and show automatic submenu
  var hamburgerMenu = document.getElementById("hamburgerMenu");
  if (!hamburgerMenu.classList.contains("active")) {
    hamburgerMenu.classList.add("active");
  }

  // close context menu
  var ctxMenu = document.getElementById("contextMenu");
  ctxMenu.style.display = "none";

  showAutoSubmenu();
}

function openFlower(action) {
  if (!action) {
    action = "save";
  }
  var page = document.getElementById("page");
  var flower = page.firstElementChild;

  var img = flower.style.backgroundImage.match(/url\(["']?([^"']*)["']?\)/)[1];

  // this is so dumb....
  const a = document.createElement("a");
  a.style.display = "none";
  a.href = img;

  if (action == "save" || action == "download") {
    a.download = img;
  } else if (action == "tab" || action == "open") {
    a.target = "_blank";
  }

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function nextFlower(key = false) {
  var page = document.getElementById("page");
  page_flowers = page.getElementsByTagName("div");

  var nextImage = page_flowers[1];
  var target = page_flowers[0];

  var e, w, posX, posY;

  if (!key) {
    // calculate mouse position
    e = window.event;
    w = window.screen.width;

    posX = e.clientX;
    posY = e.clientY;
  }

  if (posX > w * 0.2 || key) {
    // override on keystroke
    // 80% forward
    if (target) {
      // Check if image is loaded
      var isLoaded = target.getAttribute("data-loaded") === "true";

      if (!isLoaded) {
        // Image not loaded yet
        consecutiveFailedLoads++;
        console.log(
          "Image not loaded, moving to back of buffer. Consecutive failures: " +
            consecutiveFailedLoads
        );

        // If too many consecutive failures, pause automatic mode to let images catch up
        if (consecutiveFailedLoads >= maxConsecutiveFailures) {
          console.log(
            "Too many consecutive load failures - pausing automatic mode"
          );
          stopAutomaticTimer();
          consecutiveFailedLoads = 0;
          showToast(
            "Images are loading too slowly. Please try a slower speed or wait for images to load."
          );
          return false;
        }

        page.appendChild(target);
        // Load more images and skip this advance
        for (var i = 0; i < buffer; i++) {
          getNewImage();
        }
        return false;
      }

      // Reset failure counter on successful load
      consecutiveFailedLoads = 0;

      //target.remove();
      moveToHistory(target);
    } else {
      // repopulate
      for (var i = 0; i < buffer * 2; i++) {
        getNewImage();
      }
    }
  } else {
    // left 20% back
    getHistory();
  }

  //page_flowers[0] = target.parentNode.removeChild(target);

  // load a buffer full of new images
  for (var i = 0; i < buffer; i++) {
    getNewImage();
  }

  // Limit active buffer size to prevent performance issues
  var maxBufferSize = 80; // Maximum buffered images in DOM
  var pageImages = page.getElementsByClassName("flower-image");
  while (pageImages.length > maxBufferSize) {
    // Remove excess images from the end of the buffer
    pageImages[pageImages.length - 1].remove();
  }

  return false;
}

function moveToHistory(target) {
  if (historySetting) {
    // only if user has history setting turned on
    var hist = document.getElementById("history");
    hist.appendChild(target);

    // Limit history to prevent performance issues at high speeds
    var maxHistory = 50;
    var historyItems = hist.getElementsByClassName("flower-image");

    // Remove oldest items if history exceeds limit
    while (historyItems.length > maxHistory) {
      historyItems[0].remove();
      historyCount--;
    }
  } else {
    target.remove();
  }

  if (flowerCount + historyCount == 0) {
    flowerCount++;
  }
  historyCount--;
  totalCount++;

  //console.log("Flower Count: " + flowerCount)
  //console.log("History Count: " + historyCount)
  //console.log("Total Count: " + totalCount)
}

function getHistory(num) {
  var hist = document.getElementById("history");
  var page = document.getElementById("page");

  if (hist.childElementCount > 0) {
    //flowerCount--;
    historyCount++;
    totalCount++;
  }

  if (!num) {
    num = 1;
  }

  for (var i = 0; i < num; i++) {
    var el = hist.lastChild;
    var firstHistItem = page.firstChild;

    if (el) {
      // only if there is a history
      page.insertBefore(el, firstHistItem);
    }
  }

  //console.log("Flower Count: " + flowerCount)
  //console.log("History Count: " + historyCount)
  //console.log("Total Count: " + totalCount)
}

function fixPageSize() {
  var page = document.getElementById("page");
  page.style.height = window.innerHeight + 4 + "px";
  page.style.width = window.width + 2 + "px";
  page.style.paddingRight = "4px";

  page.style.position = "absolute";
  page.style.left = "-1px";

  window.scrollTo(0, 0);
}

function getNewImage() {
  const promise = new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();

    var loading = document.getElementById("loading");
    var page = document.getElementById("page");

    var rnd_qs = Math.floor(Math.random() * 10000);
    request.open("GET", API_URL + "?q=" + rnd_qs);
    //console.log('/flowers/api?q=' + rnd_qs)

    request.onload = () => {
      if (request.status === 200) {
        resolve(request.response); // we got data here, so resolve the Promise
      } else {
        reject(Error(request.statusText)); // status is not 200 OK, so reject
      }
    };

    request.onerror = () => {
      reject(Error("Error fetching data.")); // error occurred, reject the  Promise
    };

    request.send(); // send the request
  });

  // console.log('Asynchronous request made.');

  promise.then(
    (data) => {
      //console.log('Got data! Promise fulfilled.');
      //console.log(JSON.parse(data));

      var flower = document.getElementById("flower");
      var flowerData = JSON.parse(data);
      var flower_image = flowerData.flower;
      var flower_meta = flowerData.meta;

      // URL-encode the filename to handle special characters including emojis and apostrophes
      var pathParts = flower_image.split('/');
      var encodedParts = pathParts.map(function(part) {
        return encodeURIComponent(part);
      });
      var encodedFlowerImage = encodedParts.join('/');
      var imageUrl = IMAGES_URL + encodedFlowerImage;

      // add a new flower to the end of the loading div on click
      var div = document.createElement("div");

      // Sanitize the ID by replacing problematic characters
      var sanitizedId = flower_image
        .replace(/\.(jpg|jpeg|png|gif|webp)$/i, "")  // Remove any image extension
        .replace(/['\u2018\u2019]/g, "_")  // Replace straight and curly apostrophes
        .replace(/["\u201C\u201D]/g, "_")  // Replace straight and curly quotes
        .replace(/[^\w\-]/g, "_");  // Replace any other non-alphanumeric characters (including emojis)

      div.id = sanitizedId;
      div.className = "flower-image";
      div.style.backgroundColor = "#222";
      // Use event handler instead of onclick attribute to avoid escaping issues
      div.onclick = function() { return nextFlower(); };
      div.setAttribute("data-loaded", "false"); // mark as not loaded yet

      if (flower_image) {
        // Always append - insertBefore causes flicker with absolute positioning
        // TODO: Aspect ratio sorting needs to be done server-side or with a different approach
        page.appendChild(div);

        // Preload the actual image
        var img = new Image();
        img.onload = function () {
          // Use quotes when setting via .style property (won't get HTML-encoded)
          div.style.backgroundImage = 'url("' + imageUrl + '")';
          div.setAttribute("data-loaded", "true");
        };
        img.onerror = function () {
          console.error("Failed to load image: " + imageUrl);
          div.remove(); // remove the div if image fails to load
        };
        img.src = imageUrl;
      }
    },
    (error) => {
      console.log("Promise rejected.");
      console.log(error.message);
    }
  );
}

// events
fixPageSize();

window.onload = function () {
  fixPageSize();
  loaded();
};

window.onresize = function () {
  fixPageSize();
};

window.onorientationchange = function () {
  fixPageSize();
};

window.mobileCheck = function () {
  let check = false;
  (function (a) {
    if (
      /(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino/i.test(
        a
      ) ||
      /1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(
        a.substr(0, 4)
      )
    )
      check = true;
  })(navigator.userAgent || navigator.vendor || window.opera);
  return check;
};

window.mobileAndTabletCheck = function () {
  let check = false;
  (function (a) {
    if (
      /(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|re)\/|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino|android|ipad|playbook|silk/i.test(
        a
      ) ||
      /1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|oo|s\-)|ai(ko|rn)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|\-m|r |s )|avan|be(ck|ll|nq)|bi(lb|rd)|bl(ac|az)|br(e|v)w|bumb|bw\-(n|u)|c55\/|capi|ccwa|cdm\-|cell|chtm|cldc|cmd\-|co(mp|nd)|craw|da(it|ll|ng)|dbte|dc\-s|devi|dica|dmob|do(c|p)o|ds(12|\-d)|el(49|ai)|em(l2|ul)|er(ic|k0)|esl8|ez([4-7]0|os|wa|ze)|fetc|fly(\-|_)|g1 u|g560|gene|gf\-5|g\-mo|go(\.w|od)|gr(ad|un)|haie|hcit|hd\-(m|p|t)|hei\-|hi(pt|ta)|hp( i|ip)|hs\-c|ht(c(\-| |_|a|g|p|s|t)|tp)|hu(aw|tc)|i\-(20|go|ma)|i230|iac( |\-|\/)|ibro|idea|ig01|ikom|im1k|inno|ipaq|iris|ja(t|v)a|jbro|jemu|jigs|kddi|keji|kgt( |\/)|klon|kpt |kwc\-|kyo(c|k)|le(no|xi)|lg( g|\/(k|l|u)|50|54|\-[a-w])|libw|lynx|m1\-w|m3ga|m50\/|ma(te|ui|xo)|mc(01|21|ca)|m\-cr|me(rc|ri)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|do|t(\-| |o|v)|zz)|mt(50|p1|v )|mwbp|mywa|n10[0-2]|n20[2-3]|n30(0|2)|n50(0|2|5)|n7(0(0|1)|10)|ne((c|m)\-|on|tf|wf|wg|wt)|nok(6|i)|nzph|o2im|op(ti|wv)|oran|owg1|p800|pan(a|d|t)|pdxg|pg(13|\-([1-8]|c))|phil|pire|pl(ay|uc)|pn\-2|po(ck|rt|se)|prox|psio|pt\-g|qa\-a|qc(07|12|21|32|60|\-[2-7]|i\-)|qtek|r380|r600|raks|rim9|ro(ve|zo)|s55\/|sa(ge|ma|mm|ms|ny|va)|sc(01|h\-|oo|p\-)|sdk\/|se(c(\-|0|1)|47|mc|nd|ri)|sgh\-|shar|sie(\-|m)|sk\-0|sl(45|id)|sm(al|ar|b3|it|t5)|so(ft|ny)|sp(01|h\-|v\-|v )|sy(01|mb)|t2(18|50)|t6(00|10|18)|ta(gt|lk)|tcl\-|tdg\-|tel(i|m)|tim\-|t\-mo|to(pl|sh)|ts(70|m\-|m3|m5)|tx\-9|up(\.b|g1|si)|utst|v400|v750|veri|vi(rg|te)|vk(40|5[0-3]|\-v)|vm40|voda|vulc|vx(52|53|60|61|70|80|81|83|85|98)|w3c(\-| )|webc|whit|wi(g |nc|nw)|wmlb|wonu|x700|yas\-|your|zeto|zte\-/i.test(
        a.substr(0, 4)
      )
    )
      check = true;
  })(navigator.userAgent || navigator.vendor || window.opera);
  return check;
};

if (window.mobileAndTabletCheck()) {
  //delay = 500;
  //initial_buffer = 1;
  //buffer = 1;
  //showHelp();
}

document.onkeydown = function (e) {
  var ctxMenu = document.getElementById("contextMenu");
  ctxMenu.style.display = "none";

  if (
    e.key.toLowerCase() == "f" ||
    e.key.toLowerCase() == "n" ||
    e.code == "Enter" ||
    e.code == "Space" ||
    e.keyCode == "39"
  ) {
    closeHamburgerMenu();
    nextFlower(true); // send with keystroke indicator
  }

  if (e.key.toLowerCase() == "d") {
    closeHamburgerMenu();
    openFlower("download");
  }

  if (e.key.toLowerCase() == "t") {
    closeHamburgerMenu();
    openFlower("tab");
  }

  if (e.key.toLowerCase() == "h") {
    var hamburgerMenu = document.getElementById("hamburgerMenu");

    if (!hamburgerMenu.classList.contains("active")) {
      // Menu is closed, open it with help
      showHelp();
    } else {
      // Menu is open, close it
      closeHamburgerMenu();
    }
  }

  //e.key == "a" ||
  if (e.key.toLowerCase() == "b" || e.keyCode == "37") {
    // back arrow
    closeHamburgerMenu();
    getHistory();
  }

  if (e.key.toLowerCase() == "a") {
    var hamburgerMenu = document.getElementById("hamburgerMenu");

    if (!hamburgerMenu.classList.contains("active")) {
      // Menu is closed, open it with automatic
      showAuto();
    } else {
      // Menu is open, close it
      closeHamburgerMenu();
    }
  }

  if (e.key.toLowerCase() == "c") {
    closeHamburgerMenu();
    copyImageToClipboard();
  }

  if (e.key.toLowerCase() == "u") {
    closeHamburgerMenu();
    copyURLToClipboard();
  }

  if (e.key.toLowerCase() == "f") {
    closeHamburgerMenu();
    toggleFullscreen();
  }

  if (e.key === "Escape" || e.keyCode == 27) {
    // escape
    var ctxMenu = document.getElementById("contextMenu");
    ctxMenu.style.display = "none";

    var hamburgerMenu = document.getElementById("hamburgerMenu");

    // If menu is open, just close it (don't stop automatic mode)
    if (hamburgerMenu.classList.contains("active")) {
      closeHamburgerMenu();
    } else {
      // If menu is closed, stop automatic mode and music sync
      stopAutomaticTimer();
      stopMusicSync();
    }
  }
};

var pageBody = document.getElementById("page");
pageBody.addEventListener(
  "contextmenu",
  function (event) {
    event.preventDefault();
    var ctxMenu = document.getElementById("contextMenu");
    ctxMenu.style.display = "block";
    ctxMenu.style.left = event.pageX - 10 + "px";
    ctxMenu.style.top = event.pageY - 10 + "px";
  },
  false
);
pageBody.addEventListener(
  "click",
  function (event) {
    var ctxMenu = document.getElementById("contextMenu");
    ctxMenu.style.display = "";
    ctxMenu.style.left = "";
    ctxMenu.style.top = "";
  },
  false
);

// ============================================================================
// TOAST NOTIFICATIONS
// ============================================================================

function showToast(message, duration = 3000) {
  var toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.add("show");

  setTimeout(function () {
    toast.classList.remove("show");
  }, duration);
}

// ============================================================================
// FULLSCREEN - Toggle fullscreen mode
// ============================================================================

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    // Enter fullscreen
    document.documentElement.requestFullscreen().catch((err) => {
      console.error(`Error attempting to enable fullscreen: ${err.message}`);
    });
  } else {
    // Exit fullscreen
    document.exitFullscreen();
  }
}

function updateFullscreenMenuItem() {
  var menuItem = document.getElementById("fullscreenMenuItem");
  if (menuItem) {
    var link = menuItem.querySelector("a");
    if (document.fullscreenElement) {
      link.innerHTML = "Exit <u>F</u>ullscreen";
      menuItem.title = "Exit fullscreen mode";
    } else {
      link.innerHTML = "<u>F</u>ullscreen";
      menuItem.title = "Toggle fullscreen mode";
    }
  }
}

// Listen for fullscreen changes (user can also use browser keyboard shortcuts)
document.addEventListener("fullscreenchange", updateFullscreenMenuItem);

// ============================================================================
// HAMBURGER MENU - Mobile and Desktop menu access
// ============================================================================

// Toggle hamburger menu (for mobile tap and desktop click)
function toggleHamburgerMenu() {
  // Close context menu if open
  var ctxMenu = document.getElementById("contextMenu");
  ctxMenu.style.display = "none";

  var hamburgerMenu = document.getElementById("hamburgerMenu");
  hamburgerMenu.classList.toggle("active");

  // Reset to main menu when opening
  if (hamburgerMenu.classList.contains("active")) {
    showMainMenu();
  }
}

// Close hamburger menu
function closeHamburgerMenu() {
  var hamburgerMenu = document.getElementById("hamburgerMenu");
  hamburgerMenu.classList.remove("active");
}

// Show main menu
function showMainMenu() {
  var mainMenu = document.getElementById("mainMenu");
  var autoSubmenu = document.getElementById("autoSubmenu");
  var helpSubmenu = document.getElementById("helpSubmenu");

  mainMenu.classList.remove("slide-left");
  autoSubmenu.classList.remove("active");
  helpSubmenu.classList.remove("active");
}

// Show automatic submenu
function showAutoSubmenu() {
  var mainMenu = document.getElementById("mainMenu");
  var autoSubmenu = document.getElementById("autoSubmenu");
  var helpSubmenu = document.getElementById("helpSubmenu");

  mainMenu.classList.add("slide-left");
  autoSubmenu.classList.add("active");
  helpSubmenu.classList.remove("active");
}

// Show help submenu
function showHelpSubmenu() {
  // Update flower count
  if (!firstUse) {
    var fc = document.getElementById("flowerCount2");
    fc.innerHTML = flowerCount.toString();
  }

  var mainMenu = document.getElementById("mainMenu");
  var autoSubmenu = document.getElementById("autoSubmenu");
  var helpSubmenu = document.getElementById("helpSubmenu");

  mainMenu.classList.add("slide-left");
  helpSubmenu.classList.add("active");
  autoSubmenu.classList.remove("active");
}

// Mobile: Click on hamburger icon to toggle menu
var hamburgerIcon = document.querySelector(".hamburger-icon");
if (hamburgerIcon) {
  hamburgerIcon.addEventListener("click", function (event) {
    event.stopPropagation();
    toggleHamburgerMenu();
  });
}

// Close hamburger menu when clicking anywhere on the page
pageBody.addEventListener(
  "click",
  function (event) {
    var hamburgerMenu = document.getElementById("hamburgerMenu");
    var hamburgerDropdown = document.querySelector(".hamburger-dropdown");

    // If hamburger menu is open and click is outside menu, close it and don't advance flower
    if (
      hamburgerMenu.classList.contains("active") &&
      !hamburgerMenu.contains(event.target) &&
      !hamburgerDropdown.contains(event.target)
    ) {
      closeHamburgerMenu();
      event.stopPropagation();
      event.preventDefault();
      return false;
    }
  },
  true
);

// Two-finger tap to show hamburger menu on mobile
var twoFingerTapStart = null;
pageBody.addEventListener(
  "touchstart",
  function (event) {
    if (event.touches.length === 2) {
      twoFingerTapStart = Date.now();
      event.preventDefault(); // Prevent default pinch-zoom
    }
  },
  false
);
pageBody.addEventListener(
  "touchend",
  function (event) {
    if (twoFingerTapStart && event.changedTouches.length === 2) {
      var tapDuration = Date.now() - twoFingerTapStart;
      if (tapDuration < 300) {
        // Quick tap (under 300ms)
        event.preventDefault();
        toggleHamburgerMenu();
      }
      twoFingerTapStart = null;
    }
  },
  false
);

/*
let touchstartX = 0
let touchendX = 0
    
function checkDirection() {
  // back
  if (touchendX < touchstartX) {
    nextFlower();
  }

  // forward
  if (touchendX > touchstartX) {
    getHistory();
  }
}

document.addEventListener('touchstart', e => {
  touchstartX = e.changedTouches[0].screenX
})

document.addEventListener('touchend', e => {
  touchendX = e.changedTouches[0].screenX
  checkDirection()
})
*/
