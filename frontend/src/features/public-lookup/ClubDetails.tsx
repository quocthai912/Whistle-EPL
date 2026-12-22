import { ClubCard } from './ClubLookup';
import { DirectoryDetails } from './DirectoryDetails';
export function ClubDetails() {
  return (
    <DirectoryDetails
      collection="clubs"
      render={(row, seasonId) => <ClubCard club={row} seasonId={seasonId} detail />}
    />
  );
}
