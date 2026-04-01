import { useState } from 'react';
import {
  View, Text, KeyboardAvoidingView, Platform,
  ScrollView, TouchableOpacity, StyleSheet,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { supabase } from '@/lib/supabase';
import { signInWithGoogle } from '@/lib/googleAuth';
import { Input } from '@/components/ui/Input';

const schema = z.object({
  name:     z.string().min(2, 'Name must be at least 2 characters'),
  email:    z.string().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirm:  z.string(),
}).refine((d) => d.password === d.confirm, {
  message: 'Passwords do not match',
  path: ['confirm'],
});
type FormData = z.infer<typeof schema>;

export default function RegisterScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmPrompt, setConfirmPrompt] = useState(false);

  const onGoogleSignIn = async () => {
    setErrorMsg(null);
    setGoogleLoading(true);
    const { error } = await signInWithGoogle();
    setGoogleLoading(false);
    if (error) setErrorMsg(error);
    else router.replace('/');
  };

  const { control, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
  });

  const onSubmit = async ({ name, email, password }: FormData) => {
    setErrorMsg(null);
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } },
    });
    setLoading(false);

    if (error) {
      setErrorMsg(error.message);
      return;
    }

    // Supabase returns a session immediately if email confirmation is disabled.
    // If confirmation is required, session will be null — show the email prompt.
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      // Confirmed & signed in — go to onboarding
      router.replace('/');
    } else {
      setConfirmPrompt(true);
    }
  };

  if (confirmPrompt) {
    return (
      <View style={styles.confirmContainer}>
        <View style={styles.confirmCard}>
          <View style={styles.brandRow}>
            <View style={styles.brandBar} />
            <Text style={styles.brandName}>LockIn</Text>
          </View>
          <Text style={styles.confirmTitle}>Check your inbox.</Text>
          <Text style={styles.confirmBody}>
            We sent you a confirmation link. Verify your email, then sign in to start executing.
          </Text>
          <TouchableOpacity
            onPress={() => router.replace('/(auth)/login')}
            style={styles.primaryBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryBtnText}>Go to Sign In  →</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.flex}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.container}>

          {/* Brand */}
          <View style={styles.brandSection}>
            <View style={styles.brandRow}>
              <View style={styles.brandBar} />
              <Text style={styles.brandName}>LockIn</Text>
            </View>
            <Text style={styles.brandTagline}>EXECUTE. DON'T JUST PLAN.</Text>
          </View>

          {/* Form */}
          <View style={styles.formSection}>
            <View style={styles.formHeader}>
              <Text style={styles.formTitle}>Create your account.</Text>
              <Text style={styles.formSubtitle}>The version of you that executes.</Text>
            </View>

            {/* Error banner */}
            {errorMsg && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            )}

            <View style={styles.fields}>
              <Controller
                control={control}
                name="name"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Full Name"
                    placeholder="Alex Johnson"
                    autoCapitalize="words"
                    autoComplete="name"
                    onChangeText={onChange}
                    onBlur={onBlur}
                    value={value}
                    error={errors.name?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="email"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Email"
                    placeholder="you@example.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="email"
                    onChangeText={onChange}
                    onBlur={onBlur}
                    value={value}
                    error={errors.email?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="password"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Password"
                    placeholder="Min. 8 characters"
                    secureTextEntry
                    autoComplete="new-password"
                    onChangeText={onChange}
                    onBlur={onBlur}
                    value={value}
                    error={errors.password?.message}
                  />
                )}
              />

              <Controller
                control={control}
                name="confirm"
                render={({ field: { onChange, onBlur, value } }) => (
                  <Input
                    label="Confirm Password"
                    placeholder="••••••••"
                    secureTextEntry
                    onChangeText={onChange}
                    onBlur={onBlur}
                    value={value}
                    error={errors.confirm?.message}
                  />
                )}
              />
            </View>

            {/* Primary CTA */}
            <TouchableOpacity
              onPress={handleSubmit(onSubmit)}
              disabled={loading}
              style={[styles.primaryBtn, loading && styles.primaryBtnDisabled]}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>
                {loading ? 'Creating account…' : 'Create Account  →'}
              </Text>
            </TouchableOpacity>

            {/* Divider */}
            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or</Text>
              <View style={styles.dividerLine} />
            </View>

            {/* Google */}
            <TouchableOpacity
              onPress={onGoogleSignIn}
              disabled={googleLoading}
              style={[styles.googleBtn, googleLoading && styles.googleBtnDisabled]}
              activeOpacity={0.8}
            >
              <View style={styles.googleIcon}>
                <Text style={styles.googleIconText}>G</Text>
              </View>
              <Text style={styles.googleBtnText}>
                {googleLoading ? 'Connecting…' : 'Continue with Google'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerMuted}>Already locked in?</Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity>
                <Text style={styles.footerLink}>  Sign in →</Text>
              </TouchableOpacity>
            </Link>
          </View>

        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#08080d',
  },
  scrollContent: {
    flexGrow: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 72,
    paddingBottom: 40,
    justifyContent: 'space-between',
  },

  // Confirm screen
  confirmContainer: {
    flex: 1,
    backgroundColor: '#08080d',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  confirmCard: {
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 20,
    padding: 28,
    gap: 16,
  },
  confirmTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.6,
    marginTop: 8,
  },
  confirmBody: {
    fontSize: 15,
    color: '#b0b0cc',
    lineHeight: 22,
  },

  // Brand
  brandSection: {
    gap: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandBar: {
    width: 4,
    height: 44,
    borderRadius: 2,
    backgroundColor: '#7c3aed',
  },
  brandName: {
    fontSize: 44,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: -2,
  },
  brandTagline: {
    fontSize: 11,
    fontWeight: '700',
    color: '#8b5cf6',
    letterSpacing: 2.5,
    textTransform: 'uppercase',
    marginLeft: 14,
  },

  // Form
  formSection: {
    gap: 20,
  },
  formHeader: {
    gap: 4,
  },
  formTitle: {
    fontSize: 30,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: -0.8,
  },
  formSubtitle: {
    fontSize: 15,
    fontWeight: '500',
    color: '#b0b0cc',
  },

  // Error banner
  errorBanner: {
    backgroundColor: '#1f0a0a',
    borderWidth: 1,
    borderColor: '#7f1d1d',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  errorBannerText: {
    color: '#f87171',
    fontSize: 13,
    fontWeight: '500',
  },

  fields: {
    gap: 16,
  },

  // Primary button
  primaryBtn: {
    backgroundColor: '#7c3aed',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  primaryBtnDisabled: {
    opacity: 0.6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },

  // Divider
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1c1828',
  },
  dividerText: {
    color: '#3a3a5a',
    fontSize: 13,
  },

  // Google button
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#0e0e16',
    borderWidth: 1,
    borderColor: '#1c1828',
    borderRadius: 14,
    paddingVertical: 14,
  },
  googleBtnDisabled: {
    opacity: 0.6,
  },
  googleIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleIconText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#4285F4',
  },
  googleBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },

  // Footer
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerMuted: {
    color: '#3a3a5a',
    fontSize: 14,
  },
  footerLink: {
    color: '#8b5cf6',
    fontSize: 14,
    fontWeight: '700',
  },
});
