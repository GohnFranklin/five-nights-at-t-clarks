# Five Nights At TClark's — Portable Edition 1.2.2

## Copy to a USB drive

Copy the complete `TClarksGame` folder to a USB flash drive or external hard drive. Keep the folder structure and all files together.

## Launch

Open the folder on a Windows computer and double-click `index.html`. Chrome and Edge are recommended. The game runs locally without internet, a server, Node.js, Python, an installer, or administrator access. Audio starts after you click New Game, Continue, or Settings. `start-game.bat` and `serve.ps1` are optional development helpers, not required to play.

## Export and import a save

1. On the main menu, click **Export Save** to download `tclarks-save.json`.
2. Keep the JSON file on the USB drive with the game or in another folder.
3. On the next computer, open `index.html`, click **Import Save**, and select the JSON file.
4. The game validates imported saves and rejects corrupted data without replacing the current save.

Browser storage may be cleared or unavailable for locally opened files. Export a save to carry progress between computers; the browser cannot silently write saves directly to a USB drive.

## Play

- Red office buttons control doors; white buttons control lights.
- A / D toggle doors, Q / E toggle lights, Space opens or closes cameras, and Left / Right arrows cycle camera feeds.
- Number shortcuts: **1** CAM 01 Amphitheater, **2** CAM 02A Tack's Class, **3** CAM 02B Big Gym, **4** CAM 03 Small Gym, **5** CAM 04 Library, **6** CAM 05 Dining, **7** CAM 06 Hallway.
- F toggles fullscreen. Reduce Jumpscare Flashing is in Settings.
- Bonomi starts hidden behind Small Gym equipment, gradually emerges, and disappears from camera feeds when his sprint begins. If the left door is shut when he reaches it, he bangs briefly and retreats; opening it while he waits triggers his attack.
- Jumpscares use `scream.mp3`; Kelly's `kellyvl.mp3` recording is never played. Wind and pipes audio are part of the randomized ambience.
- The camera map branches with CAM 01 at the top, 2A far left, 2B and 03 across the middle, 04 and 05 below, and 06 at the bottom.
- Press F2 to open the developer monitor. It provides a debug-only Custom Night, character and blackout controls, audio testing, and diagnostics. Debug tests do not alter saved unlock progression.
- After Night 5, the ending video plays before the two choices. Custom Night unlocks after Night 5.

## Portability notes

All scripts, images, video, and audio are inside this folder and use relative paths. `portable.js` is a classic-script bundle that embeds the recordings for offline browser launch. CAM 01 uses the supplied `amphnight.jpg`. The game does not bypass school restrictions; a managed computer may block USB storage or locally opened HTML.
