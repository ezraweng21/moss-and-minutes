export type MutablePoint3 = {
  x: number;
  y: number;
  z: number;
};

// Pip's authored rig is about 1.24 world units tall. A chest-height target
// centers the whole character instead of aiming through the top of the hat.
export const PIP_ORBIT_TARGET_HEIGHT = 0.62;

export function setPipOrbitAnchor(
  anchor: MutablePoint3,
  pipPosition: MutablePoint3,
) {
  anchor.x = pipPosition.x;
  anchor.y = pipPosition.y + PIP_ORBIT_TARGET_HEIGHT;
  anchor.z = pipPosition.z;
  return anchor;
}

export function lockOrbitRigToAnchor(
  cameraPosition: MutablePoint3,
  currentTarget: MutablePoint3,
  anchor: MutablePoint3,
  translateCamera = true,
) {
  if (translateCamera) {
    cameraPosition.x += anchor.x - currentTarget.x;
    cameraPosition.y += anchor.y - currentTarget.y;
    cameraPosition.z += anchor.z - currentTarget.z;
  }
  currentTarget.x = anchor.x;
  currentTarget.y = anchor.y;
  currentTarget.z = anchor.z;
}
