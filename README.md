# Planroom

A native Android app for opening DWG and DXF drawings on a phone. The viewer runs locally in Android WebView; drawings are selected from the system file picker and are not uploaded to a server.

## Run locally

Install Node.js 20 or newer, then run:

```sh
npm install
npm run dev
```

For browser preview, open the Vite URL on your phone. The Android wrapper uses the same frontend in an app-owned secure WebView origin.

## Build an installable APK

Install JDK 17, Android SDK Platform 35, Android SDK Build Tools 35.0.0, and Gradle 8.11.1. Set `JAVA_HOME` and `ANDROID_HOME`, then run:

```sh
npm install
npm run apk
```

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`. Install it on a phone with Android 8.0 or newer. For release distribution, create and protect a signing key, then configure a signed release build.

## Viewer controls

- Open DWG or DXF from Android's file picker.
- Pinch to zoom and drag to pan; use the bottom controls to zoom or fit the drawing.
- The info button shows the selected file's name and size.

The CAD renderer is `@flyfish-dev/cad-viewer`, distributed under AGPL-3.0-only. Keep its license and notices with redistributed builds; review the license before embedding it in a closed-source product.
