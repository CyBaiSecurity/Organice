import { Redirect } from 'expo-router';

/** Old reminders can point to screens that are gone. Today is always the right place to land. */
export default function NotFound() {
  return <Redirect href="/" />;
}
