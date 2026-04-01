import { TextInput, TextInputProps, Text, View, StyleSheet } from 'react-native';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, ...props }: InputProps) {
  return (
    <View style={s.wrapper}>
      {label && <Text style={s.label}>{label}</Text>}
      <TextInput
        {...props}
        placeholderTextColor="#2e2e48"
        style={[s.input, error ? s.inputError : null, props.style]}
      />
      {error && <Text style={s.error}>{error}</Text>}
      {hint && !error && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  wrapper:    { gap: 6 },
  label:      { color: '#6060a0', fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' },
  input:      { backgroundColor: '#0a0a12', borderWidth: 1, borderColor: '#1c1828', borderRadius: 13, paddingHorizontal: 16, paddingVertical: 14, color: '#ffffff', fontSize: 15, fontWeight: '500' },
  inputError: { borderColor: '#7f1d1d' },
  error:      { color: '#f87171', fontSize: 12, fontWeight: '500' },
  hint:       { color: '#2e2e48', fontSize: 12 },
});
