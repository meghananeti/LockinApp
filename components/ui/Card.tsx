import { View, ViewProps } from 'react-native';

interface CardProps extends ViewProps {
  children: React.ReactNode;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const padMap = { none: '', sm: 'p-3', md: 'p-4', lg: 'p-6' };

export function Card({ children, padding = 'md', className, ...props }: CardProps) {
  return (
    <View
      {...props}
      className={`bg-card rounded-2xl border border-border ${padMap[padding]} ${className ?? ''}`}
    >
      {children}
    </View>
  );
}
