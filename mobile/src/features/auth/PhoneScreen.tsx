import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';

import { ApiError } from '@/api/client';
import { authApi } from '@/features/auth/api';
import { cleanNationalNumber, isValidNationalNumber, toE164 } from '@/features/auth/phone';
import { useAuthStore } from '@/stores/authStore';
import { ShieldIcon, TruckIcon } from '@/ui/icons';
import { ErrorNote, PrimaryButton, ProgressSteps, Screen, textStyles } from '@/ui/components';
import { colors, radius } from '@/ui/theme';

/** UC-07 adım 1: telefon numarası. */
export function PhoneScreen() {
  const router = useRouter();
  const updateSignup = useAuthStore((state) => state.updateSignup);
  const [national, setNational] = useState('');

  const valid = isValidNationalNumber(national);
  const showFormatError = national.length === 10 && !valid;

  const send = useMutation({
    mutationFn: () => authApi.requestOtp(toE164(national)),
    onSuccess: (result) => {
      updateSignup({ phone: toE164(national), resendAvailableAt: result.resendAvailableAt, devCode: result.devCode });
      router.push('/kod');
    },
    onError: (error) => {
      // Bekleme süresi dolmadan tekrar istenmişse önceki kod hâlâ geçerli: kod ekranına geç.
      if (error instanceof ApiError && error.code === 'too_many_requests' && error.retryAt) {
        updateSignup({ phone: toE164(national), resendAvailableAt: error.retryAt.toISOString(), devCode: null });
        router.push('/kod');
      }
    },
  });

  const sendError = send.error instanceof ApiError && send.error.code !== 'too_many_requests' ? send.error : null;

  return (
    <Screen>
      <View style={styles.brand}>
        <View style={styles.logo}>
          <TruckIcon size={22} strokeWidth={2.2} color={colors.accentText} />
        </View>
        <Text style={styles.brandName}>Nakliye</Text>
      </View>
      <View style={styles.progressRow}>
        <ProgressSteps current={1} />
      </View>

      <Text accessibilityRole="header" style={[textStyles.title, styles.title]}>
        Telefon numaran
      </Text>
      <Text style={textStyles.lead}>
        Bu numaraya tek kullanımlık bir kod göndereceğiz. Şifre yok; her girişte yeni kod gelir.
      </Text>

      <Text nativeID="phone-label" style={textStyles.label}>
        Cep telefonu
      </Text>
      <View style={[styles.inputRow, showFormatError && styles.inputRowError]}>
        <Text style={styles.prefix}>+90</Text>
        <TextInput
          accessibilityLabel="Cep telefonu"
          accessibilityLabelledBy="phone-label"
          value={national}
          onChangeText={(text) => {
            const cleaned = cleanNationalNumber(text);
            setNational(cleaned);
            // Numara tamamlanınca klavye kapanır, "Kodu gönder" görünür.
            if (isValidNationalNumber(cleaned)) Keyboard.dismiss();
          }}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          placeholder="5XX XXX XX XX"
          placeholderTextColor={colors.disabledStrong}
          style={styles.input}
        />
      </View>
      {showFormatError ? (
        <Text accessibilityRole="alert" style={textStyles.error}>
          Numara 5 ile başlayan 10 haneden oluşmalı.
        </Text>
      ) : (
        <Text style={textStyles.help}>Başında 0 olmadan yaz, ör. 532 123 45 67.</Text>
      )}

      <View style={styles.privacy}>
        <ShieldIcon size={20} color={colors.info} />
        <Text style={styles.privacyText}>Numaran, bir işte eşleşene kadar karşı tarafa gösterilmez.</Text>
      </View>

      {sendError ? (
        <View style={styles.errorWrap}>
          <ErrorNote>{sendError.message}</ErrorNote>
        </View>
      ) : null}

      <View style={styles.spacer} />
      <PrimaryButton label="Kodu gönder" disabled={!valid} loading={send.isPending} onPress={() => send.mutate()} />
      <Text style={textStyles.footnote}>
        Devam ederek <Text style={textStyles.link}>Kullanım Koşulları</Text>
        {"'nı ve "}
        <Text style={textStyles.link}>KVKK Aydınlatma Metni</Text>
        {"'ni kabul etmiş olursun."}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { fontSize: 26, fontWeight: '700', color: colors.text },
  progressRow: { flexDirection: 'row', marginTop: 36 },
  title: { marginTop: 24 },
  inputRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  inputRowError: { borderColor: colors.danger },
  prefix: {
    paddingHorizontal: 14,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textSecondary,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    lineHeight: 56,
  },
  input: { flex: 1, height: '100%', paddingHorizontal: 14, fontSize: 20, fontWeight: '600', letterSpacing: 1, color: colors.text },
  privacy: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  privacyText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  errorWrap: { marginTop: 16 },
  spacer: { flex: 1 },
});
