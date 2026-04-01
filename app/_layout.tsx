import '../global.css';
import { useEffect } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/store/authStore';
import { setupNotifHandler, setupNotifChannel } from '@/lib/notifications';

SplashScreen.preventAutoHideAsync();

// Set up foreground notification display behaviour once at app start
setupNotifHandler();

export default function RootLayout() {
  const { setSession, fetchUser } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    setupNotifChannel(); // Android channel setup (no-op on iOS/web)

    // Initial session check
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session?.user) fetchUser(session.user.id);
      SplashScreen.hideAsync();
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (session?.user) fetchUser(session.user.id);
      if (event === 'SIGNED_OUT') router.replace('/(auth)/login');
    });

    return () => subscription.unsubscribe();
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0f0f13' } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}
