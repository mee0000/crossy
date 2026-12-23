const POLL_INTERVAL_MS = 15_000;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}-${month}-${day}`;
}

export function startMidnightWatcher(
  onDateChange: (newDate: string) => void,
): () => void {
  let currentDate = getLocalDateString();

  const checkDateChange = () => {
    const nextDate = getLocalDateString();
    if (nextDate !== currentDate) {
      currentDate = nextDate;
      onDateChange(nextDate);
    }
  };

  document.addEventListener('visibilitychange', checkDateChange);
  window.addEventListener('focus', checkDateChange);
  const timerId = window.setInterval(checkDateChange, POLL_INTERVAL_MS);

  return () => {
    document.removeEventListener('visibilitychange', checkDateChange);
    window.removeEventListener('focus', checkDateChange);
    window.clearInterval(timerId);
  };
}
