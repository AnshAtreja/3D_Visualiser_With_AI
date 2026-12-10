import { useEffect, useState } from 'react'

import { getBrandKit } from '../config/api'

// The brand kit list leaves logos out, so fetch the ones that exist.
// Returns { [kitId]: dataUrl }, refreshed when a kit is added or changed.
export default function useKitLogos(workspaceId, kits) {
  const [logos, setLogos] = useState({})
  const wanted = (kits ?? [])
    .filter((k) => k.hasLogo)
    .map((k) => `${k.id}@${k.updatedAt}`)
    .join(',')

  useEffect(() => {
    let cancelled = false
    const ids = wanted ? wanted.split(',').map((entry) => entry.split('@')[0]) : []
    Promise.all(
      ids.map((id) =>
        getBrandKit(workspaceId, id)
          .then(({ brandKit }) => [id, brandKit.logo])
          .catch(() => [id, null]),
      ),
    ).then((pairs) => !cancelled && setLogos(Object.fromEntries(pairs)))
    return () => {
      cancelled = true
    }
  }, [workspaceId, wanted])

  return logos
}
