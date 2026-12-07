import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

import { Logo } from './Logo';
import { Text } from './Text';
import { colors } from './theme';

/** Açılış ekranı en az bu kadar görünür; böylece bir anlık yanıp sönme olmaz. */
export const LAUNCH_MIN_MS = 1200;

/**
 * Uygulama açılırken görünen sarı kapak: logo, "Nakliye" yazısı ve kısa tanım.
 * Sistemin açılış ekranıyla (app.json: sarı zemin, aynı kamyon) aynı yerde başlar, hazır olunca solarak kaybolur.
 * `ready`: yazı tipleri yüklendi ve oturum kontrolü bitti.
 */
export function LaunchScreen({ ready, fontsReady }: { ready: boolean; fontsReady: boolean }) {
  const [gone, setGone] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const [words] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const timer = setTimeout(() => setMinDone(true), LAUNCH_MIN_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (fontsReady) Animated.timing(words, { toValue: 1, duration: 350, useNativeDriver: true }).start();
  }, [fontsReady, words]);

  useEffect(() => {
    if (!ready || !minDone) return;
    Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }).start(() => setGone(true));
  }, [ready, minDone, fade]);

  if (gone) return null;
  return (
    <Animated.View testID="launch-screen" pointerEvents={ready && minDone ? 'none' : 'auto'} style={[styles.root, { opacity: fade }]}>
      <View style={styles.center}>
        <Logo size={200} badge={false} />
        {fontsReady ? (
          <Animated.View style={[styles.words, { opacity: words }]}>
            <Text style={styles.name}>Nakliye</Text>
            <Text style={styles.tagline}>Yük ilanları ve şoförler tek yerde</Text>
          </Animated.View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  center: { alignItems: 'center' },
  words: { marginTop: 8, alignItems: 'center', gap: 6 },
  name: { fontSize: 46, lineHeight: 54, fontWeight: '900', letterSpacing: -1, color: colors.accentText },
  tagline: { fontSize: 16, fontWeight: '500', color: colors.accentText },
});
