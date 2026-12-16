import { Linking } from 'react-native';

// SOS (AAP-69) works without internet and without permissions: the app only
// opens the dialer or the messaging app with everything filled in, and the
// user confirms the call or sends the SMS there. The app keeps no history of
// it (threat model P7).

export const POLICE = '102';
export const EMERGENCY = '112';
// The sources of these two are in README.md.
export const FAMILY_CENTRE = '111';
export const HELPLINE = '150';

export function telUrl(phone: string): string {
  return `tel:${phone}`;
}

export function smsUrl(phone: string, text: string): string {
  return `sms:${phone}?body=${encodeURIComponent(text)}`;
}

// False when the phone has no app for the link, for example a tablet without
// calls. The error itself holds the link, so it is not passed on or logged.
export async function openLink(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
