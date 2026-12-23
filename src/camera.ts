export type Resolution = { width: number; height: number }

/** A camera failure with a message meant for the person at the screen. */
export class CameraError extends Error {}

export async function openCamera(deviceId: string, size: Resolution): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new CameraError('This browser cannot use the camera here. Open the page at http://localhost in Chrome.')
  }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
        width: { ideal: size.width },
        height: { ideal: size.height },
        frameRate: { ideal: 60 },
      },
    })
  } catch (error) {
    throw new CameraError(explain(error))
  }
}

function explain(error: unknown): string {
  switch (error instanceof DOMException ? error.name : '') {
    case 'NotAllowedError':
      return 'Camera access is blocked. Allow it from the camera icon in the address bar, and check System Settings\u00a0> Privacy & Security\u00a0> Camera. Then try again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera found. Connect one, then try again.'
    case 'NotReadableError':
      return 'The camera could not start. Close other apps that use it, then try again.'
    default:
      return `The camera could not start: ${error instanceof Error ? error.message : String(error)}`
  }
}

export async function listCameras(): Promise<MediaDeviceInfo[]> {
  return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
}
