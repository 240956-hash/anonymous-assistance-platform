import { Redirect } from 'expo-router';

// Any unknown link, such as simplecalc://anything, shows the calculator
// instead of a page that would reveal the app's routes.
export default function NotFound() {
  return <Redirect href="/" />;
}
