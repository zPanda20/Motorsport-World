// The spray near the camera: the patch still fits the engine's own particle material.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ShaderMaterial, Vector3 } from 'three';
import { Effects } from 'race-manager-3d-engine/render';
import { NEAR_SPRAY, thinNearSpray } from '../src/view/rainLook.ts';

test('spray close to the camera is thinned in the engine’s particles', () => {
  const { object } = new Effects(), material = object.material as ShaderMaterial, before = material.vertexShader;
  thinNearSpray(object);
  assert.notEqual(material.vertexShader, before);
  assert.match(material.vertexShader, /uniform vec3 nearSpray;[\s\S]*vAlpha \*= mix\(nearSpray\.z/);
  assert.deepEqual((material.uniforms.nearSpray.value as Vector3).toArray(), [NEAR_SPRAY.near, NEAR_SPRAY.far, NEAR_SPRAY.left]);
});
