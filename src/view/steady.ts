import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import type { TimelineView } from 'race-manager-3d-engine';
import type { CameraSpot } from 'race-manager-3d-engine/director';
import type { CameraRig } from 'race-manager-3d-engine/render';

// The engine's cameras glide after their car by a share of the gap each
// picture. How far they trail then depends on how long that picture took: at
// 300 km/h one late picture moves a chase camera 0.7 m against its car, and
// the car seems to jump. The race and the camera read the same clock; only the
// camera's steps differed. Here the camera always moves in steps of one
// length, and the picture shows it between the last two.
type Pose = { position: Vector3; turn: Quaternion; fov: number };
const pose = (): Pose => ({ position: new Vector3(), turn: new Quaternion(), fov: 50 });

/** Race seconds in one camera step at 1x. */
export const CAMERA_STEP = 1 / 120;
/** At most this many steps for one picture, at any playback speed. */
const MOST = 8;
/** A camera that moved this far (m) in one step was cut, not moved. */
const JUMP = 10;

export class SteadyCamera {
  private readonly from = pose();
  private readonly to = pose();
  /** Race time of `to`, and the length of the step that led there. */
  private at = 0;
  private span = CAMERA_STEP;
  private fresh = true;

  constructor(private readonly rig: CameraRig, private readonly camera: PerspectiveCamera) {}

  setMode(mode: string) {
    this.rig.setMode(mode);
    this.fresh = true;
  }

  cutTo(mode: string, spot: CameraSpot | null) {
    this.rig.cutTo(mode, spot);
    this.fresh = true;
  }

  /** Cut to the next position instead of moving there. */
  snap() {
    this.fresh = true;
  }

  private keep(into: Pose) {
    into.position.copy(this.camera.position);
    into.turn.copy(this.camera.quaternion);
    into.fov = this.camera.fov;
  }

  /**
   * @param t playback time of this picture
   * @param elapsed race seconds since the last picture
   */
  update(tl: TimelineView, t: number, car: number, elapsed: number) {
    const { rig, camera, from, to } = this;
    // Paused, jumped, or so late that gliding there would look like a mistake.
    if (this.fresh || elapsed <= 0 || t < this.at - this.span - 1e-6 || t - this.at > MOST * this.span + 0.5) {
      rig.snap();
      rig.update(tl, t, car, 0);
      this.keep(to);
      this.keep(from);
      this.at = t;
      this.fresh = false;
      return;
    }
    // The rig glides on from where it stood, not from the picture in between.
    camera.position.copy(to.position);
    camera.quaternion.copy(to.turn);
    camera.fov = to.fov;
    const step = Math.max(CAMERA_STEP, elapsed / MOST);
    while (this.at < t) {
      const spot = rig.spot;
      from.position.copy(to.position);
      from.turn.copy(to.turn);
      from.fov = to.fov;
      this.at += step;
      this.span = step;
      rig.update(tl, this.at, car, step);
      this.keep(to);
      if (rig.spot !== spot || to.position.distanceTo(from.position) > JUMP) this.keep(from);
    }
    const share = 1 - (this.at - t) / this.span;
    camera.position.lerpVectors(from.position, to.position, share);
    camera.quaternion.slerpQuaternions(from.turn, to.turn, share);
    camera.fov = from.fov + (to.fov - from.fov) * share;
    camera.updateProjectionMatrix();
  }
}
