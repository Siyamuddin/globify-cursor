/**
 * Beautyin.site Design System - Colors
 * Primary: Blue (#2563EB)
 * Style: AI/Tech Startup, Clean, Modern
 */

export const colors = {
  primary: {
    50: '#EFF6FF',
    100: '#DBEAFE',
    200: '#BFDBFE',
    300: '#93C5FD',
    400: '#60A5FA',
    500: '#3B82F6',
    600: '#2563EB', // Primary
    700: '#1D4ED8',
    800: '#1E40AF',
    900: '#1E3A8A',
  },
  background: {
    white: '#FFFFFF',
    light: '#F9FAFB',
    muted: '#F3F4F6',
  },
  text: {
    primary: '#0F172A', // slate-900
    secondary: '#475569', // slate-600
    muted: '#64748B', // slate-500
    light: '#94A3B8', // slate-400
  },
  border: {
    default: '#E5E7EB', // gray-200
    light: '#F3F4F6', // gray-100
  },
  status: {
    success: '#10B981', // emerald-500
    error: '#EF4444', // red-500
    warning: '#F59E0B', // amber-500
    info: '#2563EB', // blue-600
  },
} as const;

