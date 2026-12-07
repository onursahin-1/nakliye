import { StyleSheet, Text as NativeText, TextInput as NativeTextInput, type StyleProp, type TextInputProps, type TextProps, type TextStyle } from 'react-native';

import { fontFor } from './fonts';

/**
 * Uygulamanın yazı tipi buradan verilir: stildeki kalınlığa göre Archivo ailesinden doğru kesim seçilir
 * (800 ve üstü Archivo Black). Android özel yazı tipinde kalınlığı kendisi taklit etmesin diye fontWeight sıfırlanır.
 */
function withFont(style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  const flat = StyleSheet.flatten(style);
  if (flat?.fontFamily) return style;
  return [style, { fontFamily: fontFor(flat?.fontWeight), fontWeight: 'normal' }];
}

export function Text(props: TextProps) {
  return <NativeText {...props} style={withFont(props.style)} />;
}

export function TextInput(props: TextInputProps) {
  return <NativeTextInput {...props} style={withFont(props.style)} />;
}
