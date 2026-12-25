export const TEAM_PERMISSION_KEYS = ["canBookings", "canSets", "canPricing", "canTeam", "canSettings", "canPortfolio", "canQuotations"] as const;
export type TeamPermission = typeof TEAM_PERMISSION_KEYS[number];
type Grants = Record<TeamPermission, boolean>;
type Manager = Grants & { id: string; isOwner: boolean };

export function canGrantTeamPermissions(actor: Manager, grants: Grants) {
  return actor.canTeam && (actor.isOwner || TEAM_PERMISSION_KEYS.every(key => !grants[key] || actor[key]));
}

export function canAlterTeamMember(actor: Manager, target: Manager, key?: TeamPermission) {
  return actor.canTeam && !target.isOwner && target.id !== actor.id &&
    (actor.isOwner || ((!key || actor[key]) && TEAM_PERMISSION_KEYS.every(item => !target[item] || actor[item])));
}
