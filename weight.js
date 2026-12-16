'use strict';

const defaultWeightTarget = 75;
const weightTracks = [
  { id: 'food', name: '食事', stats: ['food', 'health'] },
  { id: 'exercise', name: '運動', stats: ['exercise', 'strength'] },
  { id: 'sleep', name: '睡眠', stats: ['sleep', 'rest'] },
];
const baseQuestXp = 20;

function weightTrack(statId) {
  return weightTracks.find(track => track.stats.includes(statId));
}

function storedWeight(value, minimum = 1) {
  return Number.isFinite(value) && value >= minimum && value <= 999.9
    && Math.round(value * 10) / 10 === value ? value : null;
}

function readingPoint(weight, now = new Date()) {
  return { weight, at: now.getTime(), day: date(now) };
}

function storedPoint(point) {
  return storedWeight(point?.weight) !== null && Number.isSafeInteger(point.at)
    && point.at > 0 && storedGoalDate(point.day) ? point : null;
}

function normalizeWeight(saved) {
  const current = storedWeight(saved?.current);
  const target = storedWeight(saved?.target) ?? defaultWeightTarget;
  const next = storedWeight(saved?.next, target);
  const cleared = storedGoalDate(saved?.cleared);
  const checkpoints = Array.isArray(saved?.checkpoints) ? saved.checkpoints.filter(record =>
    storedPoint(record?.start) && storedPoint(record?.end) &&
    storedWeight(record.target) !== null &&
    Number.isSafeInteger(record.days) && record.days >= 0 &&
    weightTracks.every(track => Number.isSafeInteger(record.xp?.[track.id]) && record.xp[track.id] >= 0)
  ) : [];
  const start = storedPoint(saved?.start) ?? (current !== null ? readingPoint(current) : null);
  return {
    target,
    current,
    previous: storedWeight(saved?.previous),
    next: !cleared && current !== null && next !== null && next < current ? next : null,
    cleared,
    start,
    checkpoints,
  };
}
