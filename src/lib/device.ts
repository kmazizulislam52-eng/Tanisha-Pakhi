export interface BatteryInfo {
  supported: boolean;
  level?: number;
  charging?: boolean;
}

export interface LocationInfo {
  ok: boolean;
  latitude?: number;
  longitude?: number;
  label?: string;
  mapsUrl?: string;
  error?: string;
}

export interface TorchResult {
  ok: boolean;
  on: boolean;
  message: string;
}

let activeTorchStream: MediaStream | null = null;

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<{
    level: number;
    charging: boolean;
  }>;
}

export async function readBatteryStatus(): Promise<BatteryInfo> {
  try {
    const nav = navigator as NavigatorWithBattery;
    if (typeof nav.getBattery !== "function") {
      return { supported: false };
    }
    const battery = await nav.getBattery();
    return {
      supported: true,
      level: Math.round(battery.level * 100),
      charging: Boolean(battery.charging),
    };
  } catch {
    return { supported: false };
  }
}

export function requestCurrentLocation(): Promise<LocationInfo> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      resolve({
        ok: false,
        error: "Location is not supported by this browser.",
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5));
        const lon = Number(pos.coords.longitude.toFixed(5));
        resolve({
          ok: true,
          latitude: lat,
          longitude: lon,
          label: `${lat}, ${lon}`,
          mapsUrl: `https://www.google.com/maps?q=${lat},${lon}`,
        });
      },
      (err) => {
        resolve({
          ok: false,
          error:
            err.code === 1
              ? "Location permission was denied."
              : "Could not read GPS location right now.",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  });
}

export async function setMobileFlashlight(on: boolean): Promise<TorchResult> {
  if (!on) {
    if (activeTorchStream) {
      activeTorchStream.getTracks().forEach((t) => t.stop());
      activeTorchStream = null;
    }
    return { ok: true, on: false, message: "Flashlight turned off." };
  }

  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      return {
        ok: false,
        on: false,
        message: "This browser does not allow camera flashlight control.",
      };
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
    });
    const track = stream.getVideoTracks()[0];
    if (!track) {
      stream.getTracks().forEach((t) => t.stop());
      return { ok: false, on: false, message: "No rear camera found." };
    }

    const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
    if (!caps.torch) {
      stream.getTracks().forEach((t) => t.stop());
      return {
        ok: false,
        on: false,
        message:
          "Flashlight toggle isn't exposed by this device/browser (supported on Android Chrome).",
      };
    }

    await track.applyConstraints({
      advanced: [{ torch: true } as MediaTrackConstraintSet],
    });
    activeTorchStream = stream;
    vibrateSubtle();
    return { ok: true, on: true, message: "Flashlight is now ON." };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === "NotAllowedError"
        ? "Camera permission was denied for flashlight."
        : "Could not turn on flashlight on this device.";
    return { ok: false, on: false, message: msg };
  }
}

export function vibrateSubtle(pattern: number | number[] = 30) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported vibration
  }
}

export async function shareOrCopyText(
  title: string,
  text: string
): Promise<{ ok: boolean; method: "share" | "clipboard" | "none" }> {
  try {
    if (typeof navigator.share === "function") {
      await navigator.share({ title, text });
      return { ok: true, method: "share" };
    }
  } catch {
    // fall through to clipboard if cancelled or unsupported
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return { ok: true, method: "clipboard" };
    }
  } catch {
    // ignore
  }
  return { ok: false, method: "none" };
}
