import { View, ActivityIndicator } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { COLORS } from '@/constants';

export default function Index() {
  const { session, user, loading } = useAuthStore();

  // Still loading initial session from storage
  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={COLORS.primary} size="large" />
      </View>
    );
  }

  // No session → go to login
  if (!session) {
    return <Redirect href="/(auth)/login" />;
  }

  // Session found but user profile not yet fetched (fetchUser is async).
  // Wait here to avoid skipping the onboarding check.
  if (!user) {
    return (
      <View className="flex-1 items-center justify-center bg-surface">
        <ActivityIndicator color={COLORS.primary} size="large" />
      </View>
    );
  }

  return <Redirect href="/(tabs)/today" />;
}
