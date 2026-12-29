import type { Livery, RaceCar } from 'race-manager-3d-engine/render';
import { Mesh, type Material } from 'three';
import { PAINT_FROM } from '../../content/generated/parc-ferme/liveries/stock-car/garage/stockWheel.ts';

// Parc Fermé's liveries/liveries.ts followPaint, limited to the stock wheels.
// Their paint comes from the dedicated swatch below the body panels. Using
// wheel positions instead would sample the door painting on the spinning rims.
export async function wearLivery(car: RaceCar, livery: Livery, _number: string) {
  if (!livery.image) throw Error('Missing Gen 4 livery');
  const wheels = new Set<Material>();
  car.object.traverse(node => {
    if (!(node instanceof Mesh) || !node.geometry.hasAttribute(PAINT_FROM.position)) return;
    if (!node.geometry.hasAttribute(PAINT_FROM.normal)) throw Error('Incomplete Gen 4 wheel projection');
    for (const material of [node.material].flat()) wheels.add(material);
  });
  for (const material of wheels) {
    const { onBeforeCompile } = material;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(material, shader, renderer);
      const position = 'vLiveryPos = position;', normal = 'vLiveryNormal = normal;';
      if (!shader.vertexShader.includes(position) || !shader.vertexShader.includes(normal))
        throw Error('Unexpected wheel livery shader');
      shader.vertexShader = 'attribute vec3 _livery, _liverynormal;\n' + shader.vertexShader
        .replace(position, 'vLiveryPos = _livery;').replace(normal, 'vLiveryNormal = _liverynormal;');
    };
    material.customProgramCacheKey = () => key + '-stock-wheel';
  }
  // The pinned stock renderer adds its own contoured door and roof numbers.
  await car.applyLivery(livery);
}
