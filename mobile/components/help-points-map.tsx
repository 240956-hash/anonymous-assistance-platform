import {
  Camera,
  type InitialViewState,
  Map,
  Marker,
  OfflineManager,
} from '@maplibre/maplibre-react-native';
import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { Place } from '../lib/help-points';
import { PALETTES } from '../lib/theme';
import { Button } from './button';

const colors = PALETTES.light;

// OpenFreeMap needs no key. It sees the IP address and the area on the
// screen, never the user's position: the map does not know it.
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';

// On a bad network the map may report neither success nor an error.
const TIMEOUT_MS = 20_000;

const PADDING = { top: 64, right: 48, bottom: 48, left: 48 };
const ONE_PLACE_ZOOM = 14;

type Props = {
  places: Place[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

// The map of the help points (AAP-70). It needs internet; without it the
// screen says so, and the map loads by itself when the network is back.
export function HelpPointsMap(props: Props) {
  const { isConnected } = useNetworkState();
  const cacheOff = useNoTileCache();
  const [failed, setFailed] = useState(false);
  const fail = useCallback(() => setFailed(true), []);

  if (isConnected === false) {
    return (
      <View style={styles.message}>
        <Text style={styles.text} accessibilityLiveRegion="polite">
          Нет интернета, поэтому карта не загружается. Список пунктов работает и без интернета.
        </Text>
      </View>
    );
  }
  if (failed) {
    return (
      <View style={styles.message}>
        <Text style={styles.text} accessibilityLiveRegion="polite">
          Карта не загрузилась. Проверьте интернет. Список пунктов работает и без интернета.
        </Text>
        <Button title="Загрузить ещё раз" secondary onPress={() => setFailed(false)} />
      </View>
    );
  }
  if (!cacheOff) {
    return <View style={styles.map} />;
  }
  return <LoadedMap {...props} onFail={fail} />;
}

// MapLibre keeps the seen tiles in a file, and they would show which area the
// user looked at. So nothing is kept: true once that is set.
function useNoTileCache(): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    OfflineManager.setMaximumAmbientCacheSize(0)
      .catch(() => {})
      .finally(() => setDone(true));
  }, []);
  return done;
}

function LoadedMap({ places, selectedId, onSelect, onFail }: Props & { onFail: () => void }) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) {
      return;
    }
    const timer = setTimeout(onFail, TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [loading, onFail]);

  return (
    <View style={styles.map}>
      <Map
        mapStyle={MAP_STYLE}
        // Drawn inside the app's window, so FLAG_SECURE covers it too.
        androidView="texture"
        // The built-in button opens links in the browser; the text below
        // names the same sources.
        attribution={false}
        logo={false}
        touchPitch={false}
        touchRotate={false}
        onDidFinishLoadingStyle={() => setLoading(false)}
        onDidFailLoadingMap={onFail}
      >
        <Camera initialViewState={viewOf(places)} />
        {places.map((place) => (
          // On Android the map takes the touches itself, so a button inside the
          // mark would never be pressed.
          <Marker
            key={place.id}
            id={place.id}
            lngLat={[place.lng, place.lat]}
            accessibilityLabel={place.points.map(({ name }) => name).join('. ')}
            onPress={() => onSelect(place.id)}
          >
            <View style={styles.touch}>
              <View style={[styles.mark, place.id === selectedId && styles.selected]}>
                {place.points.length > 1 && (
                  <Text style={styles.count}>{place.points.length}</Text>
                )}
              </View>
            </View>
          </Marker>
        ))}
      </Map>
      {loading && (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator size="large" color={colors.equals} />
        </View>
      )}
      <Text style={styles.attribution} pointerEvents="none">
        OpenFreeMap © OpenMapTiles, данные © OpenStreetMap
      </Text>
    </View>
  );
}

// All places at once.
function viewOf(places: Place[]): InitialViewState {
  if (places.length === 1) {
    return { center: [places[0].lng, places[0].lat], zoom: ONE_PLACE_ZOOM };
  }
  const lngs = places.map(({ lng }) => lng);
  const lats = places.map(({ lat }) => lat);
  return {
    bounds: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
    padding: PADDING,
  };
}

const MARK_SIZE = 28;

const styles = StyleSheet.create({
  map: {
    flex: 1,
    backgroundColor: colors.digit,
  },
  message: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
  },
  text: {
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
    color: colors.text,
  },
  loading: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Large enough for a finger.
  touch: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MARK_SIZE / 2,
    borderWidth: 3,
    borderColor: colors.equalsText,
    backgroundColor: colors.equals,
  },
  selected: {
    backgroundColor: colors.error,
  },
  count: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.equalsText,
  },
  attribution: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontSize: 11,
    color: colors.text,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
  },
});
