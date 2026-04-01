import { View, Text } from 'react-native';

interface StepHeaderProps {
  step: number;
  total: number;
  title: string;
  subtitle?: string;
}

export function StepHeader({ step, total, title, subtitle }: StepHeaderProps) {
  return (
    <View className="gap-4">
      {/* Step indicator */}
      <View className="flex-row gap-2">
        {Array.from({ length: total }).map((_, i) => (
          <View
            key={i}
            className={`h-1 flex-1 rounded-full ${i < step ? 'bg-primary-600' : i === step - 1 ? 'bg-primary-400' : 'bg-border'}`}
          />
        ))}
      </View>
      <Text className="text-gray-400 text-sm">Step {step} of {total}</Text>
      <View className="gap-1">
        <Text className="text-white text-3xl font-bold">{title}</Text>
        {subtitle && <Text className="text-gray-400 text-base">{subtitle}</Text>}
      </View>
    </View>
  );
}
