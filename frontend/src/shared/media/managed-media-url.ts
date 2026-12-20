import type { PublicMediaReference } from '../../features/public-lookup/public-model';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function managedMediaUrl(
  asset: Omit<PublicMediaReference, 'seasonId'> | PublicMediaReference | null,
  seasonId?: string,
) {
  if (
    !asset ||
    !uuid.test(asset.id) ||
    ![asset.width, asset.height].every((n) => Number.isSafeInteger(n) && n > 0)
  )
    return;
  if (seasonId === undefined) {
    if (!('seasonId' in asset) && asset.url === '/api/v1/media/' + asset.id) return asset.url;
  } else if (
    uuid.test(seasonId) &&
    'seasonId' in asset &&
    asset.seasonId === seasonId &&
    asset.url === '/api/v1/public/seasons/' + seasonId + '/media/' + asset.id
  )
    return asset.url;
}
