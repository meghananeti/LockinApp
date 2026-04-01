import { TouchableOpacity, Text, ActivityIndicator, TouchableOpacityProps, View, StyleSheet } from 'react-native';

interface ButtonProps extends TouchableOpacityProps {
  title: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

const PRI = '#7c3aed';
const CARD = '#0e0e16';

const variantStyle = {
  primary:   { backgroundColor: PRI,         borderWidth: 0,   borderColor: 'transparent' },
  secondary: { backgroundColor: CARD,        borderWidth: 1,   borderColor: PRI },
  ghost:     { backgroundColor: 'transparent', borderWidth: 0, borderColor: 'transparent' },
  danger:    { backgroundColor: '#dc2626',   borderWidth: 0,   borderColor: 'transparent' },
};

const textColor = {
  primary: '#ffffff', secondary: '#8b5cf6', ghost: '#4a4a6a', danger: '#ffffff',
};

const sizePad = {
  sm: { paddingVertical: 9,  paddingHorizontal: 16, borderRadius: 11, fontSize: 14 },
  md: { paddingVertical: 13, paddingHorizontal: 22, borderRadius: 13, fontSize: 15 },
  lg: { paddingVertical: 16, paddingHorizontal: 24, borderRadius: 14, fontSize: 16 },
};

export function Button({ title, variant = 'primary', size = 'md', loading, icon, disabled, ...props }: ButtonProps) {
  const vs = variantStyle[variant];
  const sp = sizePad[size];
  const tc = textColor[variant];
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      {...props}
      disabled={isDisabled}
      activeOpacity={0.82}
      style={[
        s.base,
        { ...vs, paddingVertical: sp.paddingVertical, paddingHorizontal: sp.paddingHorizontal, borderRadius: sp.borderRadius },
        isDisabled && s.disabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? '#fff' : PRI} size="small" />
      ) : (
        <>
          {icon && <View>{icon}</View>}
          <Text style={{ color: tc, fontSize: sp.fontSize, fontWeight: '700', letterSpacing: 0.2 }}>{title}</Text>
        </>
      )}
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  base:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  disabled: { opacity: 0.45 },
});
