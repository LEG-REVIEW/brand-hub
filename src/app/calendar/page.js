import { redirect } from 'next/navigation'

// The old schedule calendar was replaced by the content page. Its component
// (ContentCalendar.js) and /api/schedule are kept but no longer linked.
export default function CalendarPage() {
  redirect('/content')
}
