import { PlayerCard } from './PlayerLookup';
import { DirectoryDetails } from './DirectoryDetails';
export function PlayerDetails() {
  return (
    <DirectoryDetails
      collection="players"
      render={(row, seasonId) => <PlayerCard player={row} seasonId={seasonId} detail />}
    />
  );
}
