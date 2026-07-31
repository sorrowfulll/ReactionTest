const HISTORY_KEY = "reaction_test_history";

export function readHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeHistory(records) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(records));
}

export function saveRecord(record) {
  const records = readHistory();
  const next = [record, ...records];
  writeHistory(next);
  return next;
}

export function deleteRecord(id) {
  const next = readHistory().filter((record) => record.id !== id);
  writeHistory(next);
  return next;
}

export function clearHistory() {
  writeHistory([]);
  return [];
}
