import { useMutation } from '@tanstack/react-query';
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, StyleSheet, View } from 'react-native';

import { Text, TextInput } from '@/ui/Text';
import { ApiError } from '@/api/client';
import { authApi, type VerifyResult } from '@/features/auth/api';
import { formatPhone } from '@/features/auth/phone';
import { formatClock, formatSeconds, useCountdown } from '@/features/auth/useCountdown';
import { useAuthStore } from '@/stores/authStore';
import { BackButton, ErrorNote, PrimaryButton, ProgressSteps, Screen, textStyles } from '@/ui/components';
import { colors, radius } from '@/ui/theme';
import { withSuffix } from '@/ui/turkishSuffix';
import { Tappable } from '@/ui/Tappable';

type Problem = { message: string; locked: boolean };

/** Sunucu hatasını ekranda gösterilecek metne çevirir; kilitte bitiş saatini ekler (UC-07 3a). */
export function toProblem(error: unknown): Problem {
  if (!(error instanceof ApiError)) return { message: 'Bir şeyler ters gitti. Tekrar dene.', locked: false };
  if (error.code !== 'locked') return { message: error.message, locked: false };

  const until = error.retryAt ? ` ${withSuffix(formatClock(error.retryAt), 'ablative')} sonra yeni kod isteyebilirsin.` : '';
  return { message: `${error.message}${until}`, locked: true };
}

/** Kod doğrulama ve yeniden gönderme mantığı; ekran yalnızca çizer. */
function useCodeFlow(phone: string) {
  const router = useRouter();
  const updateSignup = useAuthStore((state) => state.updateSignup);
  const setSession = useAuthStore((state) => state.setSession);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);

  const verify = useMutation({
    mutationFn: () => authApi.verifyOtp(phone, code),
    onMutate: () => setProblem(null),
    onSuccess: async (result: VerifyResult) => {
      if (result.outcome === 'authenticated') {
        // Oturum açılınca _layout.tsx giriş ekranlarını kapatıp ana ekrana geçer.
        await setSession(result.session);
        return;
      }
      updateSignup({ registrationToken: result.registrationToken });
      router.push('/rol');
    },
    onError: (error) => setProblem(toProblem(error)),
  });

  const resend = useMutation({
    mutationFn: () => authApi.requestOtp(phone),
    onMutate: () => setProblem(null),
    onSuccess: (result) => {
      setCode('');
      updateSignup({ resendAvailableAt: result.resendAvailableAt, devCode: result.devCode });
    },
    onError: (error) => setProblem(toProblem(error)),
  });

  const onChangeCode = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    // 6 hane girilince klavye kapanır, "Doğrula" görünür.
    if (digits.length === 6) Keyboard.dismiss();
  };
  return { code, onChangeCode, problem, verify, resend };
}

/** UC-07 adım 3 ve 3a: tek kullanımlık kod, hatalı deneme ve kilit. */
export function CodeScreen() {
  const phone = useAuthStore((state) => state.signup.phone);
  if (!phone) return <Redirect href="/giris" />;
  return <CodeForm phone={phone} />;
}

function CodeForm({ phone }: { phone: string }) {
  const router = useRouter();
  const { code, onChangeCode, problem, verify, resend } = useCodeFlow(phone);
  const resendAvailableAt = useAuthStore((state) => state.signup.resendAvailableAt);
  const locked = problem?.locked ?? false;
  const canVerify = /^\d{6}$/.test(code) && !locked;

  return (
    <Screen>
      <View style={styles.header}>
        <BackButton label="Telefon numarasına dön" onPress={() => router.back()} />
        <ProgressSteps current={2} />
      </View>

      <Text accessibilityRole="header" style={textStyles.title}>
        Kodu gir
      </Text>
      <Text style={textStyles.lead}>
        <Text style={textStyles.strong}>{formatPhone(phone)}</Text> numarasına 6 haneli bir kod gönderdik.{' '}
        <Text accessibilityRole="link" style={textStyles.link} onPress={() => router.back()}>
          Numarayı değiştir
        </Text>
      </Text>

      <Text style={textStyles.label}>Doğrulama kodu</Text>
      <TextInput
        accessibilityLabel="Doğrulama kodu"
        value={code}
        onChangeText={onChangeCode}
        editable={!locked}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={6}
        placeholder="••••••"
        placeholderTextColor={colors.disabledStrong}
        style={[styles.codeInput, problem && styles.codeInputError, locked && styles.codeInputLocked]}
      />

      <CodeStatus problem={problem} />
      <ResendButton
        key={resendAvailableAt ?? 'none'}
        target={resendAvailableAt}
        disabled={locked || resend.isPending}
        onPress={() => resend.mutate()}
      />

      <View style={styles.spacer} />
      <PrimaryButton label="Doğrula" disabled={!canVerify} loading={verify.isPending} onPress={() => verify.mutate()} />
    </Screen>
  );
}

function CodeStatus({ problem }: { problem: Problem | null }) {
  const devCode = useAuthStore((state) => state.signup.devCode);
  return (
    <View style={styles.status}>
      {problem ? (
        <ErrorNote locked={problem.locked}>{problem.message}</ErrorNote>
      ) : (
        <Text style={styles.statusText}>Kod 5 dakika geçerli.</Text>
      )}
      {__DEV__ && devCode ? <Text style={styles.devCode}>Geliştirme kodu: {devCode}</Text> : null}
    </View>
  );
}

type ResendButtonProps = { target: string | null; disabled: boolean; onPress: () => void };

function ResendButton({ target, disabled, onPress }: ResendButtonProps) {
  const remaining = useCountdown(target);
  const inactive = disabled || remaining > 0;

  return (
    <Tappable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      disabled={inactive}
      onPress={onPress}
      style={styles.resend}>
      <Text style={[styles.resendText, inactive && styles.resendTextDisabled]}>
        {remaining > 0 ? `Kodu tekrar gönder · ${formatSeconds(remaining)}` : 'Kodu tekrar gönder'}
      </Text>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  codeInput: {
    marginTop: 8,
    height: 64,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 30,
    fontWeight: '700',
    letterSpacing: 18,
    textAlign: 'center',
  },
  codeInputError: { borderColor: colors.danger },
  codeInputLocked: { opacity: 0.5 },
  status: { marginTop: 12, minHeight: 48, gap: 8 },
  statusText: { fontSize: 14, color: colors.textMuted },
  devCode: { fontSize: 13, color: colors.info },
  resend: { marginTop: 8, alignSelf: 'flex-start', height: 44, justifyContent: 'center' },
  resendText: { fontSize: 15, fontWeight: '600', color: colors.link },
  resendTextDisabled: { color: colors.disabledStrong },
  spacer: { flex: 1 },
});
