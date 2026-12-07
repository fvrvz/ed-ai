import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useIsDesktopWeb } from '@components/layout/ResponsiveWebShell';
import { cardShadow, RADII, SPACING, TYPOGRAPHY, useTheme } from '@theme/tokens';

export const ScreenContainer: React.FC<{
  children: React.ReactNode;
  scroll?: boolean;
  keyboardAware?: boolean;
  safeBottom?: boolean;
  maxWidth?: number;
  style?: ViewStyle;
}> = ({ children, scroll = true, keyboardAware = false, safeBottom = true, maxWidth, style }) => {
  const theme = useTheme();
  const isDesktopWeb = useIsDesktopWeb();

  const desktopPadding: ViewStyle | undefined = isDesktopWeb
    ? { paddingHorizontal: 28, paddingTop: 24, paddingBottom: 40 }
    : undefined;
  const maxWidthStyle: ViewStyle | undefined =
    isDesktopWeb && maxWidth
      ? { maxWidth, width: '100%', alignSelf: 'center' }
      : undefined;

  const inner = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.scrollContent, desktopPadding, maxWidthStyle, style]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      showsVerticalScrollIndicator={false}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, isDesktopWeb && { paddingHorizontal: 28, paddingTop: 20 }, maxWidthStyle, style]}>
      {children}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: theme.bg }]}
      edges={safeBottom ? ['top', 'left', 'right', 'bottom'] : ['top', 'left', 'right']}
    >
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
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}> = ({ children, style, onPress }) => {
  const theme = useTheme();
  const baseStyle = [
    styles.card,
    {
      backgroundColor: theme.card,
      borderColor: theme.border,
    },
    cardShadow(theme.mode),
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={() => {
          if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
          onPress();
        }}
        style={({ pressed }) => [
          ...baseStyle,
          pressed && { opacity: 0.92, transform: [{ scale: 0.985 }] },
        ]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={baseStyle}>{children}</View>;
};

export const AppButton: React.FC<{
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'terracotta' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}> = ({ label, onPress, variant = 'primary', loading, disabled, style }) => {
  const theme = useTheme();
  const isDisabled = disabled || loading;

  const bgMap = {
    primary: theme.sage,
    terracotta: theme.terracotta,
    danger: theme.danger,
    secondary: theme.bgElevated,
    ghost: 'transparent',
  } as const;

  const textMap = {
    primary: theme.onAccent,
    terracotta: theme.onAccent,
    danger: theme.onAccent,
    secondary: theme.text,
    ghost: theme.sage,
  } as const;

  return (
    <Pressable
      disabled={isDisabled}
      onPress={() => {
        if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bgMap[variant],
          borderColor: variant === 'secondary' ? theme.borderStrong : 'transparent',
          borderWidth: variant === 'secondary' ? 1 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.88 : 1,
        },
        pressed && !isDisabled ? { transform: [{ scale: 0.985 }] } : null,
        style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={textMap[variant]} /> : null}
      <Text style={[styles.buttonText, { color: textMap[variant] }]}>{label}</Text>
    </Pressable>
  );
};

export const AppInput: React.FC<
  TextInputProps & {
    label?: string;
    error?: string | null;
  }
> = ({ label, error, style, onFocus, onBlur, ...rest }) => {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.inputWrap}>
      {label ? <Text style={[styles.inputLabel, { color: theme.textMuted }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.textSubtle}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: theme.inputBg,
            color: theme.text,
            borderColor: error ? theme.danger : focused ? theme.sage : theme.borderStrong,
            borderWidth: focused || error ? 1.5 : 1,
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
  tone?: 'sage' | 'terracotta' | 'amber' | 'danger' | 'neutral';
  style?: StyleProp<ViewStyle>;
}> = ({ label, tone = 'neutral', style }) => {
  const theme = useTheme();
  const map = {
    sage: { bg: theme.sageSoft, fg: theme.sage },
    terracotta: { bg: theme.terracottaSoft, fg: theme.terracotta },
    amber: { bg: theme.amberSoft, fg: theme.amber },
    danger: { bg: theme.dangerSoft, fg: theme.danger },
    neutral: { bg: theme.bgElevated, fg: theme.textMuted },
  } as const;

  return (
    <View style={[styles.badge, { backgroundColor: map[tone].bg }, style]}>
      <Text style={[styles.badgeText, { color: map[tone].fg }]}>{label}</Text>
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
        <Text style={[styles.eyebrow, { color: theme.sage, fontFamily: TYPOGRAPHY.mono }]}>{eyebrow}</Text>
      ) : null}
      <Text style={[styles.h1, { color: theme.text }]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, { color: theme.textMuted }]}>{subtitle}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl + 16,
    gap: SPACING.lg,
  },
  card: {
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: SPACING.lg + 2,
  },
  button: {
    width: '100%',
    minHeight: 50,
    borderRadius: RADII.lg - 2,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  inputWrap: {
    width: '100%',
    gap: 6,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  input: {
    width: '100%',
    minHeight: 48,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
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
    letterSpacing: 0.2,
  },
  headingWrap: {
    gap: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1.1,
  },
  h1: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
});
