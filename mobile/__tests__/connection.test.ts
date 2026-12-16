import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';

import { type ChannelStatus, keepConnected } from '../lib/connection';

// The network listener that lib/connection.ts registers.
let mockSetOnline: ((online: boolean, type?: string) => void) | null = null;

jest.mock('expo-network', () => ({
  addNetworkStateListener: (listener: (state: object) => void) => {
    mockSetOnline = (online, type = 'WIFI') =>
      listener({ isConnected: online, isInternetReachable: online, type });
    return { remove: () => (mockSetOnline = null) };
  },
}));

type Channel = { report: (status: ChannelStatus) => void; closed: boolean };

let channels: Channel[];
let live: boolean[];
let load: jest.Mock<() => Promise<void>>;
let stop: () => void;

const last = () => channels[channels.length - 1];
const openChannels = () => channels.filter((channel) => !channel.closed).length;
const settle = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => {
  jest.useFakeTimers();
  channels = [];
  live = [];
  load = jest.fn(async () => {});
  stop = keepConnected({
    open: (report) => {
      const channel: Channel = { report, closed: false };
      channels.push(channel);
      return () => {
        channel.closed = true;
        // supabase-js reports CLOSED for a channel that the app removes.
        report('CLOSED');
      };
    },
    load,
    onLive: (next) => live.push(next),
  });
});

afterEach(() => {
  stop();
  jest.useRealTimers();
});

test('loads at once, without waiting for the channel', () => {
  expect(load).toHaveBeenCalledTimes(1);
  expect(live).toEqual([]);
});

test('once subscribed, loads what came before the subscription and is live', async () => {
  last().report('SUBSCRIBED');
  expect(load).toHaveBeenCalledTimes(2);
  expect(live).toEqual([]);
  await settle();
  expect(live).toEqual([true]);
});

describe.each<ChannelStatus>(['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'])('%s', (status) => {
  test('opens a new channel and loads what was missed', async () => {
    last().report('SUBSCRIBED');
    await settle();
    load.mockClear();

    last().report(status);
    expect(live).toEqual([true, false]);
    expect(openChannels()).toBe(0);
    await jest.advanceTimersByTimeAsync(1000);
    expect(openChannels()).toBe(1);

    last().report('SUBSCRIBED');
    await settle();
    expect(live).toEqual([true, false, true]);
    expect(load).toHaveBeenCalled();
  });

  test('during the first subscription is retried too', async () => {
    last().report(status);
    await jest.advanceTimersByTimeAsync(1000);
    expect(channels).toHaveLength(2);
    expect(openChannels()).toBe(1);
  });
});

test('keeps trying, with longer pauses up to 30 seconds', async () => {
  const pauses: number[] = [];
  for (let i = 0; i < 7; i++) {
    const before = channels.length;
    last().report('CHANNEL_ERROR');
    let pause = 0;
    while (channels.length === before) {
      await jest.advanceTimersByTimeAsync(1000);
      pause += 1;
    }
    pauses.push(pause);
  }
  expect(pauses).toEqual([1, 2, 5, 10, 30, 30, 30]);
});

test('after a success the pauses start over', async () => {
  for (const pause of [1000, 2000, 5000]) {
    last().report('TIMED_OUT');
    await jest.advanceTimersByTimeAsync(pause);
  }
  last().report('SUBSCRIBED');
  await settle();
  const before = channels.length;
  last().report('CLOSED');
  await jest.advanceTimersByTimeAsync(1000);
  expect(channels).toHaveLength(before + 1);
});

test('several errors of one channel are one reconnect', async () => {
  last().report('CHANNEL_ERROR');
  channels[0].report('TIMED_OUT');
  channels[0].report('CLOSED');
  await jest.advanceTimersByTimeAsync(60_000);
  expect(channels).toHaveLength(2);
});

test('if the missed messages cannot be loaded, it is not live and tries again', async () => {
  load.mockRejectedValueOnce(new Error('offline'));
  last().report('SUBSCRIBED');
  await settle();
  expect(live).toEqual([]);
  await jest.advanceTimersByTimeAsync(1000);
  expect(channels).toHaveLength(2);
  last().report('SUBSCRIBED');
  await settle();
  expect(live).toEqual([true]);
});

describe('network', () => {
  test('back after a loss: reconnects at once and loads what was missed', async () => {
    last().report('SUBSCRIBED');
    await settle();
    load.mockClear();

    // The socket does not notice the loss for a while.
    mockSetOnline?.(false);
    expect(live).toEqual([true, false]);
    mockSetOnline?.(true);
    await settle();
    expect(openChannels()).toBe(1);
    expect(channels).toHaveLength(2);
    last().report('SUBSCRIBED');
    await settle();
    expect(live).toEqual([true, false, true]);
    expect(load).toHaveBeenCalled();
  });

  test('back during a long pause: does not wait for its end', async () => {
    for (const pause of [1000, 2000, 5000, 10_000]) {
      last().report('CHANNEL_ERROR');
      await jest.advanceTimersByTimeAsync(pause);
    }
    mockSetOnline?.(false);
    const before = channels.length;
    mockSetOnline?.(true);
    await settle();
    expect(channels).toHaveLength(before + 1);
    expect(openChannels()).toBe(1);
  });

  test('switching from Wi-Fi to mobile data reconnects: the old socket is dead', async () => {
    mockSetOnline?.(true);
    last().report('SUBSCRIBED');
    await settle();
    mockSetOnline?.(true, 'CELLULAR');
    await settle();
    expect(live).toEqual([true, false]);
    expect(openChannels()).toBe(1);
    expect(channels).toHaveLength(2);
  });

  test('a change without a loss keeps the channel', async () => {
    last().report('SUBSCRIBED');
    await settle();
    mockSetOnline?.(true);
    await jest.advanceTimersByTimeAsync(60_000);
    expect(channels).toHaveLength(1);
  });
});

test('stopped: the channel is closed, nothing reconnects or is reported', async () => {
  last().report('SUBSCRIBED');
  stop();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(openChannels()).toBe(0);
  expect(channels).toHaveLength(1);
  expect(live).toEqual([]);
  expect(mockSetOnline).toBeNull();
});

test('stopped during a pause: does not reconnect', async () => {
  last().report('CHANNEL_ERROR');
  stop();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(channels).toHaveLength(1);
});
