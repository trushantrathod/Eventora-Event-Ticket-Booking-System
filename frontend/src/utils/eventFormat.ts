const LOCALE = 'en-IN';

export function money(amount: number): string {
  const formatted = amount.toLocaleString(LOCALE, {
    maximumFractionDigits: 2,
  });

  return `₹${formatted}`;
}

export function eventDate(date: string): string {
  return new Date(date).toLocaleDateString(LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function eventTime(date: string): string {
  return new Date(date).toLocaleTimeString(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
  });
}