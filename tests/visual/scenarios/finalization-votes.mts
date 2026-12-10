import { sql } from '../db.mts';

export const standardFinalizationVotes = { supplier: [12, 4, 2], customer: [8, 2, 1], employee: [6, 4, 0], investor: [3, 1, 1] };

export function stageFinalizationVotes(ballotId, votesAt, votesByChamber = standardFinalizationVotes) {
  const counts = Object.entries(votesByChamber).map(([chamber, votes]) => `('${chamber}',${votes.join(',')})`).join(',');
  sql(`WITH picked AS (
    SELECT DISTINCT ON (seat.membership_id) seat.class,seat.membership_id,slot.participant_id,slot.id
    FROM ballot_seats seat
    JOIN ballot_participation slot USING (ballot_id,membership_id)
    WHERE seat.ballot_id='${ballotId}'
    ORDER BY seat.membership_id,slot.participant_id
  ), ranked AS (
    SELECT picked.*,row_number() OVER(PARTITION BY class ORDER BY membership_id) AS position
    FROM picked
  ), counts(class,approve,reject,abstain) AS (
    VALUES ${counts}
  )
  INSERT INTO ballot_votes (id,ballot_id,membership_id,participant_id,participation_id,entitlement,choice,received_at)
    SELECT 'visual_'||id,'${ballotId}',membership_id,participant_id,id,'all',
      CASE WHEN position<=approve THEN 'approve' WHEN position<=approve+reject THEN 'reject' ELSE 'abstain' END,
      '${votesAt}'
    FROM ranked JOIN counts USING (class)
    WHERE position<=approve+reject+abstain;`);
}
