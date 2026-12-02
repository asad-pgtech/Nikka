/** Push notification text by the phone's local time of day (the disguise's attendance reminders). */
export function reminderText(now: Date = new Date()): string {
  const minutes = now.getHours() * 60 + now.getMinutes();
  if (minutes <= 9 * 60) return 'Vote for the Lunch, If you have already done Please Ignore'; // 12:00 AM – 9:00 AM
  if (minutes <= 19 * 60 + 30) return 'Mark your Check-In. If you have already done Please Ignore'; // 9:01 AM – 7:30 PM
  return 'Mark your Check-out. If you have already done Please Ignore'; // 7:31 PM – 11:59 PM
}
