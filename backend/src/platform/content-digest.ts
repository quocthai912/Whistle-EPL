import { createHash } from 'node:crypto';

/** Hash JSON meaning independently of object insertion order; preserve ordered collections. */
export function contentDigest(value: unknown): string {
  return createHash('sha256')
    .update(
      JSON.stringify(value, (_key, item: unknown) => {
        if (typeof item === 'bigint') return item.toString();
        if (item && typeof item === 'object' && !Array.isArray(item))
          return Object.fromEntries(
            Object.entries(item).sort(([left], [right]) =>
              left < right ? -1 : left > right ? 1 : 0,
            ),
          );
        return item;
      }),
    )
    .digest('hex');
}
