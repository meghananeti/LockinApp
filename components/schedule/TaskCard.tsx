import { View, Text, TouchableOpacity } from 'react-native';
import { DailyTask } from '@/types';
import { COLORS } from '@/constants';

interface TaskCardProps {
  task: DailyTask;
  onToggle: (task: DailyTask) => void;
}

const categoryColor: Record<string, string> = {
  health: COLORS.category.health, skills: COLORS.category.skills,
  learning: COLORS.category.learning, career: COLORS.category.career,
  finance: COLORS.category.finance, creative: COLORS.category.creative,
  personal: COLORS.category.personal,
};

function timeToMins(t: string) { const [h, m] = t.split(':').map(Number); return h * 60 + (m ?? 0); }

export function TaskCard({ task, onToggle }: TaskCardProps) {
  const isDone    = task.status === 'done';
  const isSkipped = task.status === 'skipped';
  const accent    = task.goal_category ? categoryColor[task.goal_category] : COLORS.primary;
  const durationMins = task.start_time && task.end_time
    ? timeToMins(task.end_time) - timeToMins(task.start_time)
    : task.estimated_minutes;

  return (
    <TouchableOpacity
      onPress={() => onToggle(task)}
      activeOpacity={0.8}
      className={`flex-row items-center gap-3 p-4 rounded-2xl border ${
        isDone ? 'bg-card/50 border-border/50' : 'bg-card border-border'
      }`}
    >
      {/* Check circle */}
      <View
        className="w-6 h-6 rounded-full border-2 items-center justify-center"
        style={{ borderColor: isDone ? accent : COLORS.border, backgroundColor: isDone ? accent : 'transparent' }}
      >
        {isDone && <Text className="text-white text-xs font-bold">✓</Text>}
      </View>

      {/* Content */}
      <View className="flex-1 gap-0.5">
        <Text
          className={`font-medium ${isDone || isSkipped ? 'text-gray-500 line-through' : 'text-white'}`}
          numberOfLines={1}
        >
          {task.title}
        </Text>

        <View className="flex-row items-center gap-2">
          {task.start_time && (
            <Text className="text-gray-500 text-xs">{task.start_time}</Text>
          )}
          <Text className="text-gray-500 text-xs">{durationMins}min</Text>
          {task.goal_title && (
            <View className="flex-row items-center gap-1">
              <View className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: accent }} />
              <Text className="text-xs" style={{ color: accent }} numberOfLines={1}>
                {task.goal_title}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}
