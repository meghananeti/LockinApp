import { Stack } from 'expo-router';

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#0f0f13' }, animation: 'slide_from_right' }}>
      <Stack.Screen name="goals" />
      <Stack.Screen name="lifestyle" />
      <Stack.Screen name="preview" />
    </Stack>
  );
}
