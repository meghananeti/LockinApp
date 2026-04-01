import { useState } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, Modal,
  KeyboardAvoidingView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useOnboardingStore } from '@/store/onboardingStore';
import { GOAL_CATEGORIES, GOAL_HORIZONS, COLORS } from '@/constants';
import { GoalCategory, GoalHorizon, GoalInput } from '@/types';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { StepHeader } from '@/components/onboarding/StepHeader';

const goalSchema = z.object({
  title:            z.string().min(3, 'Give your goal a title'),
  description:      z.string().min(10, 'Describe your goal in a bit more detail'),
  category:         z.enum(['health','skills','career','finance','personal','learning','creative']),
  horizon:          z.enum(['1-3mo','3-6mo','6-12mo']),
  success_criteria: z.string().min(10, 'What does success look like?'),
  baseline:         z.string().min(5, 'Where are you starting from?'),
  weekly_hours:     z.coerce.number().min(1, 'At least 1 hour/week').max(40),
  target_date:      z.string().min(1, 'Pick a target date'),
});
type GoalForm = z.infer<typeof goalSchema>;

export default function GoalsScreen() {
  const router = useRouter();
  const { goals, addGoal, removeGoal } = useOnboardingStore();
  const [modalVisible, setModalVisible] = useState(false);

  const { control, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<GoalForm>({
    resolver: zodResolver(goalSchema),
    defaultValues: {
      category: 'health',
      horizon: '3-6mo',
      weekly_hours: 5,
      target_date: '',
    },
  });

  const selectedCategory = watch('category');
  const selectedHorizon  = watch('horizon');

  const onAddGoal = (data: GoalForm) => {
    addGoal(data as GoalInput);
    reset();
    setModalVisible(false);
  };

  const onContinue = () => {
    router.push('/(onboarding)/lifestyle');
  };

  return (
    <View className="flex-1 bg-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ padding: 24, paddingTop: 56, gap: 24 }}>
        <StepHeader
          step={1}
          total={3}
          title="What are your goals?"
          subtitle="Add the goals you want to achieve. Be specific — vague goals produce vague results."
        />

        {/* Goal cards */}
        {goals.map((goal, i) => {
          const cat = GOAL_CATEGORIES.find(c => c.value === goal.category);
          return (
            <Card key={i} padding="md">
              <View className="flex-row justify-between items-start">
                <View className="flex-1 gap-1">
                  <View className="flex-row items-center gap-2">
                    <Text style={{ fontSize: 18 }}>{cat?.icon}</Text>
                    <Text className="text-white font-bold text-base flex-1" numberOfLines={1}>{goal.title}</Text>
                  </View>
                  <Text className="text-gray-400 text-sm" numberOfLines={2}>{goal.description}</Text>
                  <View className="flex-row gap-2 mt-1">
                    <View className="bg-primary-600/20 px-2 py-0.5 rounded-full">
                      <Text className="text-primary-400 text-xs">{goal.horizon}</Text>
                    </View>
                    <View className="bg-border px-2 py-0.5 rounded-full">
                      <Text className="text-gray-400 text-xs">{goal.weekly_hours}h/week</Text>
                    </View>
                  </View>
                </View>
                <TouchableOpacity onPress={() => removeGoal(i)} className="ml-3 p-1">
                  <Text className="text-red-400 text-xl">×</Text>
                </TouchableOpacity>
              </View>
            </Card>
          );
        })}

        {/* Add goal button */}
        <TouchableOpacity
          onPress={() => setModalVisible(true)}
          className="border-2 border-dashed border-border rounded-2xl p-5 items-center gap-2"
        >
          <Text className="text-3xl text-primary-400">+</Text>
          <Text className="text-gray-400 font-medium">Add a goal</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Continue */}
      <View className="px-6 pb-10 pt-4 border-t border-border">
        <Button
          title={goals.length === 0 ? 'Skip for now' : `Continue (${goals.length} goal${goals.length !== 1 ? 's' : ''})`}
          onPress={onContinue}
          size="lg"
        />
      </View>

      {/* Add Goal Modal */}
      <Modal visible={modalVisible} animationType="slide" presentationStyle="pageSheet">
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          className="flex-1 bg-surface"
        >
          <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 32, gap: 20 }} keyboardShouldPersistTaps="handled">
            <View className="flex-row justify-between items-center">
              <Text className="text-white text-2xl font-bold">New Goal</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text className="text-gray-400 text-lg">Cancel</Text>
              </TouchableOpacity>
            </View>

            {/* Category picker */}
            <View className="gap-2">
              <Text className="text-gray-300 text-sm font-medium">Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2">
                  {GOAL_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat.value}
                      onPress={() => setValue('category', cat.value as GoalCategory)}
                      className={`px-3 py-2 rounded-xl border flex-row items-center gap-1.5 ${
                        selectedCategory === cat.value ? 'border-primary-600 bg-primary-600/20' : 'border-border bg-card'
                      }`}
                    >
                      <Text>{cat.icon}</Text>
                      <Text className={`text-sm font-medium ${selectedCategory === cat.value ? 'text-primary-300' : 'text-gray-400'}`}>
                        {cat.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
              {errors.category && <Text className="text-red-400 text-xs">{errors.category.message}</Text>}
            </View>

            {/* Horizon picker */}
            <View className="gap-2">
              <Text className="text-gray-300 text-sm font-medium">Time Horizon</Text>
              <View className="flex-row gap-2">
                {GOAL_HORIZONS.map((h) => (
                  <TouchableOpacity
                    key={h.value}
                    onPress={() => setValue('horizon', h.value as GoalHorizon)}
                    className={`flex-1 p-3 rounded-xl border ${
                      selectedHorizon === h.value ? 'border-primary-600 bg-primary-600/20' : 'border-border bg-card'
                    }`}
                  >
                    <Text className={`font-bold text-sm ${selectedHorizon === h.value ? 'text-primary-300' : 'text-white'}`}>
                      {h.label}
                    </Text>
                    <Text className="text-gray-500 text-xs mt-0.5">{h.sublabel}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Controller control={control} name="title"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Goal Title" placeholder="e.g. Get physically fit" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.title?.message} />
              )}
            />

            <Controller control={control} name="description"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Description" placeholder="What specifically do you want to achieve?" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.description?.message} multiline numberOfLines={3} />
              )}
            />

            <Controller control={control} name="success_criteria"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Success looks like..." placeholder="e.g. Run 5km without stopping, lose 10kg" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.success_criteria?.message} multiline numberOfLines={2} />
              )}
            />

            <Controller control={control} name="baseline"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Where are you now?" placeholder="e.g. I don't exercise at all, I can run 1km" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.baseline?.message} multiline numberOfLines={2} />
              )}
            />

            <Controller control={control} name="weekly_hours"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Hours per week available" placeholder="e.g. 5" keyboardType="numeric" onChangeText={onChange} onBlur={onBlur} value={String(value ?? '')} error={errors.weekly_hours?.message} hint="Be realistic — start lower than you think" />
              )}
            />

            <Controller control={control} name="target_date"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input label="Target Date (YYYY-MM-DD)" placeholder="e.g. 2024-06-30" onChangeText={onChange} onBlur={onBlur} value={value} error={errors.target_date?.message} />
              )}
            />

            <Button title="Add Goal" onPress={handleSubmit(onAddGoal)} size="lg" />
            <View className="h-8" />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
