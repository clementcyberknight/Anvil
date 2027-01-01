export interface HomeNotificationGateInput {
  readonly isVisitingOtherTown: boolean;
  readonly isActiveRaid: boolean;
}

/**
 * Home-town banners, toasts, and incoming villager popups are suppressed while
 * the player is scouting a rival town or actively attacking in a raid.
 */
export function shouldShowHomeTownNotifications(
  input: HomeNotificationGateInput,
): boolean {
  return !input.isVisitingOtherTown && !input.isActiveRaid;
}
