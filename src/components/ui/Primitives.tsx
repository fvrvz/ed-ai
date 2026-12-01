import React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { cardShadow, RADII, SPACING, TYPOGRAPHY, useTheme } from '../../theme/tokens';

export const ScreenContainer: React.FC<{
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  style?: ViewStyle;
}> = ({ children, scroll = true, keyboardAware = false, style }) => {
  const theme = useTheme();

  const inner = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, style]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, style]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      {keyboardAware ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
        >
          {inner}
        </KeyboardAvoidingView>
      ) : (
        inner
      )}
    </SafeAreaView>
  );
};

export const EditorialCard: React.FC<{
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}> = ({ children, style, onPress }) => {
  const theme = useTheme();
  const baseStyle: ViewStyle = {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    ...cardShadow(theme.mode),
    ...style,
  };

  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
          onPress();
        }}
        android_ripple={{ color: theme.sageSoft }}
        style={({ pressed }) => [baseStyle, pressed && { opacity: 0.92 }]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={baseStyle}>{children}</View>;
};

export const AppButton: React.FC<{
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'terracotta' | 'secondary' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}> = ({ label, onPress, variant = 'primary', loading = false, disabled = false, style }) => {
  const theme = useTheme();
  const bg =
    variant === 'primary'
      ? theme.sage
      : variant === 'terracotta'
        ? theme.terracotta
        : variant === 'secondary'
          ? theme.bgElevated
          : 'transparent';
  const textColor =
    variant === 'primary' || variant === 'terracotta' ? theme.onAccent : theme.text;
  const borderColor = variant === 'secondary' ? theme.borderStrong : 'transparent';

  return (
    <Pressable
      disabled={disabled || loading}
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress();
      }}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, borderColor, borderWidth: variant === 'secondary' ? 1 : 0 },
        (disabled || loading) && { opacity: 0.55 },
        pressed && { opacity: 0.88 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
};

export const AppInput: React.FC<
  TextInputProps & { label?: string; error?: string | null }
> = ({ label, error, style, ...rest }) => {
  const theme = useTheme();
  return (
    <View style={styles.inputGroup}>
      {label ? <Text style={[styles.inputLabel, { color: theme.textMuted }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.textSubtle}
        style={[
          styles.input,
          {
            backgroundColor: theme.inputBg,
            borderColor: error ? theme.danger : theme.borderStrong,
            color: theme.text,
          },
          style,
        ]}
        {...rest}
      />
      {error ? <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text> : null}
    </View>
  );
};

export const StatusBadge: React.FC<{
  label: string;
  tone?: 'sage' | 'terracotta' | 'amber' | 'neutral';
}> = ({ label, tone = 'neutral' }) => {
  const theme = useTheme();
  const bg =
    tone === 'sage'
      ? theme.sageSoft
      : tone === 'terracotta'
        ? theme.terracottaSoft
        : tone === 'amber'
          ? theme.amberSoft
          : theme.bgElevated;
  const color =
    tone === 'sage'
      ? theme.sage
      : tone === 'terracotta'
        ? theme.terracotta
        : tone === 'amber'
          ? theme.amber
          : theme.textMuted;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color, fontFamily: TYPOGRAPHY.mono }]}>{label}</Text>
    </View>
  );
};

export const SectionHeading: React.FC<{ eyebrow?: string; title: string; subtitle?: string }> = ({
  eyebrow,
  title,
  subtitle,
}) => {
  const theme = useTheme();
  return (
    <View style={styles.headingWrap}>
      {eyebrow ? (
        <Text style={[styles.eyebrow, { color: theme.sage, fontFamily: TYPOGRAPHY.mono }]}>
          {eyebrow}
        </Text>
      ) : null}
      <Text style={[styles.title, { color: theme.text, fontFamily: TYPOGRAPHY.serif }]}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl * 2,
    gap: SPACING.md,
  },
  button: {
    minHeight: 48,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  inputGroup: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  headingWrap: {
    gap: 4,
    marginBottom: SPACING.sm,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
});
