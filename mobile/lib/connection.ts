import { addNetworkStateListener } from 'expo-network';

// Keeps one Realtime subscription alive (AAP-72). supabase-js does not bring
// back a closed channel, and Realtime never repeats what it sent while the
// phone was offline. So after every loss a new channel is opened, and then
// everything is loaded again.

// The statuses that supabase-js reports to channel.subscribe().
export type ChannelStatus = 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED';

type Options = {
  // Opens a channel. Returns the function that closes it.
  open: (report: (status: ChannelStatus) => void) => () => void;
  // Loads the current data from the server.
  load: () => Promise<void>;
  // True once subscribed with everything missed loaded, false when lost.
  onLive: (live: boolean) => void;
};

// Pauses before the next attempts; the last one repeats.
const PAUSES_MS = [1000, 2000, 5000, 10_000, 30_000];

// Returns the function that stops it.
export function keepConnected({ open, load, onLive }: Options): () => void {
  let live = false;
  let online = true;
  let networkType: string | undefined;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Closes the current channel. A closed channel is not listened to: its
  // late statuses must not start another reconnect.
  let close = () => {};

  function setLive(next: boolean) {
    if (live !== next) {
      live = next;
      onLive(next);
    }
  }

  function connect() {
    clearTimeout(timer);
    close();
    let current = true;
    let closeChannel: (() => void) | null = null;
    close = () => {
      if (current) {
        current = false;
        closeChannel?.();
      }
    };
    closeChannel = open((status) => {
      if (!current) {
        return;
      }
      if (status !== 'SUBSCRIBED') {
        lost();
        return;
      }
      // Only now nothing new can be missed, so load what came before.
      load().then(
        () => {
          if (current) {
            failures = 0;
            setLive(true);
          }
        },
        () => {
          if (current) {
            lost();
          }
        },
      );
    });
    // Lost while it was being opened.
    if (!current) {
      closeChannel();
    }
  }

  function lost() {
    close();
    setLive(false);
    clearTimeout(timer);
    timer = setTimeout(retry, PAUSES_MS[Math.min(failures, PAUSES_MS.length - 1)]);
    failures += 1;
  }

  function retry() {
    // Also without the channel: if only Realtime is down, new messages still
    // come with every attempt.
    loadQuietly();
    connect();
  }

  // The caller shows its own errors; here the next attempt follows anyway.
  function loadQuietly() {
    load().catch(() => {});
  }

  // The socket may notice a lost network only after a minute, and a pause
  // may be long, so the system's word is faster. After a switch between Wi-Fi
  // and mobile data the old socket is dead too.
  const network = addNetworkStateListener(({ type, isConnected, isInternetReachable }) => {
    const wasOnline = online;
    online = isConnected !== false && isInternetReachable !== false;
    if (!online) {
      if (wasOnline) {
        lost();
      }
      return;
    }
    const switched = networkType !== undefined && type !== networkType;
    networkType = type;
    if (!wasOnline || switched) {
      failures = 0;
      setLive(false);
      retry();
    }
  });

  loadQuietly();
  connect();

  return () => {
    network.remove();
    clearTimeout(timer);
    close();
  };
}
