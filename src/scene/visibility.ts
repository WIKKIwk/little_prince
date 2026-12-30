import { Box3, Sphere, Vector3, type Group, type Quaternion } from 'three'
import { size } from '../config'

// Static prop bounds are in moon coordinates. Hide a whole assembly only if
// its sphere is beyond the tangent plane and entirely inside the moon's
// silhouette. Leave room for the terrain dents and near-horizon shadows.
export function createHorizonCull(garden: Group, roll: Quaternion) {
  const bounds = garden.children
    .filter((node) => node.name !== 'Pebble trail')
    .map((node) => ({
      node,
      sphere: new Box3().setFromObject(node, true).getBoundingSphere(new Sphere()),
    }))
  const axis = new Vector3(),
    center = new Vector3()
  return (camera: Vector3) => {
    const distance = camera.length()
    axis.copy(camera).normalize()
    const radius = size.moon * 0.95
    const sin = radius / distance,
      cos = Math.sqrt(1 - sin * sin)
    for (const { node, sphere } of bounds) {
      center.copy(sphere.center).applyQuaternion(roll)
      const z = center.dot(axis)
      const radial = Math.sqrt(Math.max(0, center.lengthSq() - z * z))
      const r = sphere.radius + 0.25
      node.visible =
        center.y + r > size.moon - 1.5 || z + r >= radius * sin || radial * cos + r >= (distance - z) * sin
    }
  }
}
