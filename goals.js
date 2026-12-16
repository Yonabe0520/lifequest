'use strict';

function storedGoalDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(Date.parse(value)) ? value : null;
}

// Keep any pre-existing room data in backups, without creating a room for new users.
function normalizeGoals(data) {
  const { weight, room } = data.mainGoals ?? {};
  data.mainGoals = {
    weight: normalizeWeight(weight),
    ...(room && typeof room === 'object' ? { room } : {}),
  };
  return normalizePlans(data);
}
