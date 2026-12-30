/** People in a cook's team. The first three are what customers can add and pay for on an event. */
export const STAFF_ROLES: Record<string, { label: string; icon: string }> = {
  waiter:         { label: 'Waiter',         icon: '🧑‍🍳' },
  cleaner:        { label: 'Cleaner',        icon: '🧹' },
  bartender:      { label: 'Bartender',      icon: '🍸' },
  assistant_cook: { label: 'Assistant cook', icon: '👩‍🍳' },
  helper:         { label: 'Kitchen helper', icon: '🥕' },
  supervisor:     { label: 'Supervisor',     icon: '📋' },
};

export function staffRole(role?: string | null): { label: string; icon: string } {
  return STAFF_ROLES[role ?? ''] ?? { label: (role || 'Staff').replace(/_/g, ' '), icon: '🧑' };
}
